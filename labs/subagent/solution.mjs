
export async function delegate(workers, task) {
  const worker = workers.get(task.role);
  if (!worker) throw new Error("Unknown role");
  const result = await worker({ goal: task.goal, excerpt: task.excerpt });
  if (typeof result?.summary !== "string" || !Array.isArray(result.evidence)) throw new Error("Invalid report");
  return { role: task.role, summary: result.summary, evidence: result.evidence };
}
