import assert from "node:assert/strict";
import test from "node:test";
import { londonToday } from "../src/lib/london";
import { currentReading } from "../src/lib/reading";

test("London today is a calendar date", () => {
  assert.match(londonToday(new Date("2026-12-29T00:30:00Z")), /^\d{4}-\d{2}-\d{2}$/);
});

test("current reading prefers current_reading then plant hours or road miles", () => {
  assert.equal(
    currentReading({
      vehicle_class: "Van",
      current_reading: 1200,
      current_hours: 0,
      current_mileage: 900,
    }),
    1200,
  );
  assert.equal(
    currentReading({
      vehicle_class: "Plant",
      current_reading: null,
      current_hours: 44,
      current_mileage: null,
    }),
    44,
  );
});
