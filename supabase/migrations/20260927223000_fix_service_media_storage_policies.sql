-- The unqualified "name" inside the barbershops subquery resolved to
-- barbershops.name, which is a display name rather than an object path.
-- Keep uploads/deletes limited to active members of the shop identified
-- by the first folder of the Storage object path.
ALTER POLICY "service-media_member_upload" ON storage.objects
  WITH CHECK (
    bucket_id = 'service-media'
    AND EXISTS (
      SELECT 1 FROM public.barbershops AS b
      WHERE b.id::text = (storage.foldername(storage.objects.name))[1]
        AND public.is_shop_member(b.id)
    )
  );

ALTER POLICY "service-media_member_delete" ON storage.objects
  USING (
    bucket_id = 'service-media'
    AND EXISTS (
      SELECT 1 FROM public.barbershops AS b
      WHERE b.id::text = (storage.foldername(storage.objects.name))[1]
        AND public.is_shop_member(b.id)
    )
  );
