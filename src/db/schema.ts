import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ProjectInputRaw } from "@/lib/calc/schema";

/**
 * Datenmodell Ausbaustufe 1 (Neon Postgres über Vercel Marketplace, Auth.js).
 * Mandantenfähig von Anfang an (organization_id), damit Stufe 2 (SaaS) kein Umbau wird.
 */

// ---------- Auth.js (Tabellen-Form vom Drizzle-Adapter vorgegeben) ----------
export const users = pgTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  locale: text("locale").notNull().default("de"),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// ---------- Mandanten & Lizenz ----------
export const orgRole = pgEnum("org_role", ["owner", "admin", "member"]);
export const projectRole = pgEnum("project_role", ["owner", "editor", "commenter"]);
export const subscriptionStatus = pgEnum("subscription_status", ["none", "trialing", "active", "past_due", "canceled"]);

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Stufe 2: Logo, Deckblatt, Briefpapier für Exporte */
  branding: jsonb("branding").$type<{ logoUrl?: string; primaryColor?: string; letterheadUrl?: string }>(),
  /** Bezahlstatus (Stripe-Webhook setzt das in Stufe 2). Ohne "active"/"trialing" kein Arbeiten. */
  subscriptionStatus: subscriptionStatus("subscription_status").notNull().default("none"),
  subscriptionValidUntil: timestamp("subscription_valid_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: orgRole("role").notNull().default("member"),
  },
  (t) => [uniqueIndex("memberships_org_user").on(t.organizationId, t.userId), index("memberships_user").on(t.userId)],
);

// ---------- Projekte ----------
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address"),
    /** Arbeitsstand – validiert mit zod (ProjectInput), schemaVersion für Migrationen */
    input: jsonb("input").$type<ProjectInputRaw>().notNull(),
    archived: boolean("archived").notNull().default(false),
    createdBy: text("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("projects_org").on(t.organizationId),
    uniqueIndex("projects_org_id").on(t.organizationId, t.id),
  ],
);

export const milestoneKind = pgEnum("milestone_kind", [
  "acquisition", "permit", "salesStart", "sold75", "constructionStart", "completion", "handover",
]);

export const projectMilestones = pgTable(
  "project_milestones",
  {
    organizationId: uuid("organization_id").notNull(),
    projectId: uuid("project_id").notNull(),
    kind: milestoneKind("kind").notNull(),
    plannedDate: date("planned_date", { mode: "string" }),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.projectId, t.kind] }),
    foreignKey({
      name: "project_milestones_project_org_fk",
      columns: [t.organizationId, t.projectId],
      foreignColumns: [projects.organizationId, projects.id],
    }).onDelete("cascade"),
  ],
);

/** Eingefrorene Stände, z. B. „Bank-Version 1“ – Grundlage für Exporte */
export const projectVersions = pgTable(
  "project_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    label: text("label").notNull(),
    input: jsonb("input").$type<ProjectInputRaw>().notNull(),
    /** Ergebnis wird mitgespeichert, damit ein Export reproduzierbar bleibt */
    result: jsonb("result").notNull(),
    engineVersion: text("engine_version").notNull(),
    createdBy: text("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("versions_project_number").on(t.projectId, t.number)],
);

/** Projektzugriff inkl. Einladungen (Kommentator = nur lesen + kommentieren) */
export const projectMembers = pgTable(
  "project_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedEmail: text("invited_email"),
    role: projectRole("role").notNull().default("commenter"),
    inviteToken: text("invite_token").unique(),
    inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_members_project").on(t.projectId), index("project_members_user").on(t.userId)],
);

/** Kommentare, verankert an einem Feld (z. B. "acquisition.purchasePrice") */
export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    anchor: text("anchor"),
    body: text("body").notNull(),
    resolved: boolean("resolved").notNull().default(false),
    authorId: text("author_id").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_project").on(t.projectId)],
);

/** Änderungsprotokoll: wer hat welche Annahme wann geändert */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id),
    path: text("path").notNull(),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_project_time").on(t.projectId, t.createdAt)],
);
