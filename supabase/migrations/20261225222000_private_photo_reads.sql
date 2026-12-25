-- Storage rechecks the current athlete or consent on authenticated reads.
-- Owners retain access needed to manage their own files.
alter policy "FitPro consent storage read" on storage.objects
using (
 bucket_id='student-photos'
 and (select private.fitpro_actor_role()) is not null
 and (
   (storage.foldername(name))[1]=(select public.fn_current_athlete_id())::text
   or (
    (select storage.allow_only_operation('storage.object.get_authenticated'))
    and exists (
      select 1 from public.student_photos p
       where p.photo_url=objects.name
         and p.athlete_id::text=(storage.foldername(objects.name))[1]
         and p.share_with_coach and p.consented_at is not null
         and private.fitpro_can_manage_athlete(p.athlete_id)
    )
   )
 )
);
