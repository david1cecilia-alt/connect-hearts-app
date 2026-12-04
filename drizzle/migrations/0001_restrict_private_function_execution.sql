REVOKE EXECUTE ON FUNCTION public.create_couple(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_couple(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_couple_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.shares_couple(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_mood_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_couple(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_couple(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_couple_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_couple(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_couple(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.join_couple(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_couple_member(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.shares_couple(uuid, uuid) TO service_role;