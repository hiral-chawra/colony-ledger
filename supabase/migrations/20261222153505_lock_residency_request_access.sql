-- Request rows are only created/reviewed by validated SECURITY DEFINER RPCs.
revoke insert, update, delete on public.account_exit_requests from anon, authenticated;
grant select on public.account_exit_requests to authenticated;

revoke insert, update, delete on public.pending_registrations from anon, authenticated;
