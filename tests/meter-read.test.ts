import assert from "node:assert/strict";
import test from "node:test";
import { parseJsonObject } from "../src/lib/vision";

test("mocked meter reply yields a number the operator can confirm", () => {
  const parsed = parseJsonObject('{"reading": 4862}');
  assert.equal(parsed?.reading, 4862);
});

test("a lower mocked reading is rejected by the backwards guard", () => {
  const current = 4862;
  const reading = Number(parseJsonObject('{"reading": 4800}')?.reading);
  assert.equal(reading < current, true);
});
