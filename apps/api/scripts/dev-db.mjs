import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

// Menjalankan PostgreSQL portable untuk pengembangan lokal (tanpa Docker).
// Data disimpan di apps/api/.pgdata dan tetap ada antar restart.

const dataDir = path.resolve(process.cwd(), ".pgdata");

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "cbt",
  password: "cbt",
  port: 5432,
  persistent: true,
  autoRehydrateSymlinks: true,
});

async function main() {
  const initialised = fs.existsSync(path.join(dataDir, "PG_VERSION"));

  if (!initialised) {
    console.log("[dev-db] Menginisialisasi data directory Postgres…");
    await pg.initialise();
  }

  await pg.start();
  console.log("[dev-db] Postgres berjalan di localhost:5432");

  try {
    await pg.createDatabase("cbt");
    console.log("[dev-db] Database 'cbt' dibuat");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) {
      console.warn("[dev-db] createDatabase:", message);
    }
  }

  console.log("[dev-db] Siap. Tekan Ctrl+C untuk berhenti.");

  const shutdown = async () => {
    console.log("\n[dev-db] Menghentikan Postgres…");
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Jaga proses tetap hidup.
  await new Promise(() => undefined);
}

main().catch((error) => {
  console.error("[dev-db] Gagal:", error);
  process.exit(1);
});
