import assert from "node:assert/strict";
import test from "node:test";
import { foundSummary, motIndicator, normaliseRegistration, taxIndicator, type VehicleCheck } from "../src/lib/vehicle-compliance";

const base: VehicleCheck = {
  registration: "SF23KPH",
  make: "FORD",
  colour: "WHITE",
  fuel: "DIESEL",
  tax_status: "Taxed",
  tax_due: "2027-06-01",
  mot_status: "Valid",
  mot_due: "2027-03-01",
  checked_at: "2026-12-29T00:00:00.000Z",
  source: "dvla",
};

test("operator ticks show taxed and MOT valid", () => {
  assert.equal(taxIndicator(base), "tick");
  assert.equal(motIndicator(base), "tick");
});

test("lapsed tax and expired MOT show a cross", () => {
  assert.equal(taxIndicator({ ...base, tax_status: "Untaxed", tax_due: "2026-01-01" }), "cross");
  assert.equal(motIndicator({ ...base, mot_status: "Not valid", mot_due: "2026-01-01" }), "cross");
});

test("registration lookup strips spaces and uppercases", () => {
  assert.equal(normaliseRegistration("sf23 kph"), "SF23KPH");
});

test("office confirmation names the vehicle and dates", () => {
  assert.equal(
    foundSummary({ make: "Ford", model: "Transit", colour: "WHITE", mot_due: "2027-05-12", tax_due: "2027-03-01" }),
    "Found: Ford Transit, white - MOT 12 May 2027, tax 1 Mar 2027",
  );
});

test("missing lookup stays unknown for the office to confirm", () => {
  assert.equal(taxIndicator(null), "unknown");
  assert.equal(motIndicator(null), "unknown");
});
