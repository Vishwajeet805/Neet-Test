-- The Supabase-managed RLS auto-enable event trigger is a database hook,
-- not a public RPC. Prevent browser/API roles from invoking its SECURITY DEFINER
-- function directly while preserving execution by the database owner.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
