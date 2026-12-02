-- Optional display metadata. Existing services keep their IDs and defaults.
ALTER TABLE public.services
  ADD COLUMN catalogue_category text CHECK (catalogue_category IN ('Hair Services', 'Skin & Beauty', 'Other Services')),
  ADD COLUMN catalogue_photo text CHECK (catalogue_photo ~ '^[a-z][a-z0-9-]{0,63}$');
