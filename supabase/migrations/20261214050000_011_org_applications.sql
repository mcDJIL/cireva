-- 011 - Organization applications (public self-application for BRAND/PARTNER).
--
-- Applicants register a normal CONSUMER account, then submit an application for
-- a brand or a partner organization. A PARTNER organization is unified: it both
-- collects and processes (one org, one dashboard); batch creation assigns the
-- partner's own organization as processor. Nothing is granted automatically:
-- an ADMIN staff member reviews the application (and brand ownership evidence)
-- and only then are the organization + membership provisioned. A new PARTNER
-- also receives a default collection point so it can operate immediately.

create type public.application_type as enum ('BRAND','PARTNER');
create type public.application_status as enum ('PENDING','APPROVED','REJECTED');

create table public.organization_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references public.profiles(id) on delete restrict,
  type public.application_type not null,
  org_name text not null,
  city text,
  contact_name text not null,
  contact_phone text,
  note text,
  evidence_path text,
  evidence_sha256 text,
  status public.application_status not null default 'PENDING',
  reviewer_id uuid references public.profiles(id) on delete restrict,
  review_reason text,
  created_org_id uuid references public.organizations(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint org_applications_org_name_len check (char_length(btrim(org_name)) between 1 and 120),
  constraint org_applications_city_len check (city is null or char_length(btrim(city)) between 1 and 80),
  constraint org_applications_contact_len check (char_length(btrim(contact_name)) between 1 and 80),
  constraint org_applications_phone_len check (contact_phone is null or char_length(btrim(contact_phone)) between 1 and 40),
  constraint org_applications_note_len check (note is null or char_length(btrim(note)) between 1 and 500),
  constraint org_applications_evidence_len check (evidence_sha256 is null or evidence_sha256 ~ '^[0-9a-f]{64}$'),
  constraint org_applications_brand_evidence check (type <> 'BRAND' or evidence_path is not null),
  constraint org_applications_reviewed check (status = 'PENDING' or (reviewer_id is not null and reviewed_at is not null)),
  constraint org_applications_approved_org check (status <> 'APPROVED' or created_org_id is not null)
);
-- At most one open application per applicant.
create unique index org_applications_one_pending_idx on public.organization_applications(applicant_user_id) where status = 'PENDING';
create index org_applications_status_created_idx on public.organization_applications(status, created_at desc, id desc);

alter table public.organization_applications enable row level security;
revoke all on public.organization_applications from public, anon, authenticated, service_role;

-- Applications are immutable except for the single controlled review transition
-- (PENDING -> APPROVED/REJECTED). Deletes are never allowed.
create function private.guard_organization_application() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then raise exception using errcode='23514',message='APPLICATION_IMMUTABLE'; end if;
  if old.status<>'PENDING' then raise exception using errcode='23514',message='APPLICATION_IMMUTABLE'; end if;
  if new.status not in ('APPROVED','REJECTED') or new.reviewer_id is null or new.reviewed_at is null
    or (new.id,new.applicant_user_id,new.type,new.org_name,new.created_at) is distinct from (old.id,old.applicant_user_id,old.type,old.org_name,old.created_at)
    or new.evidence_path is distinct from old.evidence_path or new.evidence_sha256 is distinct from old.evidence_sha256
  then raise exception using errcode='23514',message='APPLICATION_IMMUTABLE'; end if;
  new.updated_at:=clock_timestamp();return new;
end; $$;
create trigger organization_applications_guard before update or delete on public.organization_applications
for each row execute function private.guard_organization_application();
revoke all on function private.guard_organization_application() from public,anon,authenticated,service_role;

-- Private bucket for brand ownership evidence. No client write/read policies:
-- uploads and signed reads go through the server-only service-role transport.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('org-evidence','org-evidence',false,5242880,array['image/webp'])
on conflict (id) do nothing;

alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
  ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload','brand_read','brand_command','reward_redeem','admin_read','admin_command','application_submit','application_review'));

create function private.consume_application_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare maximum integer; duration interval; n integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_operation='application_submit' then maximum:=5; duration:=interval '1 hour';
  elsif p_operation='application_review' and public.has_staff_role(array['ADMIN']::public.staff_role[]) then maximum:=60; duration:=interval '1 hour';
  else raise exception using errcode='42501',message='FORBIDDEN'; end if;
  insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts=case when q.window_start<=clock_timestamp()-duration then 1 else q.attempts+1 end,
    window_start=case when q.window_start<=clock_timestamp()-duration then clock_timestamp() else q.window_start end
  returning attempts into n;
  return n<=maximum;
