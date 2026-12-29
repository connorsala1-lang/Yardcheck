import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  loginRateLimitStatus,
  recordLoginFailure,
  resetLoginRateLimitForTests,
} from "../src/lib/login-rate-limit";

const dataDir = mkdtempSync(path.join(tmpdir(), "yc-test-"));
process.env.YARDCHECK_DATA_DIR = dataDir;
Object.assign(process.env, { NODE_ENV: "test" });
process.env.SESSION_SECRET = "test-session-secret-not-for-production";
process.env.YARDCHECK_OFFICE_PASSWORD = "local-office-pass";
process.env.YARDCHECK_DRIVER_PINS = "DRV-01:9081,DRV-02:9082,DRV-03:9083,DRV-04:9084";

test("login rate limit blocks after 5 failures", () => {
  resetLoginRateLimitForTests();
  for (let i = 0; i < 5; i += 1) recordLoginFailure("rate@example.com", "10.0.0.8");
  const status = loginRateLimitStatus("rate@example.com", "10.0.0.8");
  assert.equal(status.limited, true);
});

test("fail closed when SESSION_SECRET is missing in production", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      "import { getSessionSecret } from './src/lib/session-secret.ts'; import { readSessionToken } from './src/lib/auth.ts'; if (getSessionSecret() !== null) process.exit(2); if (readSessionToken('abc.def') !== null) process.exit(3);",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "production",
        SESSION_SECRET: "",
        YARDCHECK_DATA_DIR: mkdtempSync(path.join(tmpdir(), "yc-prod-")),
      },
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("meter reading guard and idempotent submit", async () => {
  const { getMachine, listSheetItems, submitCheck, getCheckByIdempotencyKey } = await import(
    "../src/lib/db"
  );
  const machine = getMachine("KPH-V01");
  assert.ok(machine);
  const items = listSheetItems(machine).map((item) => ({
    master_item_id: item.id,
    item_order: item.item_order,
    check_item: item.check_item,
    result: item.critical_stop_work ? ("Green" as const) : ("NA" as const),
  }));
  const current = Number(machine.current_reading ?? machine.current_mileage ?? 0);
  assert.throws(
    () =>
      submitCheck({
        machine_id: "KPH-V01",
        driver_id: "DRV-01",
        operator_name: "Gavin Reid",
        engine_hours: current - 1,
        items,
      }),
    /cannot be lower/,
  );

  const key = "idem-test-key-1";
  const first = submitCheck({
    machine_id: "KPH-V01",
    driver_id: "DRV-01",
    operator_name: "Gavin Reid",
    engine_hours: current + 5,
    items,
    idempotency_key: key,
  });
  const second = submitCheck({
    machine_id: "KPH-V01",
    driver_id: "DRV-01",
    operator_name: "Gavin Reid",
    engine_hours: current + 50,
    items,
    idempotency_key: key,
  });
  assert.equal(first.id, second.id);
  assert.equal(getCheckByIdempotencyKey(key)?.id, first.id);
});
