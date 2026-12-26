BEGIN;

-- Keep writes out between duplicate cleanup and creation of the partial index.
LOCK TABLE workspace_invitations IN SHARE ROW EXCLUSIVE MODE;

-- Keep the most recently issued valid link. Retain superseded rows for history.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY workspace_id, lower(btrim(email))
    ORDER BY expires_at DESC, updated_at DESC, id DESC
  ) AS position
  FROM workspace_invitations
  WHERE status = 'pending'
)
UPDATE workspace_invitations AS invitation
SET status = 'declined', updated_at = now()
FROM ranked
WHERE invitation.id = ranked.id AND ranked.position > 1;

UPDATE workspace_invitations
SET email = lower(btrim(email))
WHERE status = 'pending' AND email <> lower(btrim(email));

CREATE UNIQUE INDEX IF NOT EXISTS workspace_invitations_pending_email_key
  ON workspace_invitations (workspace_id, lower(btrim(email)))
  WHERE status = 'pending';

COMMIT;
