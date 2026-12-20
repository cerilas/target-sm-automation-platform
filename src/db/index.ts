import path from "node:path";
import fs from "node:fs";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { count } from "drizzle-orm";
import * as schema from "./schema";
import {
  DEFAULT_MAIL_TEMPLATES,
  DEFAULT_ORG_PROFILE,
  DEFAULT_POST_TYPES,
  DEFAULT_SOCIAL_ACCOUNTS,
} from "./seed-data";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

type GlobalDbCache = {
  dbInstance?: AppDatabase;
  dbInitPromise?: Promise<AppDatabase>;
  dbDriver?: "postgres" | "pglite";
};

const globalForDb = globalThis as unknown as GlobalDbCache;

const BOOTSTRAP_DDL = `
CREATE TABLE IF NOT EXISTS post_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'file-text',
  questions JSONB NOT NULL,
  prompt_hint TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  post_type_id TEXT NOT NULL,
  title TEXT NOT NULL,
  answers JSONB NOT NULL,
  photos JSONB NOT NULL,
  media_options JSONB,
  location_name TEXT NOT NULL DEFAULT '',
  location_lat TEXT,
  location_lng TEXT,
  target_platforms JSONB NOT NULL,
  variants JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  author_note TEXT,
  reviewer_note TEXT,
  publish_results JSONB NOT NULL,
  scheduled_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  display_name TEXT NOT NULL,
  handle TEXT NOT NULL,
  connected BOOLEAN NOT NULL DEFAULT FALSE,
  mode TEXT NOT NULL DEFAULT 'simulation',
  webhook_url TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL DEFAULT '',
  last_tested_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS uploaded_media (
  filename TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  base64_data TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE posts ADD COLUMN IF NOT EXISTS media_options JSONB;

CREATE TABLE IF NOT EXISTS mail_contacts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  organization TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  subscribed BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mail_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'duyuru',
  subject TEXT NOT NULL,
  preheader TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'editorial',
  eyebrow TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT '',
  cta_url TEXT NOT NULL DEFAULT '',
  footer_note TEXT NOT NULL DEFAULT '',
  is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mail_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  preheader TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'editorial',
  eyebrow TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL,
  body TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT '',
  cta_url TEXT NOT NULL DEFAULT '',
  footer_note TEXT NOT NULL DEFAULT '',
  selection_mode TEXT NOT NULL DEFAULT 'tags',
  target_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_contact_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  extra_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft',
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  delivery_logs JSONB NOT NULL DEFAULT '[]'::jsonb,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mail_campaigns ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
`;

async function seedDefaults(db: AppDatabase) {
  const [{ value: postTypeCount }] = await db
    .select({ value: count() })
    .from(schema.postTypes);

  if (postTypeCount === 0) {
    await db
      .insert(schema.postTypes)
      .values(DEFAULT_POST_TYPES)
      .onConflictDoNothing();
  }

  const [{ value: accountCount }] = await db
    .select({ value: count() })
    .from(schema.socialAccounts);

  if (accountCount === 0) {
    await db
      .insert(schema.socialAccounts)
      .values(
        DEFAULT_SOCIAL_ACCOUNTS.map((acc) => ({
          ...acc,
          webhookUrl: "",
          accessToken: "",
        }))
      )
      .onConflictDoNothing();
  }

  await db
    .insert(schema.appSettings)
    .values([
      { key: "organization_profile", value: DEFAULT_ORG_PROFILE },
      { key: "gemini_model", value: "gemini-4-hydrogen" },
      {
        key: "global_webhook_url",
        value: process.env.SOCIAL_WEBHOOK_URL || "",
      },
      { key: "webhook_secret", value: "" },
    ])
    .onConflictDoNothing();

  // Seed default single administrator account (extensible users table for future roles)
  const [{ value: userCount }] = await db
    .select({ value: count() })
    .from(schema.users);

  if (userCount === 0) {
    await db
      .insert(schema.users)
      .values({
        id: "user_admin_1",
        username: "admin",
        displayName: "TARGET TTO Yönetici",
        role: "admin",
        passwordHash:
          "scrypt$9f4b2c71e8a34d50b6c17e29a4f83d12$4be8da7f4ec80c4b6f02e9e067e51937427c6429b01aba0bbb87cb7d0837658320ee54586c90100fce3dc6ba5e9c4bca650ee2b52652c9f6bc2eb1cf6ea98ffa",
        active: true,
      })
      .onConflictDoNothing();
  }

  const [{ value: templateCount }] = await db
    .select({ value: count() })
    .from(schema.mailTemplates);

  if (templateCount === 0) {
    await db
      .insert(schema.mailTemplates)
      .values(DEFAULT_MAIL_TEMPLATES)
      .onConflictDoNothing();
  }
}

async function initDatabase(): Promise<AppDatabase> {
  const envUrl = process.env.DATABASE_URL?.trim();

  if (
    envUrl &&
    (envUrl.startsWith("postgres://") || envUrl.startsWith("postgresql://"))
  ) {
    const pool = new Pool({
      connectionString: envUrl,
      max: 10,
    });
    await pool.query(BOOTSTRAP_DDL);
    const db = drizzlePg(pool, { schema });
    globalForDb.dbDriver = "postgres";
    await seedDefaults(db);
    return db;
  }

  const dataDir = path.join(process.cwd(), ".data", "postgres");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  await client.waitReady;
  await client.exec(BOOTSTRAP_DDL);
  const db = drizzlePglite(client, { schema });
  globalForDb.dbDriver = "pglite";
  await seedDefaults(db);
  return db;
}

export async function getDb(): Promise<AppDatabase> {
  if (globalForDb.dbInstance) {
    return globalForDb.dbInstance;
  }
  if (!globalForDb.dbInitPromise) {
    globalForDb.dbInitPromise = initDatabase().then((db) => {
      globalForDb.dbInstance = db;
      return db;
    });
  }
  return globalForDb.dbInitPromise;
}

export function getDatabaseMode(): {
  driver: "postgres" | "pglite";
  hasExternalUrl: boolean;
} {
  const envUrl = process.env.DATABASE_URL?.trim() || "";
  const hasExternalUrl =
    envUrl.startsWith("postgres://") || envUrl.startsWith("postgresql://");
  return {
    driver: globalForDb.dbDriver ?? (hasExternalUrl ? "postgres" : "pglite"),
    hasExternalUrl,
  };
}
