BEGIN;

-- Existing installations stay unclaimed until the connecting admin verifies with GitHub.
ALTER TABLE public.github_installations
  ADD COLUMN IF NOT EXISTS connected_by_id uuid;

CREATE INDEX IF NOT EXISTS github_installations_workspace_id_connected_by_id_idx
  ON public.github_installations (workspace_id, connected_by_id);

COMMIT;
