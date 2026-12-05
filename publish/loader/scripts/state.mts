import type { Manifest } from "../../../packages/core/contracts.mts";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export interface StudentState {
  schema_version: 1;
  student_id: string;
  school_version: string;
  revision: number;
  learning_goal: string;
  selected_route: string;
  current_course: string;
  current_lesson: string;
  current_step: "" | typeof steps[number];
  next_action: string;
  completed_lessons: string[];
  in_progress_lessons: string[];
  assessment_history: unknown[];
  mistakes: unknown[];
  lab_results: unknown[];
  study_notes: unknown[];
  skill_profile: Record<typeof skills[number], { level: typeof levels[number]; evidence: string[] }>;
  preferences: { format: "visual" | "practice" | "source" };
  created_at: string;
  updated_at: string;
}
type StoredState = StudentState | (Omit<Partial<StudentState>, "schema_version"> & {
  schema_version: 0;
  student_id: string;
  completed?: string[];
});

import { rename } from "node:fs/promises";
import { join } from "node:path";
import { atomic, dataDir, isIdentifier, json, readJson, sha256, withLock, errno } from "./runtime.mts";

export const skills = ["programming", "python", "typescript", "git-terminal", "llm-api", "prompt-context", "tool-calling", "agent-loop", "harness", "architecture", "debugging", "deploy-safety"] as const;
export const levels = ["unassessed", "beginner", "understands", "practices", "independent"] as const;
export const steps = ["goal", "intuition", "concept", "evidence", "check", "practice", "verify", "recap"] as const;
const strings = ["learning_goal", "selected_route", "current_course", "current_lesson", "current_step", "next_action"] as const;
const lists = ["completed_lessons", "in_progress_lessons", "assessment_history", "mistakes", "lab_results", "study_notes"] as const;
const lessonLists = ["completed_lessons", "in_progress_lessons"] as const;

export function newStudent(studentId = "default", version = "1.0.0", time = new Date().toISOString()): StudentState {
  return {
    schema_version: 1, student_id: studentId, school_version: version, revision: 0,
    learning_goal: "", selected_route: "", current_course: "", current_lesson: "", current_step: "", next_action: "",
    completed_lessons: [], in_progress_lessons: [], assessment_history: [], mistakes: [], lab_results: [], study_notes: [],
    skill_profile: Object.fromEntries(skills.map((key) => [key, { level: "unassessed", evidence: [] }])) as unknown as StudentState["skill_profile"],
    preferences: { format: "practice" }, created_at: time, updated_at: time,
  };
}
export function validateState(value: unknown): StudentState {
  const state = value as StudentState;
  if (state?.schema_version !== 1 || !isIdentifier(state.student_id) || !/^\d+\.\d+\.\d+$/.test(state.school_version) ||
      !Number.isSafeInteger(state.revision) || state.revision < 0 ||
      strings.some((key) => typeof state[key] !== "string" || state[key].length > 5000) ||
      (["selected_route", "current_course", "current_lesson"] as const).some((key) => state[key] && !isIdentifier(state[key])) ||
      (state.current_step && !steps.includes(state.current_step)) ||
      lists.some((key) => !Array.isArray(state[key])) ||
      lessonLists.some((key) => state[key].some((value) => !isIdentifier(value))) ||
      !state.skill_profile || Object.keys(state.skill_profile).length !== skills.length ||
      skills.some((key) => !levels.includes(state.skill_profile[key]?.level) ||
        !Array.isArray(state.skill_profile[key]?.evidence) || state.skill_profile[key].evidence.some((entry) => typeof entry !== "string")) ||
      !["visual", "practice", "source"].includes(state.preferences?.format) ||
      ![state.created_at, state.updated_at].every((value) => Number.isFinite(Date.parse(value)))) throw new Error("Invalid student state");
  return state;
}
function migrate(old: StoredState): StudentState {
  if (old?.schema_version !== 0) return validateState(old);
  if (!isIdentifier(old.student_id)) throw new Error("Invalid legacy student id");
  const baseline = newStudent(old.student_id, old.school_version ?? "1.0.0");
  const skill_profile = Object.fromEntries(skills.map((key) => [key, old.skill_profile?.[key] ?? baseline.skill_profile[key]]));
  return validateState({
    ...baseline, ...old, schema_version: 1, revision: 0, skill_profile,
    completed_lessons: old.completed_lessons ?? old.completed ?? [],
  });
}
export function applyRelease(state: StudentState, manifest: Manifest): StudentState {
  const map = manifest.migrations;
  const resolve = (id: string) => Object.hasOwn(map, id) ? map[id] : id;
  const current_lesson = resolve(state.current_lesson);
  const course = manifest.courses.find((item) => item.lessons.some(({ id }) => id === current_lesson));
  return {
    ...state, school_version: manifest.version, current_lesson, current_course: course?.id ?? state.current_course,
    completed_lessons: [...new Set(state.completed_lessons.map(resolve))],
    in_progress_lessons: [...new Set(state.in_progress_lessons.map(resolve))],
  };
}

export function createStateStore({ home = dataDir(), student = "default" } = {}) {
  if (!isIdentifier(student)) throw new Error("Invalid student id");
  const directory = join(home, "students");
  const path = join(directory, student + ".json");
  async function read() {
    const state = await readJson<StoredState>(path).catch((error) => {
      if (!errno(error, "ENOENT")) throw error;
      return null;
    });
    if (state && state.student_id !== student) throw new Error("Mismatched student id");
    return state;
  }
  const locked = <T,>(update: () => Promise<T>) => withLock(path + ".lock", update);
  async function load() {
    const state = await read();
    if (!state || state.schema_version !== 0) return state && validateState(state);
    return locked(async () => {
      const latest = await read();
      if (!latest || latest.schema_version !== 0) return latest && validateState(latest);
      const migrated = migrate(latest);
      const backup = json(latest);
      await atomic(join(directory, "backups", student + "-v0-" + sha256(backup) + ".json"), backup);
      await atomic(path, json(migrated));
      return migrated;
    });
  }
  async function save(next: StudentState, expectedRevision: number | null) {
    return locked(async () => {
      const previous = await read();
      const current = previous ? validateState(previous) : null;
      if ((current?.revision ?? null) !== expectedRevision) throw new Error("State changed, reload before saving");
      if (next.student_id !== student) throw new Error("Mismatched student id");
      const saved = validateState({ ...next, revision: (current?.revision ?? -1) + 1, updated_at: new Date().toISOString() });
      await atomic(path, json(saved));
      return saved;
    });
  }
  async function reset() {
    return locked(async () => {
      if (!await read()) return null;
      const backup = join(directory, "backups", student + "-reset-" + randomUUID() + ".json");
      await mkdir(dirname(backup), { recursive: true });
      await rename(path, backup);
      return backup;
    });
  }
  return { load, save, reset };
}
