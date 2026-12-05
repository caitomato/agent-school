
export async function authorize(tool, input, approve) {
  const args = structuredClone(input);
  if (tool?.risk === "read") return tool.run(args);
  if (tool?.risk === "write" && await approve({ name: tool.name, input: structuredClone(args) }) === true) return tool.run(args);
  throw new Error("Denied");
}
