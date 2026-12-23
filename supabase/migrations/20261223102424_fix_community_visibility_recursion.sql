-- Check only ownership, without re-entering the posts SELECT policy during writes.
CREATE FUNCTION private.fitpro_owns_community_post(p_post_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT coalesce((SELECT auth.jwt()->>'is_anonymous')::boolean,false)
    AND EXISTS (SELECT 1 FROM public.community_posts p
      WHERE p.id = p_post_id AND p.user_id = (SELECT auth.uid()))
$$;
REVOKE ALL ON FUNCTION private.fitpro_owns_community_post(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.fitpro_owns_community_post(uuid) TO authenticated;

-- ALL also participates in SELECT, causing community_posts -> feed_visibility -> community_posts.
-- Keep "fv read" and the post visibility rules unchanged.
DROP POLICY "fv write author" ON public.feed_visibility;
CREATE POLICY "fv insert author" ON public.feed_visibility FOR INSERT TO authenticated
  WITH CHECK (private.fitpro_owns_community_post(feed_visibility.post_id));
CREATE POLICY "fv update author" ON public.feed_visibility FOR UPDATE TO authenticated
  USING (private.fitpro_owns_community_post(feed_visibility.post_id))
  WITH CHECK (private.fitpro_owns_community_post(feed_visibility.post_id));
CREATE POLICY "fv delete author" ON public.feed_visibility FOR DELETE TO authenticated
  USING (private.fitpro_owns_community_post(feed_visibility.post_id));
