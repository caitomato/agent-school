
export async function request(fetcher, input, { endpoint = "https://api.openai.com/v1/responses", model = "gpt-4.1-mini", apiKey } = {}) {
  const headers = { "content-type": "application/json" };
  if (apiKey) headers.authorization = "Bearer " + apiKey;
  const response = await fetcher(endpoint, { method: "POST", headers, body: JSON.stringify({ model, input }) });
  if (!response.ok) throw new Error("Model HTTP " + response.status);
  const data = await response.json();
  const text = (data.output ?? []).flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text").map((part) => part.text).join("");
  if (!text) throw new Error("No text output");
  return text;
}
