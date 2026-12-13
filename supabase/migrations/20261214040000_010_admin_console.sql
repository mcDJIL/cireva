-- T09 admin dashboard read models and audited organization status.
--
-- The internal operations console needs scoped, redacted projections that are
-- not exposed by direct table access: a claim monitor, a user directory with
-- derived role/status, an organization directory with counts, and a global
-- audit log. It also needs one narrowly-scoped, audited mutation to
-- activate/deactivate an organization. Every function is ADMIN-staff gated and
-- returns no consumer identity, QR hashes, private evidence paths, or secrets.
-- Ledger and reward allocation stay untouched.

create function private.consume_admin_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare maximum integer; n integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then
    raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if p_operation='admin_read' then maximum:=120;
  elsif p_operation='admin_command' then maximum:=30;
  else raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;
  insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts=case when q.window_start<=clock_timestamp()-interval '1 minute' then 1 else q.attempts+1 end,
    window_start=case when q.window_start<=clock_timestamp()-interval '1 minute' then clock_timestamp() else q.window_start end
  returning attempts into n;
  return n<=maximum;
end; $$;

-- Register the admin quota operations alongside every existing operation.
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
  ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload','brand_read','brand_command','reward_redeem','admin_read','admin_command'));

create function private.admin_claim_monitor(
  p_status public.claim_status,p_from timestamptz,p_to timestamptz,p_limit integer,p_before_created_at timestamptz,p_before_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
    or (p_from is not null and p_to is not null and (p_from>=p_to or p_to-p_from>interval '366 days'))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.claim_id desc),'[]') into rows from (
    select c.id claim_id,c.status,c.created_at,c.updated_at,c.expires_at,
      (c.product_id is not null) has_product,p.sku,p.name product_name,o.name brand_name,
      cp.name point_name,
      (select count(*) from public.vision_results v where v.claim_id=c.id) vision_count,
      (select v.decision from public.vision_results v where v.claim_id=c.id order by v.created_at desc,v.id desc limit 1) latest_decision,
      (v2.result is not null) verified,coalesce(v2.result::text,'') verification_result,
      (bi.batch_id is not null) in_batch
    from public.claims c
    left join public.products p on p.id=c.product_id
    left join public.organizations o on o.id=p.brand_id
    left join public.collection_points cp on cp.id=c.point_id
    left join public.verifications v2 on v2.claim_id=c.id
    left join public.batch_items bi on bi.claim_id=c.id
    where (p_status is null or c.status=p_status)
      and (p_from is null or c.created_at>=p_from)
      and (p_to is null or c.created_at<p_to)
      and (p_before_id is null or (c.created_at,c.id)<(p_before_created_at,p_before_id))
    order by c.created_at desc,c.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

create function private.admin_users(p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.user_id desc),'[]') into rows from (
    select pr.id user_id,pr.display_name,pr.city,pr.created_at,
      (select count(*) from public.memberships m where m.user_id=pr.id) membership_count,
      (select count(*) from public.staff_roles s where s.user_id=pr.id) staff_count,
      (select coalesce(jsonb_agg(m.role::text order by m.role::text),'[]') from public.memberships m where m.user_id=pr.id) roles,
      (select coalesce(jsonb_agg(o.name order by o.name),'[]') from public.memberships m join public.organizations o on o.id=m.org_id where m.user_id=pr.id) org_names
    from public.profiles pr
    where (p_before_id is null or (pr.created_at,pr.id)<(p_before_created_at,p_before_id))
    order by pr.created_at desc,pr.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

create function private.admin_organizations(p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then return jsonb_build_object('error','FORBIDDEN'); end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.org_id desc),'[]') into rows from (
    select o.id org_id,o.type,o.name,o.active,o.is_demo,o.created_at,
      (select count(*) from public.memberships m where m.org_id=o.id) member_count,
      (select count(*) from public.collection_points cp where cp.partner_id=o.id) point_count,
      (select count(*) from public.products p where p.brand_id=o.id) product_count,
      (select count(*) from public.batches b where b.partner_id=o.id or b.processor_id=o.id) batch_count
    from public.organizations o
    where (p_before_id is null or (o.created_at,o.id)<(p_before_created_at,p_before_id))
    order by o.created_at desc,o.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

create function private.admin_audit(
  p_from timestamptz,p_to timestamptz,p_entity text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
    or (p_entity is not null and p_entity not in ('claim','batch','campaign','organization'))
    or (p_from is not null and p_to is not null and (p_from>=p_to or p_to-p_from>interval '366 days'))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]') into rows from (
    select a.id,a.entity_type,a.entity_id,a.action,a.old_status,a.new_status,a.created_at,
      case when a.entity_type='campaign' then jsonb_strip_nulls(jsonb_build_object(
        'rate_id',a.metadata->'rate_id','product_id',a.metadata->'product_id','version',a.metadata->'version','amount_rp',a.metadata->'amount_rp'))
        when a.entity_type='organization' then jsonb_strip_nulls(jsonb_build_object('active',a.metadata->'active'))
        else '{}'::jsonb end metadata
    from public.audit_events a
    where (p_entity is null or a.entity_type=p_entity)
      and (p_from is null or a.created_at>=p_from)
      and (p_to is null or a.created_at<p_to)
      and (p_before_id is null or (a.created_at,a.id)<(p_before_created_at,p_before_id))
    order by a.created_at desc,a.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

-- Activate/deactivate an organization. This is the only admin mutation in the
-- console; it never touches ledger, points, budgets or rewards. Audit + idem-
-- potency receipt commit atomically with the status change.
create function private.admin_set_org_active(p_org_id uuid,p_active boolean,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare org public.organizations; previous public.idempotency_requests; digest text; response jsonb; moment timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_command') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$' or p_active is null then
    return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  digest:=encode(sha256(convert_to(jsonb_build_object('org_id',p_org_id,'active',p_active)::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':set_org_active:'||p_key,0));
  select * into previous from public.idempotency_requests where actor_id=auth.uid() and operation='set_org_active' and key=p_key;
  if found then
    if previous.request_hash<>digest then return jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); end if;
    return jsonb_build_object('data',previous.response);
  end if;
  select * into org from public.organizations where id=p_org_id for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if org.active=p_active then return jsonb_build_object('error','INVALID_STATE'); end if;
  moment:=clock_timestamp();
  begin
    update public.organizations set active=p_active,updated_at=moment where id=org.id;
    response:=jsonb_build_object('org_id',org.id,'active',p_active,'is_demo',true);
    insert into public.audit_events(entity_type,entity_id,actor_id,actor_org_id,action,old_status,new_status,metadata,created_at)
      values('organization',org.id,auth.uid(),null,'SET_ORG_ACTIVE',org.active::text,p_active::text,
        jsonb_build_object('active',p_active),moment);
    insert into public.idempotency_requests(actor_id,operation,key,request_hash,response,created_at)
      values(auth.uid(),'set_org_active',p_key,digest,response,moment);
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',response);
end; $$;

create function public.list_admin_claims(p_status public.claim_status,p_from timestamptz,p_to timestamptz,p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_claim_monitor(p_status,p_from,p_to,p_limit,p_before_created_at,p_before_id);$$;
create function public.list_admin_users(p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_users(p_limit,p_before_created_at,p_before_id);$$;
create function public.list_admin_organizations(p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_organizations(p_limit,p_before_created_at,p_before_id);$$;
create function public.list_admin_audit(p_from timestamptz,p_to timestamptz,p_entity text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_audit(p_from,p_to,p_entity,p_limit,p_before_created_at,p_before_id);$$;
create function public.set_org_active(p_org_id uuid,p_active boolean,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_set_org_active(p_org_id,p_active,p_idempotency_key);$$;

revoke all on function private.consume_admin_slot(text),private.admin_claim_monitor(public.claim_status,timestamptz,timestamptz,integer,timestamptz,uuid),
  private.admin_users(integer,timestamptz,uuid),private.admin_organizations(integer,timestamptz,uuid),
  private.admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid),private.admin_set_org_active(uuid,boolean,text),
  public.list_admin_claims(public.claim_status,timestamptz,timestamptz,integer,timestamptz,uuid),public.list_admin_users(integer,timestamptz,uuid),
  public.list_admin_organizations(integer,timestamptz,uuid),public.list_admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid),
  public.set_org_active(uuid,boolean,text)
  from public,anon,authenticated,service_role;
grant execute on function private.admin_claim_monitor(public.claim_status,timestamptz,timestamptz,integer,timestamptz,uuid),
  private.admin_users(integer,timestamptz,uuid),private.admin_organizations(integer,timestamptz,uuid),
  private.admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid),private.admin_set_org_active(uuid,boolean,text),
  public.list_admin_claims(public.claim_status,timestamptz,timestamptz,integer,timestamptz,uuid),public.list_admin_users(integer,timestamptz,uuid),
  public.list_admin_organizations(integer,timestamptz,uuid),public.list_admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid),
  public.set_org_active(uuid,boolean,text)
  to authenticated;
