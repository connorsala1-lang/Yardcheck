import { expect, test, type Page } from "@playwright/test";

const pin = process.env.YARDCHECK_E2E_PIN || "";
const officePassword = process.env.YARDCHECK_E2E_OFFICE || "";

async function driverLogin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("gavin@kph.co.uk");
  await page.getByLabel("4-digit PIN").fill(pin);
  await page.getByRole("button", { name: /Sign in as Driver/i }).click();
  await page.waitForURL(/\/operator/);
}

test("clean excavator check takes 7 app taps", async ({ page }) => {
  test.skip(!pin, "Set YARDCHECK_E2E_PIN for the local driver login");
  await driverLogin(page);

  let taps = 0;
  const tap = async (action: () => Promise<void>) => {
    taps += 1;
    await action();
  };

  await tap(() => page.getByRole("link", { name: /Start check: KPH-01/ }).click());
  await tap(() => page.getByRole("button", { name: /Take photo of KPH-01/ }).click());
  await page.locator('input[capture="environment"]').first().setInputFiles("public/icon-192.png");
  await tap(() => page.getByRole("button", { name: "It is OK" }).click());
  await tap(() => page.getByRole("button", { name: /All OK — Cab and controls/ }).click());
  await tap(() => page.getByRole("button", { name: /All OK — Walk round the outside/ }).click());
  await tap(() => page.getByRole("button", { name: /All OK — Working parts/ }).click());
  await tap(() => page.getByRole("button", { name: "Submit check" }).click());

  await expect(page.getByText("OK to use")).toBeVisible();
  await expect(page.getByText(/SUBMITTED & LOCKED/i)).toBeVisible();
  expect(taps).toBe(7);
});

test("blank sheet cannot submit", async ({ page }) => {
  test.skip(!pin, "Set YARDCHECK_E2E_PIN for the local driver login");
  await driverLogin(page);
  await page.goto("/operator/check/KPH-05");
  await expect(page.getByText(/0\/\d+ checked/)).toBeVisible();
  await page.getByRole("button", { name: "Submit check" }).click();
  await expect(page.getByText("Take a photo of the machine, or say why you cannot")).toBeVisible();
});

test("office pricing stays on the flat plan", async ({ page }) => {
  test.skip(!officePassword, "Set YARDCHECK_E2E_OFFICE for the local office login");
  await page.goto("/login");
  await page.getByRole("button", { name: "Owner / Office Login" }).click();
  await page.getByLabel("Email").fill("connor@kph.co.uk");
  await page.locator('input[type="password"]').fill(officePassword);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.goto("/pricing");
  const body = await page.locator("body").innerText();
  expect(body).toContain("79");
  expect(body).not.toContain("£29");
  expect(body).not.toContain("£49");
});
