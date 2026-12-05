
export async function run(model, dispatch, input, maxTurns = 4) {
  const history = [{ role: "user", content: input }];
  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await model(history.slice());
    if (response.kind === "done") return { text: response.text, history };
    if (response.kind !== "tool") throw new Error("Invalid model response");
    history.push({ role: "assistant", call: response.call });
    try {
      history.push({ role: "tool", result: await dispatch(response.call) });
    } catch (error) {
      history.push({ role: "tool", error: error.message });
    }
  }
  throw new Error("Turn limit reached");
}
