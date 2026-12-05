import type { LearningGraph, LearningNode } from "../../../packages/core/contracts.mts";
import type { StudentState } from "./state.mts";
type PlannedNode = LearningNode & { course: string };
interface Diagnosis {
  experience?: string;
  goal?: string;
  format?: string;
  studentId?: string;
  version?: string;
}

import { newStudent } from "./state.mts";

export function chooseNext(graph: LearningGraph, state: StudentState, target?: string): PlannedNode | null {
  const nodes = new Map([...graph.courses.flatMap((course) =>
    course.lessons.map((lesson) => [lesson.id, { ...lesson, course: course.id }] as const)),
    ...graph.labs.map((lab) => [lab.id, { ...lab, course: "" }] as const)]);
  const route = graph.routes.find(({ id }) => id === state.selected_route);
  if (!route) throw new Error("Unknown route");
  if (target && !nodes.has(target)) throw new Error("Unknown learning node");
  const complete = new Set(state.completed_lessons);
  const entry = target ?? route.sequence.find((id) => !complete.has(id));
  if (!entry) return null;
  const visiting = new Set<string>();
  function missing(id: string): PlannedNode | null {
    if (complete.has(id)) return null;
    const node = nodes.get(id);
    if (!node || visiting.has(id)) throw new Error("Invalid prerequisite: " + id);
    visiting.add(id);
    for (const prerequisite of node.prerequisites) {
      const task = missing(prerequisite);
      if (task) return task;
    }
    visiting.delete(id);
    return node;
  }
  return missing(entry);
}

export function onboard(graph: LearningGraph, { experience, goal, format = "practice", studentId, version }: Diagnosis): StudentState {
  if (!experience || !["zero", "some", "developer"].includes(experience) || typeof goal !== "string" || !goal.trim() ||
      (format !== "visual" && format !== "practice" && format !== "source")) throw new Error("Missing student diagnosis");
  const route = experience === "zero" ? "beginner"
    : /harness/i.test(goal) ? "harness"
    : /生产|多用户|production/i.test(goal) ? "production"
    : format === "source" || /源码|架构|source|architecture/i.test(goal) ? "architecture"
    : "coding-agent";
  const state: StudentState = { ...newStudent(studentId, version), learning_goal: goal, selected_route: route, preferences: { format } };
  const next = chooseNext(graph, state);
  if (!next) throw new Error("Route has no learning nodes");
  return {
    ...state, current_course: next.course, current_lesson: next.id,
    current_step: "goal", in_progress_lessons: [next.id], next_action: next.title,
  };
}
