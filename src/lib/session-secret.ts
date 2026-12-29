import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";

const globalForSecret = globalThis as unknown as {
  yardcheckSessionSecret?: string;
  yardcheckSessionSecretLogged?: boolean;
};

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function localSecretPath(): string {
  const dir = process.env.YARDCHECK_DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, ".dev-session-secret");
}

export function getSessionSecret(): string | null {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (isProduction()) {
    if (!globalForSecret.yardcheckSessionSecretLogged) {
      console.error(
        "YardCheck sessions are disabled: SESSION_SECRET is missing in production.",
      );
      globalForSecret.yardcheckSessionSecretLogged = true;
    }
    return null;
  }
  if (globalForSecret.yardcheckSessionSecret) {
    return globalForSecret.yardcheckSessionSecret;
  }
  const file = localSecretPath();
  if (fs.existsSync(file)) {
    const stored = fs.readFileSync(file, "utf8").trim();
    if (stored) {
      globalForSecret.yardcheckSessionSecret = stored;
      return stored;
    }
  }
  const generated = randomBytes(32).toString("hex");
  fs.writeFileSync(file, generated, { mode: 0o600 });
  globalForSecret.yardcheckSessionSecret = generated;
  console.info(
    `[yardcheck] Generated local SESSION_SECRET for development and stored it in ${file}`,
  );
  return generated;
}
