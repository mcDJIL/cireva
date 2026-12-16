-- 015 - Expose batch-level masses in get_batch.
--
-- get_batch previously returned only per-event masses inside `events`, so
-- clients reading summary fields (received_weight_g, recovered_weight_g,
-- residual_weight_g) received `undefined` and rendered NaN/"—". Derive the
-- batch-level masses from the append-only recovery_events: received from the
-- RECEIPT event, recovered/residual from the latest OUTCOME event (null while
-- the batch is still open). No writes; read-only replacement.

create or replace function private.get_batch(p_batch_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.batches; result jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_processor() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  select * into b from public.batches where id=p_batch_id;
  if not found or not private.processor_controls_batch(p_batch_id) then return jsonb_build_object('error','NOT_FOUND'); end if;
  select jsonb_build_object('batch_id',b.id,'status',b.status,'brand_id',b.brand_id,'partner_id',b.partner_id,'processor_id',b.processor_id,
    'material_category',b.material_category,'created_at',b.created_at,'is_demo',true,
    'collected_weight_g',coalesce(sum(v.measured_weight_g),0),
    'received_weight_g',(select e.received_weight_g from public.recovery_events e where e.batch_id=b.id and e.event_type='RECEIPT' order by e.recorded_at desc,e.id desc limit 1),
    'recovered_weight_g',(select e.recovered_weight_g from public.recovery_events e where e.batch_id=b.id and e.event_type='OUTCOME' order by e.recorded_at desc,e.id desc limit 1),
    'residual_weight_g',(select e.residual_weight_g from public.recovery_events e where e.batch_id=b.id and e.event_type='OUTCOME' order by e.recorded_at desc,e.id desc limit 1),
    'items',coalesce(jsonb_agg(jsonb_build_object(
      'claim_id',c.id,'sku',p.sku,'status',c.status,'measured_weight_g',v.measured_weight_g) order by c.id),'[]')) into result
    from public.batch_items bi join public.claims c on c.id=bi.claim_id join public.verifications v on v.claim_id=c.id
    join public.products p on p.id=c.product_id where bi.batch_id=b.id;
  result:=result||jsonb_build_object('events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'event_type',event_type,
    'received_weight_g',received_weight_g,'recovered_weight_g',recovered_weight_g,'residual_weight_g',residual_weight_g,
    'evidence_id',evidence_id,'recorded_at',recorded_at) order by recorded_at,id) from public.recovery_events where batch_id=b.id),'[]'));
  return jsonb_build_object('data',result);
end; $$;
