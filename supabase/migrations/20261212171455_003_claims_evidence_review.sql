-- T08: claim/evidence/review foundation. No recognition, QR or financial RPC yet.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create type public.claim_status as enum (
  'SCANNED', 'AWAITING_CONFIRMATION', 'REVIEW_REQUIRED', 'READY_FOR_DROPOFF',
  'COLLECTED', 'IN_TRANSIT', 'RECEIVED_BY_PROCESSOR', 'PROCESSING_COMPLETED',
  'RECOVERED', 'NOT_RECOVERED', 'REJECTED', 'EXPIRED'
);
create type public.capture_source as enum ('CAMERA', 'MANUAL_REVIEW');
create type public.vision_source as enum ('VISION_MODEL', 'MANUAL_REVIEW');
create type public.vision_decision as enum ('SUGGEST', 'REVIEW', 'APPROVE', 'REJECT');

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  consumer_id uuid not null references public.profiles(id) on delete restrict,
  point_id uuid not null references public.collection_points(id) on delete restrict,
  product_id uuid references public.products(id) on delete restrict,
  campaign_rate_id uuid references public.campaign_rates(id) on delete restrict,
  rate_snapshot jsonb,
  status public.claim_status not null default 'SCANNED',
  expires_at timestamptz,
  version integer not null default 1 check (version > 0),
  is_demo boolean not null default true check (is_demo),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint claims_confirmed_fields check (
    status not in ('READY_FOR_DROPOFF','COLLECTED','IN_TRANSIT','RECEIVED_BY_PROCESSOR',
      'PROCESSING_COMPLETED','RECOVERED','NOT_RECOVERED','EXPIRED')
    or (product_id is not null and campaign_rate_id is not null
      and rate_snapshot is not null and expires_at is not null)
  ),
  constraint claims_snapshot_object check (rate_snapshot is null or jsonb_typeof(rate_snapshot) = 'object')
);
create index claims_consumer_created_idx on public.claims(consumer_id, created_at desc, id desc);
create index claims_point_status_idx on public.claims(point_id,status);
create index claims_product_status_idx on public.claims(product_id,status);
create index claims_review_queue_idx on public.claims(created_at,id) where status = 'REVIEW_REQUIRED';

create table public.claim_images (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.claims(id) on delete restrict,
  private_path text not null unique,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  phash text,
  captured_at timestamptz not null default now(),
  capture_source public.capture_source not null,
  created_at timestamptz not null default now()
);
create index claim_images_sha256_idx on public.claim_images(sha256);

create table public.vision_results (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete restrict,
  model_version text check (char_length(model_version) between 1 and 200),
  candidates jsonb not null default '[]'::jsonb
    check (jsonb_typeof(candidates) = 'array' and jsonb_array_length(candidates) <= 10),
  confidence numeric check (confidence between 0 and 1),
  source public.vision_source not null,
  decision public.vision_decision not null,
  reasons jsonb not null check (jsonb_typeof(reasons) = 'array' and jsonb_array_length(reasons) <= 10),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint vision_review_actor check (
    (decision in ('APPROVE','REJECT') and source = 'MANUAL_REVIEW' and reviewed_by is not null)
    or (decision in ('SUGGEST','REVIEW') and reviewed_by is null)
  ),
  constraint vision_candidate_required check (decision not in ('SUGGEST','APPROVE') or jsonb_array_length(candidates) > 0)
  ,constraint vision_reject_reason check (decision <> 'REJECT' or jsonb_array_length(reasons) > 0)
);
create index vision_results_claim_created_idx on public.vision_results(claim_id,created_at desc);
alter table public.ledger_entries add constraint ledger_entries_claim_fk
  foreign key (claim_id) references public.claims(id) on delete restrict;