end; $$;

create function private.submit_org_application(
  p_type public.application_type,p_org_name text,p_city text,p_contact_name text,p_contact_phone text,p_note text,
  p_evidence_path text,p_evidence_sha256 text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); application uuid; pending_exists boolean;
begin
  if uid is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_consumer() then return jsonb_build_object('error','FORBIDDEN'); end if;
  if not private.consume_application_slot('application_submit') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_type is null or p_org_name is null or char_length(btrim(p_org_name)) not between 1 and 120
    or (p_city is not null and char_length(btrim(p_city)) not between 1 and 80)
    or p_contact_name is null or char_length(btrim(p_contact_name)) not between 1 and 80
    or (p_contact_phone is not null and char_length(btrim(p_contact_phone)) not between 1 and 40)
    or (p_note is not null and char_length(btrim(p_note)) not between 1 and 500)
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  if p_type='BRAND' then
    if p_evidence_path is null or p_evidence_sha256 is null
      or p_evidence_path !~ ('^'||uid::text||'/[0-9a-f-]{36}/[0-9a-f]{64}\.webp$')
      or split_part(split_part(p_evidence_path,'/',3),'.',1)<>p_evidence_sha256
      or not exists(select 1 from storage.objects where bucket_id='org-evidence' and name=p_evidence_path
        and metadata->>'mimetype'='image/webp' and (metadata->>'size')::bigint between 1 and 5242880)
    then return jsonb_build_object('error','INVALID_IMAGE'); end if;
  else
    p_evidence_path:=null;p_evidence_sha256:=null;
  end if;
  select exists(select 1 from public.organization_applications where applicant_user_id=uid and status='PENDING') into pending_exists;
  if pending_exists then return jsonb_build_object('error','DUPLICATE_REQUEST'); end if;
  begin
    insert into public.organization_applications(applicant_user_id,type,org_name,city,contact_name,contact_phone,note,evidence_path,evidence_sha256)
      values(uid,p_type,btrim(p_org_name),nullif(btrim(p_city),''),btrim(p_contact_name),nullif(btrim(p_contact_phone),''),
        nullif(btrim(p_note),''),p_evidence_path,p_evidence_sha256) returning id into application;
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',jsonb_build_object('id',application,'status','PENDING','type',p_type,'is_demo',true));
end; $$;

