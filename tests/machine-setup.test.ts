import assert from "node:assert/strict";
import test from "node:test";
import { checklistCategoryFor, guessLabel, machineNeedsSetup } from "../src/lib/machine-setup";
import { connectedServices, parseJsonObject, visionProvider } from "../src/lib/vision";

test("maps vision categories onto existing checklist templates", () => {
  assert.equal(checklistCategoryFor("mini excavator").category, "360° Excavator");
  assert.equal(checklistCategoryFor("dumper").category, "Site Dumper");
  assert.equal(checklistCategoryFor("van").vehicle_class, "Van");
  assert.equal(checklistCategoryFor("lorry").category, "Lorry");
});

test("setup label and unset machines need setup", () => {
  assert.equal(guessLabel({ make: "JCB", model: "3CX", category: "backhoe loader", size: "" }), "JCB 3CX · backhoe loader");
  assert.equal(machineNeedsSetup({ setup_status: "unset" }), true);
  assert.equal(machineNeedsSetup({ setup_status: "confirmed", make_model: "JCB 3CX" }), false);
});

test("vision falls back when no keys are set", () => {
  const previousXai = process.env.XAI_API_KEY;
  const previousOpenAi = process.env.OPENAI_API_KEY;
  delete process.env.XAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  assert.equal(visionProvider(), null);
  assert.equal(connectedServices().find((service) => service.name === "xAI vision")?.connected, false);
  if (previousXai) process.env.XAI_API_KEY = previousXai;
  if (previousOpenAi) process.env.OPENAI_API_KEY = previousOpenAi;
});

test("parses a mocked vision JSON reply", () => {
  const parsed = parseJsonObject('Here is the guess: {"category":"telehandler","make":"JCB","model":"540-140","confidence":0.82}');
  assert.equal(parsed?.make, "JCB");
  assert.equal(parsed?.category, "telehandler");
});