create function private.guard_claim_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consumer_id <> old.consumer_id or new.point_id <> old.point_id
     or new.created_at <> old.created_at or new.is_demo <> old.is_demo then
    raise exception using errcode = '23514', message = 'CLAIM_IDENTITY_IMMUTABLE';
  end if;
  if old.rate_snapshot is not null and
     (new.rate_snapshot is distinct from old.rate_snapshot
      or new.campaign_rate_id is distinct from old.campaign_rate_id
      or new.product_id is distinct from old.product_id
      or new.expires_at is distinct from old.expires_at) then
    raise exception using errcode = '23514', message = 'CLAIM_SNAPSHOT_IMMUTABLE';
  end if;
  if new.status <> old.status and not (
    (old.status = 'SCANNED' and new.status in ('AWAITING_CONFIRMATION','REVIEW_REQUIRED'))
    or (old.status = 'REVIEW_REQUIRED' and new.status in ('AWAITING_CONFIRMATION','REJECTED'))
    or (old.status = 'AWAITING_CONFIRMATION' and new.status = 'READY_FOR_DROPOFF')
    or (old.status = 'READY_FOR_DROPOFF' and new.status in ('COLLECTED','REJECTED','EXPIRED'))
    or (old.status = 'COLLECTED' and new.status = 'IN_TRANSIT')
    or (old.status = 'IN_TRANSIT' and new.status = 'RECEIVED_BY_PROCESSOR')
    or (old.status = 'RECEIVED_BY_PROCESSOR' and new.status in ('RECOVERED','NOT_RECOVERED','PROCESSING_COMPLETED'))
  ) then raise exception using errcode = '23514', message = 'INVALID_STATE'; end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;
create trigger claims_guard before update on public.claims
for each row execute function private.guard_claim_update();

create function private.evidence_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception using errcode = '23514', message = 'EVIDENCE_APPEND_ONLY'; end;
$$;
create trigger claim_images_append_only before update or delete on public.claim_images
for each row execute function private.evidence_append_only();
create trigger vision_results_append_only before update or delete on public.vision_results
for each row execute function private.evidence_append_only();

