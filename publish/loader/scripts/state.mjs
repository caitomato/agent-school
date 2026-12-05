
import { join } from "node:path";
import { atomic, dataDir, isIdentifier, json, readJson, sha256, withLock } from "./runtime.mjs";

export const skills = ["programming", "python", "typescript", "git-terminal", "llm-api", "prompt-context", "tool-calling", "agent-loop", "harness", "architecture", "debugging", "deploy-safety"];
export const levels = ["unassessed", "beginner", "understands", "practices", "independent"];
export const steps = ["goal", "intuition", "concept", "evidence", "check", "practice", "verify", "recap"];
const strings = ["learning_goal", "selected_route", "current_course", "current_lesson", "current_step", "next_action"];
const lists = ["completed_lessons", "in_progress_lessons", "assessment_history", "mistakes", "lab_results", "study_notes"];
const lessonLists = lists.slice(0, 2);

export function newStudent(studentId = "default", version = "1.0.0", time = new Date().toISOString()) {
  return {
    schema_version: 1, student_id: studentId, school_version: version, revision: 0,
    ...Object.fromEntries(strings.map((key) => [key, ""])),
    ...Object.fromEntries(lists.map((key) => [key, []])),
    skill_profile: Object.fromEntries(skills.map((key) => [key, { level: "unassessed", evidence: [] }])),
    preferences: { format: "practice" }, created_at: time, updated_at: time,
  };
}
export function validateState(state) {
  if (state?.schema_version !== 1 || !isIdentifier(state.student_id) || !/^\d+\.\d+\.\d+$/.test(state.school_version) ||
      !Number.isSafeInteger(state.revision) || state.revision < 0 ||
      strings.some((key) => typeof state[key] !== "string" || state[key].length > 5000) ||
      ["selected_route", "current_course", "current_lesson"].some((key) => state[key] && !isIdentifier(state[key])) ||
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
function migrate(old) {
  if (old?.schema_version !== 0) return validateState(old);
  if (!isIdentifier(old.student_id)) throw new Error("Invalid legacy student id");
  const baseline = newStudent(old.student_id, old.school_version ?? "1.0.0");
  const skill_profile = Object.fromEntries(skills.map((key) => [key, old.skill_profile?.[key] ?? baseline.skill_profile[key]]));
  return validateState({
    ...baseline, ...old, schema_version: 1, revision: 0, skill_profile,
    completed_lessons: old.completed_lessons ?? old.completed ?? [],
  });
}
export function applyRelease(state, manifest) {
  const map = manifest.migrations;
  const resolve = (id) => Object.hasOwn(map, id) ? map[id] : id;
  const current_lesson = resolve(state.current_lesson);
  const course = manifest.courses.find((item) => item.lessons.some(({ id }) => id === current_lesson));
  return {
    ...state, school_version: manifest.version, current_lesson, current_course: course?.id ?? state.current_course,
    ...Object.fromEntries(lessonLists.map((key) => [key, [...new Set(state[key].map(resolve))]])),
  };
}

export function createStateStore({ home = dataDir(), student = "default" } = {}) {
  if (!isIdentifier(student)) throw new Error("Invalid student id");
  const directory = join(home, "students");
  const path = join(directory, student + ".json");
  async function read() {
    const state = await readJson(path).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (state && state.student_id !== student) throw new Error("Mismatched student id");
    return state;
  }
  const locked = (update) => withLock(path + ".lock", update);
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
  async function save(next, expectedRevision) {
    return locked(async () => {
      const current = await read();
      if (current) validateState(current);
      if ((current?.revision ?? null) !== expectedRevision) throw new Error("State changed, reload before saving");
      if (next.student_id !== student) throw new Error("Mismatched student id");
      const saved = validateState({ ...next, revision: (current?.revision ?? -1) + 1, updated_at: new Date().toISOString() });
      await atomic(path, json(saved));
      return saved;
    });
  }
  return { load, save };
}
