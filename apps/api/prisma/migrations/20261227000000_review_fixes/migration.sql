-- PostgreSQL runs this file as one transaction. If any step fails, nothing changes.

-- 1. One pending invitation per workspace and email.
-- Keep writes out between the duplicate cleanup and the unique index.
LOCK TABLE "workspace_invitations" IN SHARE ROW EXCLUSIVE MODE;

-- Keep the most recently issued valid link. Retain superseded rows for history.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY workspace_id, lower(btrim(email))
    ORDER BY expires_at DESC, updated_at DESC, id DESC
  ) AS position
  FROM "workspace_invitations"
  WHERE status = 'pending'
)
UPDATE "workspace_invitations" AS invitation
SET status = 'declined', updated_at = now()
FROM ranked
WHERE invitation.id = ranked.id AND ranked.position > 1;

UPDATE "workspace_invitations"
SET email = lower(btrim(email))
WHERE status = 'pending' AND email <> lower(btrim(email));

CREATE UNIQUE INDEX IF NOT EXISTS "workspace_invitations_pending_email_key"
  ON "workspace_invitations" (workspace_id, lower(btrim(email)))
  WHERE status = 'pending';

-- 2. Store invitation tokens as SHA-256 hashes. Links that were already sent keep working.
UPDATE "workspace_invitations"
SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');

-- 3. Sort priorities from least to most urgent.
ALTER TABLE "issues" ALTER COLUMN "priority" DROP DEFAULT;
ALTER TYPE "IssuePriority" RENAME TO "IssuePriority_old";
CREATE TYPE "IssuePriority" AS ENUM ('none', 'low', 'medium', 'high', 'urgent');
ALTER TABLE "issues" ALTER COLUMN "priority" TYPE "IssuePriority" USING ("priority"::text::"IssuePriority");
ALTER TABLE "issues" ALTER COLUMN "priority" SET DEFAULT 'none';
DROP TYPE "IssuePriority_old";

-- 4. Label names are unique per team. NULL never equals NULL, so workspace-wide labels need their own index.
DROP INDEX IF EXISTS "labels_workspace_id_name_key";
CREATE UNIQUE INDEX "labels_workspace_id_team_id_name_key" ON "labels" ("workspace_id", "team_id", "name");
CREATE UNIQUE INDEX "labels_workspace_wide_name_key" ON "labels" ("workspace_id", "name") WHERE "team_id" IS NULL;

-- 5. Remember which GitHub user proved control of an account, and when.
ALTER TABLE "github_installations" ADD COLUMN "owner_github_id" TEXT,
  ADD COLUMN "owner_verified_at" TIMESTAMP(3);
-- Existing connections have no recorded GitHub user. They keep working for seven days.
UPDATE "github_installations" SET owner_verified_at = now() WHERE connected_by_id IS NOT NULL;

-- 6. Link the GitHub copy of a comment to the Orbital comment.
ALTER TABLE "github_comment_receipts" ADD COLUMN "comment_id" UUID;
CREATE INDEX "github_comment_receipts_comment_id_idx" ON "github_comment_receipts" ("comment_id");
ALTER TABLE "github_comment_receipts" ADD CONSTRAINT "github_comment_receipts_comment_id_fkey"
  FOREIGN KEY ("comment_id") REFERENCES "comments" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 7. Recognise the changes a workspace made itself when GitHub reports them back.
CREATE TABLE "github_outbound_writes" (
  "issue_link_id" UUID NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "github_outbound_writes_pkey" PRIMARY KEY ("issue_link_id", "fingerprint"),
  CONSTRAINT "github_outbound_writes_issue_link_id_fkey" FOREIGN KEY ("issue_link_id")
    REFERENCES "issue_links" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 8. Cookie sessions.
CREATE TABLE "sessions" (
  "sid" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("sid")
);
CREATE INDEX "sessions_expires_at_idx" ON "sessions" ("expires_at");

-- 9. Row level security, with no policies: only the API reads and writes these tables.
-- It connects as the table owner, which row level security does not restrict.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "teams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "team_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "team_statuses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "issues" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "labels" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_IssueLabels" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "comments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "saved_views" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "github_installations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "issue_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "github_comment_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "github_outbound_writes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
