-- T13/T16 partner dashboard read models.
--
-- The partner portal needs three scoped projections that cannot be built from
-- direct table access: its own physical-verification receipts (accepted and
-- rejected), the list of active PARTNER organizations available as a
-- processing recipient, and a batch detail that is readable by either the
-- collecting or the processing organization. Raw claims/verifications/batches
-- keep default-deny grants; these SECURITY DEFINER functions only return
-- redacted, organization/actor-scoped rows and never consumer identity, QR
-- hashes or private evidence paths.

create function private.partner_receipts(
  p_result public.verification_result,
  p_unbatched boolean,
  p_from timestamptz,
  p_to timestamptz,
  p_limit integer,
  p_before_verified_at timestamptz,
  p_before_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100
    or ((p_before_id is null)<>(p_before_verified_at is null))
    or (p_from is not null and p_to is not null and (p_from>=p_to or p_to-p_from>interval '366 days'))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.verified_at desc,q.claim_id desc),'[]') into rows from (
    select v.claim_id,v.result,v.verified_at,v.measured_weight_g,v.material_confirmed material_category,
      p.sku,p.name product_name,p.brand_id,o2.name brand_name,
      v.point_id,cp.name point_name,
      bi.batch_id,b.status batch_status,
      (v.reason is not null) has_reason,
      (bi.batch_id is null and c.status='COLLECTED') available_for_batch
    from public.verifications v
    join public.claims c on c.id=v.claim_id
    join public.products p on p.id=c.product_id
    join public.organizations o2 on o2.id=p.brand_id
    join public.collection_points cp on cp.id=v.point_id
    join public.memberships m on m.org_id=cp.partner_id and m.user_id=auth.uid() and m.role='PARTNER'
    join public.organizations o on o.id=m.org_id and o.active and o.type='PARTNER'
    join public.point_assignments a on a.point_id=cp.id and a.user_id=auth.uid()
    left join public.batch_items bi on bi.claim_id=c.id
    left join public.batches b on b.id=bi.batch_id
    where (p_result is null or v.result=p_result)
      and (p_unbatched is not true or (bi.batch_id is null and c.status='COLLECTED'))
      and (p_from is null or v.verified_at>=p_from)
      and (p_to is null or v.verified_at<p_to)
      and (p_before_id is null or (v.verified_at,v.claim_id)<(p_before_verified_at,p_before_id))
    order by v.verified_at desc,v.claim_id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

-- Processing recipients are active PARTNER organizations. The four-role model
-- has no separate processing org type, so every active PARTNER org is offered
-- (name + id only) and batch creation revalidates the target server-side.
create function private.partner_processor_options() returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name) order by o.name,o.id),'[]') into rows
  from (select o.id,o.name from public.organizations o where o.type='PARTNER' and o.active order by o.name,o.id limit 50) o;
  return jsonb_build_object('data',rows);
end; $$;

-- Either side of a batch (collecting or processing PARTNER organization) may
-- read the same redacted detail. Evidence stays reachable only through the
-- processing evidence route.
create function private.partner_batch(p_batch_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if not exists(select 1 from public.batches b where b.id=p_batch_id and (
      public.is_org_member(b.partner_id,array['PARTNER']::public.membership_role[])
      or public.is_org_member(b.processor_id,array['PARTNER']::public.membership_role[])))
  then return jsonb_build_object('error','NOT_FOUND'); end if;
  select jsonb_build_object(
    'batch_id',b.id,'status',b.status,'brand_id',b.brand_id,'partner_id',b.partner_id,'processor_id',b.processor_id,
    'material_category',b.material_category,'created_at',b.created_at,'is_demo',true,
    'collected_weight_g',coalesce((select sum(v.measured_weight_g) from public.batch_items bi
      join public.verifications v on v.claim_id=bi.claim_id and v.result='ACCEPTED' where bi.batch_id=b.id),0),
    'received_weight_g',(select received_weight_g from public.recovery_events where batch_id=b.id and event_type='RECEIPT'),
    'recovered_weight_g',(select recovered_weight_g from public.recovery_events where batch_id=b.id and event_type='OUTCOME'),
    'residual_weight_g',(select residual_weight_g from public.recovery_events where batch_id=b.id and event_type='OUTCOME'),
    'items',coalesce((select jsonb_agg(jsonb_build_object('claim_id',c.id,'sku',p.sku,'status',c.status,
      'measured_weight_g',v.measured_weight_g) order by c.id)
      from public.batch_items bi join public.claims c on c.id=bi.claim_id
      join public.verifications v on v.claim_id=c.id join public.products p on p.id=c.product_id
      where bi.batch_id=b.id),'[]'),
    'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'event_type',e.event_type,
      'received_weight_g',e.received_weight_g,'recovered_weight_g',e.recovered_weight_g,'residual_weight_g',e.residual_weight_g,
      'evidence_id',e.evidence_id,'recorded_at',e.recorded_at,'has_reason',e.reason is not null)
      order by e.recorded_at,e.id) from public.recovery_events e where e.batch_id=b.id),'[]'))
  into result from public.batches b where b.id=p_batch_id;
  return jsonb_build_object('data',result);
end; $$;

create function public.list_partner_receipts(p_result public.verification_result,p_unbatched boolean,
  p_from timestamptz,p_to timestamptz,p_limit integer,p_before_verified_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
  select private.partner_receipts(p_result,p_unbatched,p_from,p_to,p_limit,p_before_verified_at,p_before_id);
$$;
create function public.partner_processor_options() returns jsonb language sql security invoker set search_path='' as $$
  select private.partner_processor_options();
$$;
create function public.get_partner_batch(p_batch_id uuid) returns jsonb language sql security invoker set search_path='' as $$
  select private.partner_batch(p_batch_id);
$$;

revoke all on function private.partner_receipts(public.verification_result,boolean,timestamptz,timestamptz,integer,timestamptz,uuid),
  private.partner_processor_options(),private.partner_batch(uuid),
  public.list_partner_receipts(public.verification_result,boolean,timestamptz,timestamptz,integer,timestamptz,uuid),
  public.partner_processor_options(),public.get_partner_batch(uuid)
  from public,anon,authenticated,service_role;
grant execute on function private.partner_receipts(public.verification_result,boolean,timestamptz,timestamptz,integer,timestamptz,uuid),
  private.partner_processor_options(),private.partner_batch(uuid),
  public.list_partner_receipts(public.verification_result,boolean,timestamptz,timestamptz,integer,timestamptz,uuid),
  public.partner_processor_options(),public.get_partner_batch(uuid)
  to authenticated;
