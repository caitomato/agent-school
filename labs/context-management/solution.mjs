
export function compact(messages, limit, summarize) {
  const size = (rows) => rows.reduce((total, row) => total + row.content.length, 0);
  if (size(messages) <= limit) return messages.slice();
  if (messages.length < 3 || messages[0].role !== "system") throw new Error("Cannot compact");
  const result = [messages[0], { role: "assistant", content: summarize(messages.slice(1, -1)) }, messages.at(-1)];
  if (size(result) > limit) throw new Error("Cannot compact");
  return result;
}
