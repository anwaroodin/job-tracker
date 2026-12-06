import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

export const masterCv = sqliteTable(
  "master_cv",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category"),
    json: text("json").notNull(),
    design: text("design"),
    atsJson: text("ats_json"),
    jevScoreJson: text("jev_score_json"),
    isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    byUser: index("master_cv_user_idx").on(t.userId, t.createdAt),
  }),
);

export type MasterCv = typeof masterCv.$inferSelect;
