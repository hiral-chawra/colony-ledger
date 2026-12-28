-- Multi-society creation, society directory listing, role-based signup
-- (resident, treasurer, committee, guard), committee approval queue sync,
-- and active member directory lookup.

alter table public.colonies
  add column if not exists city text not null default '',
  add column if not exists committee_contact text not null default '',
  add column if not exists created_by uuid references auth.users(id);

alter table public.pending_registrations
  add column if not exists requested_role text not null default 'resident';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pending_registrations_requested_role_check'
      and conrelid = 'public.pending_registrations'::regclass
  ) then
    alter table public.pending_registrations
      add constraint pending_registrations_requested_role_check
      check (requested_role in ('resident', 'treasurer', 'committee', 'guard'));
  end if;
end;
$$;

drop policy if exists pending_registration_read_committee on public.pending_registrations;
create policy pending_registration_read_committee
  on public.pending_registrations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.colony_members cm
      where cm.colony_id = pending_registrations.colony_id
        and cm.user_id = (select auth.uid())
        and cm.status = 'active'
        and lower(cm.role) in ('committee', 'president', 'secretary')
    )
  );

-- Keep Storage RLS aligned with active colony_members role first, then JWT metadata.
create or replace function public.colony_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select case
        when lower(cm.role) in ('committee', 'president', 'secretary') then 'committee'
        when lower(cm.role) = 'treasurer' then 'treasurer'
        when lower(cm.role) = 'guard' then 'guard'
        else 'resident'
      end
      from public.colony_members cm
      where cm.user_id = auth.uid()
        and cm.status = 'active'
      order by cm.created_at asc
      limit 1
    ),
    nullif(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    nullif(auth.jwt() -> 'user_metadata' ->> 'role', ''),
    'resident'
  );
$$;