create function private.admin_applications(p_status public.application_status,p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.application_id desc),'[]') into rows from (
    select a.id application_id,a.type,a.org_name,a.city,a.contact_name,a.contact_phone,a.note,
      a.status,a.review_reason,a.created_org_id,a.created_at,a.reviewed_at,
      (a.evidence_path is not null) has_evidence,a.evidence_path,
      pr.display_name applicant_name,pr.city applicant_city
    from public.organization_applications a join public.profiles pr on pr.id=a.applicant_user_id
    where (p_status is null or a.status=p_status)
      and (p_before_id is null or (a.created_at,a.id)<(p_before_created_at,p_before_id))
    order by a.created_at desc,a.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

create function private.review_org_application(p_application_id uuid,p_decision text,p_reason text,p_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare app public.organization_applications; org uuid; point uuid; previous public.idempotency_requests;
  digest text; response jsonb; moment timestamptz; role public.membership_role; orgtype public.org_type; point_name text;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_application_slot('application_review') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$'
    or p_decision is null or p_decision not in ('APPROVE','REJECT')
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 240
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  digest:=encode(sha256(convert_to(jsonb_build_object('application_id',p_application_id,'decision',p_decision,'reason',btrim(p_reason))::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':review_application:'||p_key,0));
  select * into previous from public.idempotency_requests where actor_id=auth.uid() and operation='review_org_application' and key=p_key;
  if found then
    if previous.request_hash<>digest then return jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); end if;
    return jsonb_build_object('data',previous.response);
  end if;
  select * into app from public.organization_applications where id=p_application_id for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if app.status<>'PENDING' then return jsonb_build_object('error','INVALID_STATE'); end if;
  moment:=clock_timestamp();
  begin
    if p_decision='REJECT' then
      update public.organization_applications set status='REJECTED',reviewer_id=auth.uid(),review_reason=btrim(p_reason),reviewed_at=moment,updated_at=moment
        where id=app.id;
      response:=jsonb_build_object('application_id',app.id,'status','REJECTED','is_demo',true);
    else
      role:=app.type::text::public.membership_role; orgtype:=app.type::text::public.org_type;
      insert into public.organizations(type,name,active,is_demo) values(orgtype,btrim(app.org_name),true,false) returning id into org;
      insert into public.memberships(user_id,org_id,role) values(app.applicant_user_id,org,role);
      if app.type='PARTNER' then
        point_name:=left(btrim(app.org_name)||' Drop Point',120);
        insert into public.collection_points(partner_id,name,address,active,is_demo)
          values(org,point_name,coalesce(nullif(btrim(app.city),''),'Alamat menyusul'),true,false) returning id into point;
        insert into public.point_assignments(user_id,point_id) values(app.applicant_user_id,point);
      end if;
      update public.organization_applications set status='APPROVED',reviewer_id=auth.uid(),review_reason=btrim(p_reason),
        created_org_id=org,reviewed_at=moment,updated_at=moment where id=app.id;
      response:=jsonb_build_object('application_id',app.id,'status','APPROVED','type',app.type,'org_id',org,
        'default_point_id',point,'is_demo',true);
    end if;
    insert into public.audit_events(entity_type,entity_id,actor_id,actor_org_id,action,old_status,new_status,metadata,created_at)
      values('application',app.id,auth.uid(),null,case when p_decision='APPROVE' then 'APPLICATION_APPROVED' else 'APPLICATION_REJECTED' end,
        'PENDING',p_decision,jsonb_build_object('type',app.type,'org_id',org),moment);
    insert into public.idempotency_requests(actor_id,operation,key,request_hash,response,created_at)
      values(auth.uid(),'review_org_application',p_key,digest,response,moment);
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',response);
end; $$;

create function public.submit_organization_application(p_type public.application_type,p_org_name text,p_city text,p_contact_name text,
  p_contact_phone text,p_note text,p_evidence_path text,p_evidence_sha256 text)
returns jsonb language sql security invoker set search_path='' as $$
  select private.submit_org_application(p_type,p_org_name,p_city,p_contact_name,p_contact_phone,p_note,p_evidence_path,p_evidence_sha256);
$$;
create function public.list_admin_applications(p_status public.application_status,p_limit integer,p_before_created_at timestamptz,p_before_id uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.admin_applications(p_status,p_limit,p_before_created_at,p_before_id);$$;
create function public.review_organization_application(p_application_id uuid,p_decision text,p_reason text,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $$select private.review_org_application(p_application_id,p_decision,p_reason,p_idempotency_key);$$;

revoke all on function private.consume_application_slot(text),private.submit_org_application(public.application_type,text,text,text,text,text,text,text),
  private.admin_applications(public.application_status,integer,timestamptz,uuid),private.review_org_application(uuid,text,text,text),
  public.submit_organization_application(public.application_type,text,text,text,text,text,text,text),
  public.list_admin_applications(public.application_status,integer,timestamptz,uuid),public.review_organization_application(uuid,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function private.submit_org_application(public.application_type,text,text,text,text,text,text,text),
  private.admin_applications(public.application_status,integer,timestamptz,uuid),private.review_org_application(uuid,text,text,text),
  public.submit_organization_application(public.application_type,text,text,text,text,text,text,text),
  public.list_admin_applications(public.application_status,integer,timestamptz,uuid),public.review_organization_application(uuid,text,text,text)
  to authenticated;

-- Audit console now also surfaces application events.
create or replace function private.admin_audit(
  p_from timestamptz,p_to timestamptz,p_entity text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_admin_slot('admin_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or ((p_before_id is null)<>(p_before_created_at is null))
    or (p_entity is not null and p_entity not in ('claim','batch','campaign','organization','application'))
    or (p_from is not null and p_to is not null and (p_from>=p_to or p_to-p_from>interval '366 days'))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]') into rows from (
    select a.id,a.entity_type,a.entity_id,a.action,a.old_status,a.new_status,a.created_at,
      case when a.entity_type='campaign' then jsonb_strip_nulls(jsonb_build_object(
        'rate_id',a.metadata->'rate_id','product_id',a.metadata->'product_id','version',a.metadata->'version','amount_rp',a.metadata->'amount_rp'))
        when a.entity_type='organization' then jsonb_strip_nulls(jsonb_build_object('active',a.metadata->'active'))
        when a.entity_type='application' then jsonb_strip_nulls(jsonb_build_object('type',a.metadata->'type','org_id',a.metadata->'org_id'))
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
revoke all on function private.admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function private.admin_audit(timestamptz,timestamptz,text,integer,timestamptz,uuid) to authenticated;
