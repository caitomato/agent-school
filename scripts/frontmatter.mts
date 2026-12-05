export function splitFrontmatter(body: string) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(body);
  if (!match) return { fields: new Map<string, string>(), markdown: body };
  const fields = new Map<string, string>();
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([a-z][a-z0-9-]*):[ \t]+(.+)$/.exec(line);
    if (!field || fields.has(field[1])) throw new Error("Malformed frontmatter");
    fields.set(field[1], field[2]);
  }
  return { fields, markdown: body.slice(match[0].length) };
}