-- Public society directory (returns only non-sensitive metadata so users on any device can pick a society)
create or replace function public.list_public_colonies()
returns table (
  id uuid,
  name text,
  city text,
  committee_contact text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, coalesce(c.city, ''), coalesce(c.committee_contact, ''), c.created_at
  from public.colonies c
  order by c.created_at desc;
$$;

-- Create a new society and register the founding committee member / initial secretary as active immediately
create or replace function public.create_society_with_committee(
  p_name text,
  p_city text default '',
  p_committee_contact text default '',
  p_flat_no text default 'OFFICE',
  p_phone text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_colony_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_contact text := trim(coalesce(p_committee_contact, ''));
  v_flat text := upper(trim(coalesce(nullif(p_flat_no, ''), 'OFFICE')));
  v_email text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'Society name is required' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.colony_members
    where user_id = v_user_id and status = 'active'
  ) then
    raise exception 'This account already belongs to an active society' using errcode = '23505';
  end if;

  select email into v_email from auth.users where id = v_user_id;
  if v_contact = '' then
    v_contact := coalesce(v_email, 'Founding Secretary');
  end if;

  insert into public.colonies (name, city, committee_contact, created_by)
  values (v_name, v_city, v_contact, v_user_id)
  returning id into v_colony_id;

  insert into public.colony_members (colony_id, user_id, role, flat_no, status)
  values (v_colony_id, v_user_id, 'committee', v_flat, 'active');

  if v_flat <> 'OFFICE' then
    insert into public.residents (colony_id, user_id, name, flat_no, block, phone, email, resident_type, status, is_occupied)
    values (
      v_colony_id,
      v_user_id,
      v_contact,
      v_flat,
      split_part(v_flat, '-', 1),
      trim(coalesce(p_phone, '')),
      coalesce(v_email, ''),
      'owner',
      'pending',
      true
    )
    on conflict do nothing;
  end if;

  return jsonb_build_object(
    'colony_id', v_colony_id,
    'name', v_name,
    'city', v_city,
    'committee_contact', v_contact,
    'role', 'committee',
    'flat_no', v_flat
  );
end;
$$;

-- Replace 4-arg submit_residency_request with 6-arg version (preserving defaults for 4-arg callers)
drop function if exists public.submit_residency_request(text, text, text, text);

create or replace function public.submit_residency_request(
  p_flat_no text,
  p_name text,
  p_phone text default '',
  p_resident_type text default 'owner',
  p_colony_id uuid default null,
  p_role text default 'resident'
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_colony_id uuid;
  v_email text;
  v_member public.colony_members%rowtype;
  v_registration_id bigint;
  v_role text := lower(trim(coalesce(nullif(p_role, ''), 'resident')));
  v_flat text := upper(trim(coalesce(p_flat_no, '')));
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_role not in ('resident', 'treasurer', 'committee', 'guard') then
    raise exception 'Role must be resident, treasurer, committee, or guard' using errcode = '22023';
  end if;
  if trim(coalesce(p_name, '')) = '' then
    raise exception 'Full name is required' using errcode = '22023';
  end if;

  if v_flat = '' then
    if v_role = 'resident' then
      raise exception 'Flat number is required for residents' using errcode = '22023';
    elsif v_role = 'treasurer' then
      v_flat := 'TREASURER';
    elsif v_role = 'committee' then
      v_flat := 'COMMITTEE';
    else
      v_flat := 'MAIN GATE';
    end if;
  end if;

  if p_resident_type not in ('owner', 'tenant') then
    raise exception 'Resident type must be owner or tenant' using errcode = '22023';
  end if;

  if p_colony_id is not null then
    select id into v_colony_id from public.colonies where id = p_colony_id;
    if v_colony_id is null then
      raise exception 'Selected society was not found' using errcode = 'P0002';
    end if;
  else
    select id into v_colony_id from public.colonies order by created_at desc limit 1;
    if v_colony_id is null then
      raise exception 'No society has been created yet' using errcode = 'P0002';
    end if;
  end if;

  if v_role = 'resident' and exists (
    select 1 from public.colony_members
    where colony_id = v_colony_id
      and upper(trim(flat_no)) = v_flat
      and role = 'resident'
      and status = 'active'
      and user_id <> v_user_id
  ) then
    raise exception 'This flat already has an active resident account' using errcode = '23505';
  end if;

  select * into v_member
  from public.colony_members
  where colony_id = v_colony_id and user_id = v_user_id
  for update;

  if found and v_member.status = 'active' then
    raise exception 'This account already has active society access' using errcode = '23505';
  end if;
  if found and v_member.rejection_count >= 5 then
    raise exception 'You have used all five registration attempts. Contact the Society Committee.' using errcode = 'P0001';
  end if;

  if found then
    update public.colony_members
    set flat_no = v_flat, status = 'pending', role = v_role
    where id = v_member.id;
  else
    insert into public.colony_members (colony_id, user_id, role, flat_no, status)
    values (v_colony_id, v_user_id, v_role, v_flat, 'pending');
  end if;

  select email into v_email from auth.users where id = v_user_id;

  insert into public.pending_registrations (
    colony_id, user_id, name, flat_no, phone, email, resident_type, requested_role, document_note, status
  ) values (
    v_colony_id, v_user_id, trim(p_name), v_flat, trim(coalesce(p_phone, '')),
    coalesce(v_email, ''), p_resident_type, v_role, '', 'pending'
  ) returning id into v_registration_id;

  return v_registration_id;
end;
$$;

-- Update review_residency_request to activate the requested role (resident, treasurer, committee, or guard)
create or replace function public.review_residency_request(p_registration_id bigint, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration public.pending_registrations%rowtype;
  v_member public.colony_members%rowtype;
  v_resident_id bigint;
  v_actor uuid := auth.uid();
  v_role text;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_registration
  from public.pending_registrations
  where id = p_registration_id
  for update;

  if not found or v_registration.status <> 'pending' then
    raise exception 'Pending registration was not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.colony_members m
    where m.colony_id = v_registration.colony_id
      and m.user_id = v_actor
      and m.status = 'active'
      and m.role in ('committee', 'president', 'secretary')
  ) then
    raise exception 'Only the Society Committee can review membership requests' using errcode = '42501';
  end if;

  select * into v_member
  from public.colony_members
  where colony_id = v_registration.colony_id and user_id = v_registration.user_id
  for update;

  if not found or v_member.status <> 'pending' then
    raise exception 'Membership request is no longer pending' using errcode = 'P0002';
  end if;

  v_role := lower(trim(coalesce(nullif(v_registration.requested_role, ''), v_member.role, 'resident')));
  if v_role not in ('resident', 'treasurer', 'committee', 'guard') then
    v_role := 'resident';
  end if;

  if p_approve then
    if v_role = 'resident' then
      if exists (
        select 1 from public.colony_members m
        where m.colony_id = v_registration.colony_id
          and upper(trim(m.flat_no)) = upper(trim(v_registration.flat_no))
          and m.role = 'resident'
          and m.status = 'active'
          and m.user_id <> v_registration.user_id
      ) then
        raise exception 'This flat already has an active resident account' using errcode = '23505';
      end if;

      select id into v_resident_id
      from public.residents
      where colony_id = v_registration.colony_id
        and upper(trim(flat_no)) = upper(trim(v_registration.flat_no))
      order by id limit 1 for update;

      if v_resident_id is null then
        insert into public.residents (colony_id, user_id, name, flat_no, block, phone, email, resident_type, status, is_occupied)
        values (
          v_registration.colony_id,
          v_registration.user_id,
          v_registration.name,
          v_registration.flat_no,
          split_part(v_registration.flat_no, '-', 1),
          v_registration.phone,
          v_registration.email,
          v_registration.resident_type,
          'pending',
          true
        );
      else
        update public.residents
        set user_id = v_registration.user_id,
            name = v_registration.name,
            phone = v_registration.phone,
            email = v_registration.email,
            resident_type = v_registration.resident_type,
            is_occupied = true
        where id = v_resident_id;
      end if;
    end if;

    update public.colony_members
    set status = 'active', role = v_role
    where id = v_member.id;

    update public.pending_registrations
    set status = 'approved'
    where id = v_registration.id;
  else
    update public.colony_members
    set status = 'suspended', rejection_count = rejection_count + 1
    where id = v_member.id;

    update public.pending_registrations
    set status = 'rejected'
    where id = v_registration.id;
  end if;
end;
$$;

-- Sync active colony members (residents, treasurer, committee, guard) for Committee / Treasurer UI
create or replace function public.get_colony_members(p_colony_id uuid)
returns table (
  member_id bigint,
  colony_id uuid,
  user_id uuid,
  role text,
  flat_no text,
  status text,
  rejection_count integer,
  created_at timestamptz,
  full_name text,
  email text,
  phone text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.colony_members cm
    where cm.colony_id = p_colony_id
      and cm.user_id = v_actor
      and cm.status = 'active'
      and lower(cm.role) in ('committee', 'president', 'secretary', 'treasurer')
  ) then
    raise exception 'Only Society Committee or Treasurer can view the member directory' using errcode = '42501';
  end if;

  return query
  select
    cm.id as member_id,
    cm.colony_id,
    cm.user_id,
    cm.role,
    cm.flat_no,
    cm.status,
    cm.rejection_count,
    cm.created_at,
    coalesce(
      nullif(r.name, ''),
      nullif(u.raw_user_meta_data->>'full_name', ''),
      u.email,
      'Member'
    ) as full_name,
    coalesce(u.email, r.email, '') as email,
    coalesce(nullif(r.phone, ''), u.raw_user_meta_data->>'phone', '') as phone
  from public.colony_members cm
  left join auth.users u on u.id = cm.user_id
  left join lateral (
    select res.name, res.email, res.phone
    from public.residents res
    where res.colony_id = cm.colony_id and res.user_id = cm.user_id
    order by res.id desc
    limit 1
  ) r on true
  where cm.colony_id = p_colony_id
  order by cm.created_at desc;
end;
$$;

-- Allow Committee to suspend or reactivate a non-self member
create or replace function public.update_colony_member_status(p_member_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_target public.colony_members%rowtype;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended') then
    raise exception 'Status must be active or suspended' using errcode = '22023';
  end if;

  select * into v_target from public.colony_members where id = p_member_id for update;
  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if v_target.user_id = v_actor then
    raise exception 'You cannot change your own active membership status' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.colony_members cm
    where cm.colony_id = v_target.colony_id
      and cm.user_id = v_actor
      and cm.status = 'active'
      and lower(cm.role) in ('committee', 'president', 'secretary')
  ) then
    raise exception 'Only the Society Committee can update member access' using errcode = '42501';
  end if;

  update public.colony_members set status = p_status where id = p_member_id;
end;
$$;

-- Keep legacy RPC aligned
create or replace function public.request_colony_membership(flat_number text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user auth.users%rowtype;
begin
  select * into v_user from auth.users where id = auth.uid();
  perform public.submit_residency_request(
    flat_number,
    coalesce(v_user.raw_user_meta_data->>'full_name', v_user.email, 'Resident'),
    coalesce(v_user.raw_user_meta_data->>'phone', ''),
    coalesce(nullif(v_user.raw_user_meta_data->>'resident_type', ''), 'owner'),
    nullif(v_user.raw_user_meta_data->>'colony_id', '')::uuid,
    coalesce(nullif(v_user.raw_user_meta_data->>'requested_role', ''), 'resident')
  );
end;
$$;

revoke all on function public.list_public_colonies() from public;
grant execute on function public.list_public_colonies() to anon, authenticated, service_role;

revoke all on function public.create_society_with_committee(text, text, text, text, text) from public, anon;
grant execute on function public.create_society_with_committee(text, text, text, text, text) to authenticated, service_role;

revoke all on function public.submit_residency_request(text, text, text, text, uuid, text) from public, anon;
grant execute on function public.submit_residency_request(text, text, text, text, uuid, text) to authenticated, service_role;

revoke all on function public.review_residency_request(bigint, boolean) from public, anon;
grant execute on function public.review_residency_request(bigint, boolean) to authenticated, service_role;

revoke all on function public.get_colony_members(uuid) from public, anon;
grant execute on function public.get_colony_members(uuid) to authenticated, service_role;

revoke all on function public.update_colony_member_status(bigint, text) from public, anon;
grant execute on function public.update_colony_member_status(bigint, text) to authenticated, service_role;

revoke all on function public.request_colony_membership(text) from public, anon;
grant execute on function public.request_colony_membership(text) to authenticated, service_role;