create function private.validate_vision_result() returns trigger
language plpgsql set search_path = '' as $$
declare candidate jsonb; reason jsonb;
begin
  for candidate in select value from jsonb_array_elements(new.candidates) loop
    if jsonb_typeof(candidate) <> 'object'
       or not exists (select 1 from public.products p join public.organizations o on o.id = p.brand_id
         where p.id::text = candidate->>'product_id' and p.eligible and o.active)
    then raise exception using errcode = '23514', message = 'INVALID_CANDIDATE'; end if;
  end loop;
  for reason in select value from jsonb_array_elements(new.reasons) loop
    if jsonb_typeof(reason) <> 'string' or char_length(reason #>> '{}') not between 1 and 240
    then raise exception using errcode = '23514', message = 'INVALID_REVIEW_REASON'; end if;
  end loop;
  if new.reviewed_by is not null and not exists (
    select 1 from public.staff_roles where user_id = new.reviewed_by and role in ('REVIEWER','ADMIN')
  ) then raise exception using errcode = '23514', message = 'FORBIDDEN'; end if;
  return new;
end;
$$;
create trigger vision_results_validate before insert on public.vision_results
for each row execute function private.validate_vision_result();

create function private.is_consumer() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and exists (select 1 from public.profiles where id = auth.uid())
    and not exists (select 1 from public.memberships where user_id = auth.uid())
    and not exists (select 1 from public.staff_roles where user_id = auth.uid());
$$;
create function private.can_read_claim_evidence(target_claim uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.claims c where c.id = target_claim and (
    c.consumer_id = auth.uid() or (c.status = 'REVIEW_REQUIRED'
      and public.has_staff_role(array['REVIEWER','ADMIN']::public.staff_role[]))
  ));
$$;

alter table public.claims enable row level security;
alter table public.claim_images enable row level security;
alter table public.vision_results enable row level security;
revoke all on public.claims, public.claim_images, public.vision_results from public, anon, authenticated;
grant select on public.claims, public.claim_images, public.vision_results to authenticated;
grant select, insert, update, delete on public.claims, public.claim_images, public.vision_results to service_role;
create policy claims_owner_or_review_queue on public.claims for select to authenticated using (
  consumer_id = (select auth.uid()) or (status = 'REVIEW_REQUIRED'
    and public.has_staff_role(array['REVIEWER','ADMIN']::public.staff_role[]))
);
create policy claim_images_owner_or_review_queue on public.claim_images for select to authenticated
  using (private.can_read_claim_evidence(claim_id));
create policy vision_results_owner_or_review_queue on public.vision_results for select to authenticated
  using (private.can_read_claim_evidence(claim_id));

-- Only normalized server uploads; no INSERT/UPDATE/DELETE storage policy for clients.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('claim-evidence','claim-evidence',false,5242880,array['image/webp']);
create policy claim_evidence_read on storage.objects for select to authenticated using (
  bucket_id = 'claim-evidence' and exists (
    select 1 from public.claim_images i where i.private_path = name
      and private.can_read_claim_evidence(i.claim_id)
  )
);

-- Durable quota shared across application instances. One row per actor/operation.
create table private.claim_request_limits (
  actor_id uuid not null references public.profiles(id) on delete restrict,
  operation text not null check (operation in ('claim_upload','evidence_read')),
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key(actor_id,operation)
);
alter table private.claim_request_limits enable row level security;
revoke all on private.claim_request_limits from public, anon, authenticated, service_role;
create function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'AUTH_REQUIRED'; end if;
  if p_operation = 'claim_upload' and private.is_consumer() then
    quota := 10; duration := interval '10 minutes';
  elsif p_operation = 'evidence_read' then quota := 60; duration := interval '1 minute';
  else raise exception using errcode = '42501', message = 'FORBIDDEN'; end if;
  insert into private.claim_request_limits as limits(actor_id,operation,window_start,attempts)
  values (auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts = case when limits.window_start <= clock_timestamp() - duration then 1 else limits.attempts + 1 end,
    window_start = case when limits.window_start <= clock_timestamp() - duration then clock_timestamp() else limits.window_start end
  returning attempts into count_used;
  return count_used <= quota;
end;
$$;
create function public.consume_claim_request_slot(p_operation text) returns boolean
language sql security invoker set search_path = '' as $$
  select private.consume_claim_request_slot(p_operation);
$$;

create function private.create_claim(p_point_id uuid, p_private_path text, p_capture_source public.capture_source)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare claim_id uuid; image_id uuid; image_hash text;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'AUTH_REQUIRED'; end if;
  if not private.is_consumer() then raise exception using errcode = '42501', message = 'FORBIDDEN'; end if;
  if p_capture_source is null or p_private_path is null or not (
    p_private_path ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}\.webp$')
  ) then raise exception using errcode = '22023', message = 'VALIDATION_ERROR'; end if;
  if not exists (select 1 from public.collection_points p join public.organizations o on o.id = p.partner_id
    where p.id = p_point_id and p.active and o.active and o.type = 'PARTNER')
  then raise exception using errcode = 'P0002', message = 'NOT_FOUND'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'claim-evidence' and name = p_private_path
    and metadata->>'mimetype' = 'image/webp' and (metadata->>'size')::bigint between 1 and 5242880)
  then raise exception using errcode = '22023', message = 'INVALID_IMAGE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':create_claim',0));
  if (select count(*) from public.claims where consumer_id = auth.uid() and created_at > now() - interval '10 minutes') >= 10
  then raise exception using errcode = 'P0001', message = 'RATE_LIMITED'; end if;
  image_hash := split_part(split_part(p_private_path,'/',3),'.',1);
  insert into public.claims(consumer_id,point_id) values (auth.uid(),p_point_id) returning id into claim_id;
  insert into public.claim_images(claim_id,private_path,sha256,capture_source)
    values (claim_id,p_private_path,image_hash,p_capture_source) returning id into image_id;
  return jsonb_build_object('id',claim_id,'status','SCANNED','image_id',image_id,'is_demo',true);
exception when unique_violation then
  raise exception using errcode = '23505', message = 'DUPLICATE_REQUEST';
end;
$$;
create function public.create_claim(p_point_id uuid, p_private_path text, p_capture_source public.capture_source)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.create_claim(p_point_id,p_private_path,p_capture_source);
$$;

revoke all on all functions in schema private from public, anon, authenticated, service_role;
grant execute on function private.is_consumer(), private.can_read_claim_evidence(uuid),
  private.consume_claim_request_slot(text), private.create_claim(uuid,text,public.capture_source) to authenticated;
revoke all on function public.create_claim(uuid,text,public.capture_source), public.consume_claim_request_slot(text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_claim(uuid,text,public.capture_source), public.consume_claim_request_slot(text) to authenticated;
