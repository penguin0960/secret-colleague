import {
  bigint,
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { REGIONS } from "../contracts/types";

export const players = mysqlTable(
  "players",
  {
    id: serial("id").primaryKey(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 120 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastPlayedAt: timestamp("last_played_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("players_normalized_name_unique").on(table.normalizedName)],
);

export const photos = mysqlTable(
  "photos",
  {
    id: serial("id").primaryKey(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 120 }).notNull(),
    region: mysqlEnum("region", REGIONS),
    fileKey: varchar("file_key", { length: 512 }).notNull().unique(),
    contentType: varchar("content_type", { length: 80 }).notNull(),
    size: int("size", { unsigned: true }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("photos_region_idx").on(table.region)],
);

export const gameSessions = mysqlTable(
  "game_sessions",
  {
    id: serial("id").primaryKey(),
    token: varchar("token", { length: 36 }).notNull(),
    playerId: bigint("player_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", ["in_progress", "completed"]).default("in_progress").notNull(),
    region: mysqlEnum("region", REGIONS),
    photoOrder: json("photo_order").$type<number[]>().notNull(),
    currentIndex: int("current_index", { unsigned: true }).default(0).notNull(),
    snowflakes: int("snowflakes", { unsigned: true }).default(0).notNull(),
    pinecones: int("pinecones", { unsigned: true }).default(0).notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    uniqueIndex("game_sessions_token_unique").on(table.token),
    index("game_sessions_player_idx").on(table.playerId),
    index("game_sessions_player_region_idx").on(table.playerId, table.region),
    index("game_sessions_status_idx").on(table.status),
  ],
);

export const answers = mysqlTable(
  "answers",
  {
    id: serial("id").primaryKey(),
    sessionId: bigint("session_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    photoId: bigint("photo_id", { mode: "number", unsigned: true }).notNull(),
    expectedName: varchar("expected_name", { length: 120 }).notNull(),
    givenName: varchar("given_name", { length: 120 }).notNull(),
    isCorrect: boolean("is_correct").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("answers_session_photo_unique").on(table.sessionId, table.photoId),
    index("answers_session_idx").on(table.sessionId),
  ],
);

export type Player = typeof players.$inferSelect;
export type Photo = typeof photos.$inferSelect;
export type GameSession = typeof gameSessions.$inferSelect;
export type Answer = typeof answers.$inferSelect;
