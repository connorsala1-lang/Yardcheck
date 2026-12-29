import fs from "fs";
import path from "path";
import { randomBytes, randomInt } from "crypto";
import { SEED_DRIVERS, SEED_OFFICE_USER } from "./seed-data";

export type AuthCredentials = {
  officePassword: string;
  driverPins: Record<string, string>;
};

const globalForCreds = globalThis as unknown as {
  yardcheckAuthCredentials?: AuthCredentials | null;
  yardcheckAuthCredentialsLogged?: boolean;
};

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function parseDriverPins(raw: string): Record<string, string> {
  const pins: Record<string, string> = {};
  for (const part of raw.split(",")) {
    const [id, pin] = part.split(":").map((item) => item.trim());
    if (id && pin && /^\d{4}$/.test(pin)) pins[id] = pin;
  }
  return pins;
}

function localCredsPath(): string {
  const dir = process.env.YARDCHECK_DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, ".dev-auth.json");
}

function generateLocalCredentials(): AuthCredentials {
  const driverPins: Record<string, string> = {};
  for (const driver of SEED_DRIVERS) {
    driverPins[driver.id] = String(randomInt(0, 10000)).padStart(4, "0");
  }
  return {
    officePassword: randomBytes(9).toString("base64url"),
    driverPins,
  };
}

export function getAuthCredentials(): AuthCredentials | null {
  if (globalForCreds.yardcheckAuthCredentials !== undefined) {
    return globalForCreds.yardcheckAuthCredentials;
  }

  const officePassword = process.env.YARDCHECK_OFFICE_PASSWORD?.trim() || "";
  const driverPins = parseDriverPins(process.env.YARDCHECK_DRIVER_PINS || "");
  const pinsComplete = SEED_DRIVERS.every((driver) => Boolean(driverPins[driver.id]));

  if (officePassword && pinsComplete) {
    globalForCreds.yardcheckAuthCredentials = { officePassword, driverPins };
    return globalForCreds.yardcheckAuthCredentials;
  }

  if (isProduction()) {
    if (!globalForCreds.yardcheckAuthCredentialsLogged) {
      console.error(
        "YardCheck login is disabled: set YARDCHECK_OFFICE_PASSWORD and YARDCHECK_DRIVER_PINS.",
      );
      globalForCreds.yardcheckAuthCredentialsLogged = true;
    }
    globalForCreds.yardcheckAuthCredentials = null;
    return null;
  }

  const file = localCredsPath();
  if (fs.existsSync(file)) {
    try {
      const stored = JSON.parse(fs.readFileSync(file, "utf8")) as AuthCredentials;
      if (stored?.officePassword && stored.driverPins) {
        globalForCreds.yardcheckAuthCredentials = stored;
        return stored;
      }
    } catch {
      // Fall through and generate a fresh local set.
    }
  }

  const generated = generateLocalCredentials();
  fs.writeFileSync(file, JSON.stringify(generated, null, 2), { mode: 0o600 });
  globalForCreds.yardcheckAuthCredentials = generated;
  console.info("[yardcheck] Generated local development login credentials:");
  console.info(`[yardcheck] Office ${SEED_OFFICE_USER.email} password: ${generated.officePassword}`);
  for (const driver of SEED_DRIVERS) {
    console.info(
      `[yardcheck] Driver ${driver.id} ${driver.login_email} PIN: ${generated.driverPins[driver.id]}`,
    );
  }
  return generated;
}

export function credentialsConfigured(): boolean {
  return getAuthCredentials() !== null;
}
