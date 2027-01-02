import { loadConfig } from "./config.js";
import { buildApp } from "./app.js";
import { ensureAdmin } from "./admin.js";

const config = loadConfig();
const app = await buildApp({
  databasePath: config.DATABASE_PATH,
  production: config.NODE_ENV === "production",
  uploadDir: config.UPLOAD_DIR,
});

if (config.ADMIN_USERNAME && config.ADMIN_PASSWORD) {
  await ensureAdmin(app.db, { username: config.ADMIN_USERNAME, password: config.ADMIN_PASSWORD });
} else if (config.NODE_ENV === "production") {
  throw new Error("生产环境必须配置 ADMIN_USERNAME 与 ADMIN_PASSWORD");
}

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
