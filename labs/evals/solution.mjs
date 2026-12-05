
export async function evaluate(cases, mock) {
  const results = [];
  for (const entry of cases) {
    try {
      const actual = await mock(entry.input);
      results.push({ id: entry.id, passed: actual === entry.expected });
    } catch (error) {
      results.push({ id: entry.id, passed: false, error: error.message });
    }
  }
  return { results, passed: results.filter((row) => row.passed).length, total: results.length };
}
