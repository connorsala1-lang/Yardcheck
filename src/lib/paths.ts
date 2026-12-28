import fs from "fs";
import path from "path";

export function dataDir(): string {
  const dir = process.env.YARDCHECK_DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(dir, "uploads"), { recursive: true });
  return dir;
}

export function dbPath(): string {
  return path.join(dataDir(), "yardcheck.db");
}

export function uploadsDir(): string {
  return path.join(dataDir(), "uploads");
}
