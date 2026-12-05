import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("调用 LLM API", async () => {
  let requestBody;
  const fetcher = async (url, options) => {
    assert.equal(new URL(url).pathname, "/v1/responses");
    requestBody = JSON.parse(options.body);
    return Response.json({ output: [{ content: [{ type: "output_text", text: "ok" }] }] });
  };
  assert.equal(await impl.request(fetcher, "hello"), "ok");
  assert.equal(requestBody.input, "hello");
  await assert.rejects(impl.request(async () => new Response("", { status: 429 }), "x"), /429/);
  await assert.rejects(impl.request(async () => Response.json({ output: [] }), "x"), /No text/);
});
