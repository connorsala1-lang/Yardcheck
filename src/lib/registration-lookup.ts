import {
  getMachine,
  recordAssetReading,
  saveVehicleCompliance,
  updateMachine,
} from "./db";
import {
  foundSummary,
  lookupDvla,
  lookupMotHistory,
  normaliseRegistration,
} from "./vehicle-compliance";

export async function applyRegistrationLookup(machineId: string, registrationInput: string) {
  const registration = normaliseRegistration(registrationInput);
  if (!registration) throw new Error("Enter the registration");
  updateMachine(machineId, { registration });
  const machine = getMachine(machineId);
  const dvla = await lookupDvla(registration);
  const mot = await lookupMotHistory(registration);
  if (!dvla && !mot) {
    saveVehicleCompliance(machineId, {
      registration,
      make: null,
      colour: null,
      fuel: null,
      tax_status: null,
      tax_due: null,
      mot_status: null,
      mot_due: machine?.mot_due_date ?? null,
      mot_history: null,
      checked_at: new Date().toISOString(),
      source: "manual",
    });
    return {
      found: false,
      registration,
      message: "Registration saved. DVLA is not connected, so enter the MOT and tax dates.",
    };
  }
  const motDue = mot?.mot_due || dvla?.mot_due || null;
  saveVehicleCompliance(machineId, {
    registration,
    make: dvla?.make ?? null,
    colour: dvla?.colour ?? null,
    fuel: dvla?.fuel ?? null,
    tax_status: dvla?.tax_status ?? null,
    tax_due: dvla?.tax_due ?? null,
    mot_status: dvla?.mot_status ?? null,
    mot_due: motDue,
    mot_history: mot ? JSON.stringify(mot.history) : null,
    checked_at: new Date().toISOString(),
    source: dvla ? "dvla" : "dvsa",
  });
  updateMachine(machineId, {
    registration,
    mot_due_date: motDue ?? undefined,
    tax_due_date: dvla?.tax_due ?? undefined,
    make_model: machine?.make_model ? undefined : dvla?.make || undefined,
  });
  for (const row of mot?.history ?? []) {
    if (row.miles && Number.isFinite(row.miles)) {
      recordAssetReading({
        asset_id: machineId,
        reading: row.miles,
        unit: "miles",
        source: "mot_history",
        recorded_at: row.date ? `${row.date}T12:00:00.000Z` : undefined,
      });
    }
  }
  return {
    found: true,
    registration,
    message: foundSummary({
      make: dvla?.make,
      colour: dvla?.colour,
      mot_due: motDue,
      tax_due: dvla?.tax_due,
    }),
  };
}
