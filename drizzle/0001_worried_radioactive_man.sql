CREATE TYPE "public"."milestone_kind" AS ENUM('acquisition', 'permit', 'salesStart', 'sold75', 'constructionStart', 'completion', 'handover');--> statement-breakpoint
CREATE TABLE "project_milestones" (
	"organization_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" "milestone_kind" NOT NULL,
	"planned_date" date,
	CONSTRAINT "project_milestones_organization_id_project_id_kind_pk" PRIMARY KEY("organization_id","project_id","kind")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "projects_org_id" ON "projects" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "project_milestones" ADD CONSTRAINT "project_milestones_project_org_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE cascade ON UPDATE no action;
