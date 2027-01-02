import type Database from "better-sqlite3";
import { defaultTheme, type Theme } from "./index.js";

export function getTheme(db: Database.Database): Theme {
  const row = db.prepare("SELECT preset, ink, paper, mountain, cinnabar, gold FROM theme_settings WHERE id = 1").get() as Omit<Theme, "preset"> & { preset: string } | undefined;
  return row ?? defaultTheme;
}

export function saveTheme(db: Database.Database, theme: Theme, adminId: number): void {
  const update = db.transaction(() => {
    db.prepare(`INSERT INTO theme_settings (id, preset, ink, paper, mountain, cinnabar, gold, updated_by, updated_at)
      VALUES (1, @preset, @ink, @paper, @mountain, @cinnabar, @gold, @adminId, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET preset = excluded.preset, ink = excluded.ink, paper = excluded.paper,
      mountain = excluded.mountain, cinnabar = excluded.cinnabar, gold = excluded.gold,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at`).run({ ...theme, adminId });
    db.prepare("INSERT INTO audit_logs (admin_id, action, target_type, target_id, detail_json) VALUES (?, 'theme.update', 'theme_settings', '1', ?)")
      .run(adminId, JSON.stringify(theme));
  });
  update();
}
