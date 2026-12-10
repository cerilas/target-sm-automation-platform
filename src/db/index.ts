import path from "node:path";
import fs from "node:fs";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { count } from "drizzle-orm";
import * as schema from "./schema";
import {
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
