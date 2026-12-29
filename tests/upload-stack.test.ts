import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/aAAgBAQABPxA=",
  "base64",
);

function cookieHeader(response: Response): string {
  const cookies = response.headers.getSetCookie?.() ?? [];
  return cookies.map((cookie) => cookie.split(";")[0]).join("; ");
}

async function waitForHealth(base: string) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Server did not become healthy");
}

test("multipart JPEG upload works through next start and vision falls back without a key", async () => {
  const build = spawnSync("npm", ["run", "build"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: process.env,
  });
  assert.equal(build.status, 0, build.stderr || build.stdout);

  const dataDir = mkdtempSync(path.join(tmpdir(), "yc-upload-"));
  const port = 3133;
  const base = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn("npm", ["start"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      YARDCHECK_DATA_DIR: dataDir,
      SESSION_SECRET: "upload-stack-session-secret",
      YARDCHECK_OFFICE_PASSWORD: "upload-stack-office",
      YARDCHECK_DRIVER_PINS: "DRV-01:2468,DRV-02:2469,DRV-03:2470,DRV-04:2471",
      XAI_API_KEY: "",
      OPENAI_API_KEY: "",
    },
    stdio: "ignore",
  });

  try {
    await waitForHealth(base);

    const officeLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "office",
        email: "connor@kph.co.uk",
        password: "upload-stack-office",
      }),
    });
    assert.equal(officeLogin.status, 200);
    const officeCookie = cookieHeader(officeLogin);

    const driverLogin = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "driver",
        email: "gavin@kph.co.uk",
        pin: "2468",
      }),
    });
    assert.equal(driverLogin.status, 200);
    const driverCookie = cookieHeader(driverLogin);

    async function upload(cookie: string) {
      const form = new FormData();
      form.append("file", new File([JPEG], "machine.jpg", { type: "image/jpeg" }));
      const response = await fetch(`${base}/api/uploads`, {
        method: "POST",
        headers: { cookie },
        body: form,
      });
      const body = await response.json();
      assert.ok(response.status === 200 || response.status === 201, JSON.stringify(body));
      assert.equal(typeof body.url, "string");
      return body.url as string;
    }

    const officeUrl = await upload(officeCookie);
    const driverUrl = await upload(driverCookie);

    const anonymous = new FormData();
    anonymous.append("file", new File([JPEG], "machine.jpg", { type: "image/jpeg" }));
    const blocked = await fetch(`${base}/api/uploads`, { method: "POST", body: anonymous });
    assert.equal(blocked.status, 401);

    for (const [cookie, photoUrl] of [
      [officeCookie, officeUrl],
      [driverCookie, driverUrl],
    ] as const) {
      const identify = await fetch(`${base}/api/machines/KPH-01/identify`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ photo_url: photoUrl }),
      });
      const identifyBody = await identify.json();
      assert.equal(identify.status, 200);
      assert.equal(identifyBody.fallback, true);
      assert.equal(identifyBody.guess, null);

      const meter = await fetch(`${base}/api/machines/KPH-01/read-meter`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ photo_url: photoUrl }),
      });
      const meterBody = await meter.json();
      assert.equal(meter.status, 200);
      assert.equal(meterBody.fallback, true);
      assert.equal(meterBody.reading, null);
    }
  } finally {
    child.kill("SIGTERM");
  }
});
