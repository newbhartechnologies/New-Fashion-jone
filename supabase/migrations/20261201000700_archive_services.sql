ALTER TABLE public.services
  ADD COLUMN deleted_at timestamptz,
  ADD CONSTRAINT services_archived_are_inactive
    CHECK (deleted_at IS NULL OR NOT is_active);
