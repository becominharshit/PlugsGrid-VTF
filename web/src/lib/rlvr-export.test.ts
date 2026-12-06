import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRlvrJsonlFromReport,
  buildRlvrRecordsFromReport,
  gradeHumanGuess,
} from "./rlvr-export.ts";
import type { BenchmarkReport } from "../types/report";

const SAMPLE_REPORT: BenchmarkReport = {
  generated_at_utc: "2026-12-05T17:22:27Z",
  dataset_summary: {
    total_requested: 180,
    total_passed: 180,
    total_rejected: 0,
  },
  blind_audit: null,
  mutation_audit: null,
  models: {},
  pairwise_mcnemar: [],
  failure_gallery: [
    {
      task_id: "pg_curve_crossings_hard_2080",
      model_id: "gemini/gemini-3.5-flash-lite",
      image_relpath: "images/pg_curve_crossings_hard_2080.png",
      difficulty: "hard",
      task_type: "curve_crossings",
      question: "How many times do Sensor-D and Sensor-E cross?",
      expected_answer: 6,
      parsed_answer: 3,
      failure_category: "SPATIAL_CROSSING_ERROR",
      brief_evidence: "They cross 3 times.",
      diagnostic_note: "Incorrect crossing count (parsed=3, expected=6).",
    },
  ],
};

test("buildRlvrJsonlFromReport serializes valid NDJSON lines", () => {
  const records = buildRlvrRecordsFromReport(SAMPLE_REPORT);
  assert.equal(records.length, 1);
  assert.equal(records[0].schema_version, "pulsegrid-rlvr-v1");
  assert.equal(records[0].expected_answer, 6);

  const jsonl = buildRlvrJsonlFromReport(SAMPLE_REPORT);
  const lines = jsonl.trim().split("\n");
  assert.equal(lines.length, 1);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.task_id, "pg_curve_crossings_hard_2080");
  assert.equal(parsed.verifier_type, "exact_mathematical_world_state");
});

test("gradeHumanGuess distinguishes exact match, off-by-one, empty, and string peak", () => {
  const exact = gradeHumanGuess("6", 6, "int");
  assert.equal(exact.isCorrect, true);
  assert.equal(exact.category, "EXACT_MATCH");

  const offByOne = gradeHumanGuess("5", 6, "int");
  assert.equal(offByOne.isCorrect, false);
  assert.equal(offByOne.category, "OFF_BY_ONE");

  const miss = gradeHumanGuess("2", 6, "int");
  assert.equal(miss.isCorrect, false);
  assert.equal(miss.category, "INCORRECT");

  const empty = gradeHumanGuess("   ", 6, "int");
  assert.equal(empty.isCorrect, false);
  assert.equal(empty.category, "EMPTY");

  const strMatch = gradeHumanGuess(" sensor-c ", "Sensor-C", "str");
  assert.equal(strMatch.isCorrect, true);
  assert.equal(strMatch.category, "EXACT_MATCH");
  assert.equal(strMatch.normalizedGuess, "Sensor-C");

  const legendParenMatch = gradeHumanGuess(
    "Sensor-C (Nominal-Steady)",
    "Sensor-C",
    "str"
  );
  assert.equal(legendParenMatch.isCorrect, true);
  assert.equal(legendParenMatch.category, "EXACT_MATCH");
  assert.equal(legendParenMatch.normalizedGuess, "Sensor-C");

  const legendColonMatch = gradeHumanGuess(
    "Sensor-C: Nominal-Steady",
    "Sensor-C",
    "str"
  );
  assert.equal(legendColonMatch.isCorrect, true);
  assert.equal(legendColonMatch.category, "EXACT_MATCH");
  assert.equal(legendColonMatch.normalizedGuess, "Sensor-C");
});
