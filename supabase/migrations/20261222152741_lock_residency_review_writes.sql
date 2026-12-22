-- All submission/review writes must go through the validated RPCs.
drop policy if exists account_exit_create_own on public.account_exit_requests;
drop policy if exists account_exit_review_manager on public.account_exit_requests;
revoke insert, update on public.account_exit_requests from authenticated;
grant select on public.account_exit_requests to authenticated;

drop policy if exists registration_create on public.pending_registrations;
drop policy if exists registration_manage on public.pending_registrations;
revoke insert, update on public.pending_registrations from authenticated;
