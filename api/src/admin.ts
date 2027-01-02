import argon2 from "argon2";

export interface AdminSeed {
  username: string;
  password: string;
}

export async function ensureAdmin(
  db: import("better-sqlite3").Database,
  seed: AdminSeed | undefined,
): Promise<void> {
  if (!seed) return;
  const existing = db.prepare("SELECT id FROM admins WHERE username = ?").get(seed.username);
  if (existing) return;
  const passwordHash = await argon2.hash(seed.password, { type: argon2.argon2id });
  db.prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)").run(seed.username, passwordHash);
}
