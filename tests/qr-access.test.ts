import assert from "node:assert/strict";
import test from "node:test";
import {
  driverCheckMessage,
  loginPathFor,
  postLoginPath,
  safeReturnTo,
} from "../src/lib/return-to";

test("returnTo accepts same-origin QR check paths", () => {
  assert.equal(safeReturnTo("/check/KPH-01"), "/check/KPH-01");
  assert.equal(safeReturnTo("%2Fcheck%2FKPH-01"), "/check/KPH-01");
  assert.equal(loginPathFor("/check/KPH-01"), "/login?returnTo=%2Fcheck%2FKPH-01");
});

test("returnTo rejects off-site and unsafe redirects", () => {
  assert.equal(safeReturnTo("https://evil.example/check/KPH-01"), null);
  assert.equal(safeReturnTo("//evil.example/check/KPH-01"), null);
  assert.equal(safeReturnTo("/\\evil.example"), null);
  assert.equal(safeReturnTo("/login"), null);
  assert.equal(safeReturnTo("check/KPH-01"), null);
});

test("driver login from a QR URL lands on that machine check", () => {
  assert.equal(postLoginPath("driver", "/check/KPH-01"), "/operator/check/KPH-01");
  assert.equal(postLoginPath("office", "/check/KPH-01"), "/check/KPH-01");
  assert.equal(postLoginPath("driver", "https://evil.example"), "/operator");
});

test("driver access message is shown for unassigned machines", () => {
  assert.equal(driverCheckMessage(true), null);
  assert.match(driverCheckMessage(false) || "", /not assigned to your profile/);
});
