
export function createSkills(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  if (byId.size !== entries.length) throw new Error("Duplicate skill");
  return {
    discover: () => entries.map(({ id, description }) => ({ id, description })),
    async open(id) {
      const entry = byId.get(id);
      if (!entry) throw new Error("Unknown skill");
      return entry.load();
    },
  };
}
