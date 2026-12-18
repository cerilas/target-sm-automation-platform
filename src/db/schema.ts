import {
  pgTable,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  PostAnswer,
  PostStatus,
  PostTypeQuestion,
  PlatformVariants,
  PostMediaOptions,
  PublishResultMap,
  SocialPlatform,
  UploadedPhoto,
} from "@/lib/types";

export const postTypes = pgTable("post_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull().default("file-text"),
  questions: jsonb("questions").$type<PostTypeQuestion[]>().notNull(),
  promptHint: text("prompt_hint").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const posts = pgTable("posts", {
  id: text("id").primaryKey(),
  postTypeId: text("post_type_id").notNull(),
  title: text("title").notNull(),
  answers: jsonb("answers").$type<PostAnswer[]>().notNull(),
  photos: jsonb("photos").$type<UploadedPhoto[]>().notNull(),
  mediaOptions: jsonb("media_options").$type<PostMediaOptions | null>(),
  locationName: text("location_name").notNull().default(""),
  locationLat: text("location_lat"),
  locationLng: text("location_lng"),
  targetPlatforms: jsonb("target_platforms").$type<SocialPlatform[]>().notNull(),
  variants: jsonb("variants").$type<PlatformVariants>().notNull(),
  status: text("status").$type<PostStatus>().notNull().default("draft"),
  authorNote: text("author_note"),
  reviewerNote: text("reviewer_note"),
  publishResults: jsonb("publish_results").$type<PublishResultMap>().notNull(),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const socialAccounts = pgTable("social_accounts", {
  id: text("id").$type<SocialPlatform>().primaryKey(),
  platform: text("platform").$type<SocialPlatform>().notNull(),
  displayName: text("display_name").notNull(),
  handle: text("handle").notNull(),
  connected: boolean("connected").notNull().default(false),
  mode: text("mode")
    .$type<"webhook" | "simulation">()
    .notNull()
    .default("simulation"),
  webhookUrl: text("webhook_url").notNull().default(""),
  accessToken: text("access_token").notNull().default(""),
  lastTestedAt: timestamp("last_tested_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const uploadedMedia = pgTable("uploaded_media", {
  filename: text("filename").primaryKey(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  base64Data: text("base64_data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("admin"),
  passwordHash: text("password_hash").notNull(),
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
