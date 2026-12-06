import net from "node:net";
import { execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

function checkPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => {
      resolve(false);
    });
    socket.connect(port, "127.0.0.1");
  });
}

async function main() {
  const isRunning = await checkPort(5432);
  if (isRunning) {
    console.log("PostgreSQL is already running on port 5432.");
    return;
  }

  const rootDir = path.resolve(__dirname, "..");
  const pgdata = path.join(rootDir, ".pgdata");
  const pgCtl = path.join(
    rootDir,
    "node_modules",
    "@embedded-postgres",
    "windows-x64",
    "native",
    "bin",
    "pg_ctl.exe"
  );

  if (!fs.existsSync(pgCtl) || !fs.existsSync(pgdata)) {
    console.warn("PostgreSQL binary or data directory not found, skipping auto-start.");
    return;
  }

  console.log("Starting local PostgreSQL server...");
  const logFile = path.join(pgdata, "postgres.log");
  execSync(`"${pgCtl}" -D "${pgdata}" -l "${logFile}" start`, { stdio: "inherit" });
}

main().catch((err) => {
  console.error("Failed to ensure DB:", err);
});
