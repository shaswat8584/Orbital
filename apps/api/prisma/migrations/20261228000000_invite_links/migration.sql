-- Reusable invitation links. One per workspace, and one per project.
CREATE TABLE "invite_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "workspace_id" UUID NOT NULL,
  "project_id" UUID,
  "token" TEXT NOT NULL,
  "created_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invite_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invite_links_workspace_id_fkey" FOREIGN KEY ("workspace_id")
    REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "invite_links_project_id_fkey" FOREIGN KEY ("project_id")
    REFERENCES "projects" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "invite_links_created_by_id_fkey" FOREIGN KEY ("created_by_id")
    REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "invite_links_token_key" ON "invite_links" ("token");
CREATE UNIQUE INDEX "invite_links_project_id_key" ON "invite_links" ("project_id");
CREATE INDEX "invite_links_workspace_id_idx" ON "invite_links" ("workspace_id");
-- NULL never equals NULL, so the workspace link needs its own unique index.
CREATE UNIQUE INDEX "invite_links_workspace_key" ON "invite_links" ("workspace_id") WHERE "project_id" IS NULL;

ALTER TABLE "invite_links" ENABLE ROW LEVEL SECURITY;
