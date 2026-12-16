-- 013: auto-discard unidentified / manual-review AI scan results (user-approved scope change).
-- When the vision outcome is REVIEW (unknown item, low confidence, ineligible or invented
-- candidate), the claim, its image row and the stored object are removed instead of
-- persisting a REVIEW_REQUIRED claim. The consumer is told to rescan; nothing enters
-- the history or the admin review queue. Append-only evidence triggers stay in force
-- for every other caller via the transaction-local app.claim_discard_in_progress flag.

create or replace function private.evidence_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('app.claim_discard_in_progress', true), '') = 'on' then
    return old;
  end if;
  raise exception using errcode = '23514', message = 'EVIDENCE_APPEND_ONLY';
end;
$$;

create or replace function private.record_vision_result(
  p_claim_id uuid,p_consumer_id uuid,p_lease_id uuid,p_expected_version integer,p_result jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare claim public.claims; candidates jsonb; reasons jsonb; evidence_path text;
  decision public.vision_decision; source public.vision_source; model text; valid_count integer;
begin
  -- EXECUTE is service_role-only. Actor is checked against the owner's active lease.
  select * into claim from public.claims where id=p_claim_id and consumer_id=p_consumer_id for update;
  if not found then raise exception using errcode='P0002',message='NOT_FOUND'; end if;
  if claim.status <> 'SCANNED' then return private.recognition_receipt(claim.id); end if;
  if claim.version <> p_expected_version or not exists (
    select 1 from private.claim_identification_leases where claim_id=claim.id and lease_id=p_lease_id
      and version=p_expected_version and expires_at>clock_timestamp()
  ) then raise exception using errcode='P0001',message='VERSION_CONFLICT'; end if;

  decision := (p_result->>'decision')::public.vision_decision;
  source := (p_result->>'source')::public.vision_source;
  model := p_result->>'model_version';
  candidates := p_result->'candidates'; reasons := p_result->'reasons';
  if decision is null or decision not in ('SUGGEST','REVIEW') or source is null
    or candidates is null or jsonb_typeof(candidates)<>'array' or jsonb_array_length(candidates)>3
    or reasons is null or jsonb_typeof(reasons)<>'array' or jsonb_array_length(reasons)>10
    or char_length(model)>200
  then raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;

  -- Revalidate eligibility at commit, not just the catalog fetched before I/O.
  perform p.id from public.products p join public.organizations o on o.id=p.brand_id
    where p.id::text in (select value->>'product_id' from jsonb_array_elements(candidates))
    order by p.id for share of p,o;
  select count(distinct p.id) into valid_count from public.products p join public.organizations o on o.id=p.brand_id
    where p.id::text in (select value->>'product_id' from jsonb_array_elements(candidates)) and p.eligible and o.active and o.type='BRAND';
  if valid_count <> jsonb_array_length(candidates) or (decision='SUGGEST' and valid_count=0) then
    decision := 'REVIEW'; candidates := '[]'; reasons := '["vision_candidate_ineligible"]';
  end if;

  -- Unidentified / uncertain outcomes leave no data behind: drop evidence and claim.
  if decision = 'REVIEW' then
    select private_path into evidence_path from public.claim_images where claim_id = claim.id;
    perform set_config('app.claim_discard_in_progress', 'on', true);
    begin
      delete from storage.objects where bucket_id='claim-evidence' and name = evidence_path;
    exception when others then null; -- claim_images removal already removes the access path
    end;
    delete from public.claim_images where claim_id = claim.id;
    delete from private.claim_identification_leases where claim_id = claim.id;
    delete from public.claims where id = claim.id;
    return jsonb_build_object('claim_id',p_claim_id,'status','DISCARDED','candidates','[]'::jsonb,
      'source',source,'model_version',model,'reasons',reasons);
  end if;

  -- Persist only catalog IDs, never model-supplied scores, prose, prices or PII.
  select coalesce(jsonb_agg(jsonb_build_object('product_id',value->>'product_id') order by ordinality),'[]')
    into candidates from jsonb_array_elements(candidates) with ordinality;
  insert into public.vision_results(claim_id,source,decision,model_version,candidates,confidence,reasons,created_at)
    values (claim.id,source,decision,model,candidates,null,reasons,clock_timestamp());
  update public.claims set status='AWAITING_CONFIRMATION'::public.claim_status where id=claim.id;
  delete from private.claim_identification_leases where claim_id=claim.id;
  return private.recognition_receipt(claim.id);
end;
$$;
