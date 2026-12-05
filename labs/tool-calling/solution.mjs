
export async function dispatch(registry, call) {
  const tool = registry.get(call.name);
  if (!tool) throw new Error("Unknown tool");
  const args = JSON.parse(call.arguments);
  if (!tool.accepts(args)) throw new Error("Invalid arguments");
  return { id: call.id, result: await tool.execute(args) };
}
