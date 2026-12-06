/** Pure RLVR JSONL exporter and deterministic Human-vs-VLM Challenge grader. */

import type { BenchmarkReport } from "../types/report";

const LEGEND_SUFFIX_RE = /\s*(?:\([^)]*\)|:.*)\s*$/;

export interface RlvrJsonlRecord {
  schema_version: "pulsegrid-rlvr-v1";
  task_id: string;
  task_type: string;
  difficulty: string;
  image_relpath: string;
  question: string;
  expected_answer: number | string;
  verifier_type: "exact_mathematical_world_state";
  baseline_failure_model: string;
  baseline_parsed_answer: number | string | null;
  baseline_failure_category: string;
  diagnostic_note: string;
}

export interface HumanGradeResult {
  isCorrect: boolean;
  category: "EXACT_MATCH" | "OFF_BY_ONE" | "INCORRECT" | "EMPTY";
  normalizedGuess: string;
  message: string;
}

export function buildRlvrRecordsFromReport(
  report: BenchmarkReport
): RlvrJsonlRecord[] {
  return report.failure_gallery.map((item) => ({
    schema_version: "pulsegrid-rlvr-v1",
    task_id: item.task_id,
    task_type: item.task_type,
    difficulty: item.difficulty,
    image_relpath: item.image_relpath,
    question: item.question,
    expected_answer: item.expected_answer,
    verifier_type: "exact_mathematical_world_state",
    baseline_failure_model: item.model_id,
    baseline_parsed_answer: item.parsed_answer,
    baseline_failure_category: item.failure_category,
    diagnostic_note: item.diagnostic_note,
  }));
}

export function buildRlvrJsonlFromReport(report: BenchmarkReport): string {
  const records = buildRlvrRecordsFromReport(report);
  return records.map((row) => JSON.stringify(row)).join("\n") + "\n";
}

export function gradeHumanGuess(
  rawGuess: string,
  expectedAnswer: number | string,
  answerType: "int" | "str"
): HumanGradeResult {
  const trimmed = rawGuess.trim();
  if (!trimmed) {
    return {
      isCorrect: false,
      category: "EMPTY",
      normalizedGuess: "",
      message: "Enter your answer first, or click Reveal Math Truth.",
    };
  }

  if (answerType === "int") {
    const parsed = Number(trimmed);
    const expectedNum = Number(expectedAnswer);
    if (!Number.isInteger(parsed)) {
      return {
        isCorrect: false,
        category: "INCORRECT",
        normalizedGuess: trimmed,
        message: `Expected an exact integer (${expectedNum}), received "${trimmed}".`,
      };
    }
    if (parsed === expectedNum) {
      return {
        isCorrect: true,
        category: "EXACT_MATCH",
        normalizedGuess: String(parsed),
        message: `Exact match (${parsed}). Your visual count matches the mathematical world state.`,
      };
    }
    if (Math.abs(parsed - expectedNum) === 1) {
      return {
        isCorrect: false,
        category: "OFF_BY_ONE",
        normalizedGuess: String(parsed),
        message: `Off by 1 (guessed ${parsed}, exact truth is ${expectedNum}) — the most common VLM perception error.`,
      };
    }
    return {
      isCorrect: false,
      category: "INCORRECT",
      normalizedGuess: String(parsed),
      message: `Guessed ${parsed}; exact mathematical ground truth is ${expectedNum}.`,
    };
  }

  const cleanedGuess = trimmed.replace(LEGEND_SUFFIX_RE, "").trim();
  const normalizedGuess = cleanedGuess.toLowerCase();
  const normalizedExpected = String(expectedAnswer).trim().toLowerCase();
  if (normalizedGuess === normalizedExpected) {
    return {
      isCorrect: true,
      category: "EXACT_MATCH",
      normalizedGuess: String(expectedAnswer),
      message: `Exact match (${String(expectedAnswer)}). You resisted visual prior traps.`,
    };
  }
  return {
    isCorrect: false,
    category: "INCORRECT",
    normalizedGuess: trimmed,
    message: `Guessed "${trimmed}"; exact peak series is "${String(expectedAnswer)}".`,
  };
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType = "application/x-ndjson;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
