CREATE TABLE public.community_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000 AND content ~ '[^[:space:]]'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_comments_post_date ON public.community_comments(post_id,created_at DESC);
CREATE INDEX community_comments_author ON public.community_comments(user_id);
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT(post_id,content) ON public.community_comments TO authenticated;
CREATE POLICY comments_visible_post ON public.community_comments FOR SELECT TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL AND (SELECT auth.jwt()->>'is_anonymous')='false'
  AND EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id=post_id));
CREATE POLICY comments_write_visible_post ON public.community_comments FOR INSERT TO authenticated
WITH CHECK (user_id=(SELECT auth.uid()) AND (SELECT auth.jwt()->>'is_anonymous')='false'
  AND EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id=post_id));
NOTIFY pgrst,'reload schema';
