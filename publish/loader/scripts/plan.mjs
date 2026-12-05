
import { newStudent } from "./state.mjs";

export function chooseNext(graph, state, target) {
  const nodes = new Map([...graph.courses.flatMap((course) =>
    course.lessons.map((lesson) => [lesson.id, { ...lesson, course: course.id }])),
    ...graph.labs.map((lab) => [lab.id, { ...lab, course: "" }])]);
  const route = graph.routes.find(({ id }) => id === state.selected_route);
  if (!route) throw new Error("Unknown route");
  if (target && !nodes.has(target)) throw new Error("Unknown learning node");
  const complete = new Set(state.completed_lessons);
  const entry = target ?? route.sequence.find((id) => !complete.has(id));
  if (!entry) return null;
  const missing = (id) => {
    const node = nodes.get(id);
    if (complete.has(id)) return null;
    return node.prerequisites.map(missing).find(Boolean) ?? node;
  };
  return missing(entry);
}

export function onboard(graph, { experience, goal, format = "practice", studentId, version }) {
  if (!["zero", "some", "developer"].includes(experience) || typeof goal !== "string" || !goal.trim() ||
      !["visual", "practice", "source"].includes(format)) throw new Error("Missing student diagnosis");
  const route = experience === "zero" ? "beginner"
    : /harness/i.test(goal) ? "harness"
    : /生产|多用户|production/i.test(goal) ? "production"
    : format === "source" || /源码|架构|source|architecture/i.test(goal) ? "architecture"
    : "coding-agent";
  const state = { ...newStudent(studentId, version), learning_goal: goal, selected_route: route, preferences: { format } };
  const next = chooseNext(graph, state);
  return {
    ...state, current_course: next.course, current_lesson: next.id,
    current_step: "goal", in_progress_lessons: [next.id], next_action: next.title,
  };
}
