import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import Ajv from "ajv";
import { normalizePmaRecord } from "../src/sources/openFdaPma.js";
import { computeReviewDays, matchesFilters } from "../src/utils.js";

const schemaPath = resolve(process.cwd(), ".actor/dataset_schema.json");
const datasetSchema = JSON.parse(readFileSync(schemaPath, "utf8"));
const ajv = new Ajv({ allErrors: true });
const validateRecord = ajv.compile(datasetSchema.fields);

test("normalizePmaRecord normalizes a PMA supplement and computes reviewDays", () => {
  const rec = normalizePmaRecord(
    {
      pma_number: "P020050",
      supplement_number: "S046",
      applicant: "Alcon Laboratories, Inc.",
      street_1: "6201 S. Fwy.",
      city: "Fort Worth",
      state: "TX",
      zip: "76134",
      generic_name: "Excimer laser system",
      trade_name: "WaveLight EX500 Laser System",
      product_code: "LZS",
      advisory_committee: "OP",
      advisory_committee_description: "Ophthalmic",
      supplement_type: "Normal 180 Day Track",
      supplement_reason: "Change Design/Components/Specifications/Material",
      expedited_review_flag: "N",
      date_received: "2026-05-20",
      decision_date: "2026-12-11",
      decision_code: "APPR",
      ao_statement: "software modification",
      openfda: {
        fei_number: ["3003691824"],
        registration_number: ["8030392"],
        device_class: "3"
      }
    },
    "2026-12-22T20:00:00.000Z"
  );

  assert.ok(rec);
  assert.equal(rec.recordType, "supplement");
  assert.equal(rec.reviewDays, 205);
  assert.equal(rec.expeditedReview, false);
  assert.equal(validateRecord(rec), true, JSON.stringify(validateRecord.errors));
});

test("normalizePmaRecord validates minimal original PMA with null optional fields", () => {
  const rec = normalizePmaRecord(
    {
      pma_number: "P260001",
      applicant: "Apex Cardio Systems Inc.",
      decision_date: "2026-12-15",
      decision_code: "APPR"
    },
    "2026-12-22T20:00:00.000Z"
  );

  assert.ok(rec);
  assert.equal(rec.recordType, "original");
  assert.equal(rec.supplementNumber, null);
  assert.equal(rec.tradeName, null);
  assert.equal(rec.reviewDays, null);
  assert.equal(validateRecord(rec), true, JSON.stringify(validateRecord.errors));
});

test("matchesFilters filters by recordType, advisoryCommittee, state, keyword, and sinceDate", () => {
  const rec = normalizePmaRecord(
    {
      pma_number: "P250010",
      applicant: "Medtronic Vascular",
      state: "MN",
      trade_name: "PulseGuard Stent",
      advisory_committee: "CV",
      advisory_committee_description: "Cardiovascular",
      date_received: "2026-01-10",
      decision_date: "2026-11-20",
      decision_code: "APPR"
    },
    "2026-12-22T20:00:00.000Z"
  );

  assert.ok(rec);
  assert.equal(computeReviewDays("2026-01-10", "2026-11-20"), 314);
  assert.equal(
    matchesFilters(rec, {
      recordTypes: ["original"],
      advisoryCommittees: ["CV"],
      states: ["MN"],
      keywords: ["stent"],
      sinceDate: "2026-11-01"
    }),
    true
  );
  assert.equal(matchesFilters(rec, { recordTypes: ["supplement"] }), false);
  assert.equal(matchesFilters(rec, { advisoryCommittees: ["OP"] }), false);
  assert.equal(matchesFilters(rec, { sinceDate: "2026-12-01" }), false);
});
