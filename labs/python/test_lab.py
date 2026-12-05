import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
import lab


class Labs(unittest.TestCase):
    def test_llm(self):
        def mock(request):
            self.assertEqual(json.loads(request.data)["input"], "hello")
            return {"output": [{"content": [{"type": "output_text", "text": "ok"}]}]}
        self.assertEqual(lab.llm_request("hello", "mock", mock), "ok")
        with self.assertRaises(ValueError):
            lab.llm_request("hello", "mock", lambda _: {})

    def test_tool(self):
        self.assertEqual(lab.tool_call({"double": lambda x: x * 2}, "double", '{"x":4}'), 8)
        with self.assertRaises(ValueError):
            lab.tool_call({}, "unknown", "{}")

    def test_loop(self):
        def model(history):
            if history[-1]["role"] == "tool":
                return {"kind": "done", "text": history[-1]["result"]}
            return {"kind": "tool", "name": "echo"}
        self.assertEqual(lab.agent_loop(model, lambda _: "ok", "start")[0], "ok")
        with self.assertRaises(RuntimeError):
            lab.agent_loop(lambda _: {"kind": "tool"}, lambda _: "ok", "start", 1)

    def test_context(self):
        rows = [("system", "limits"), ("user", "long history"), ("user", "now")]
        self.assertEqual(lab.compact(rows, 12, lambda _: "old")[1], ("assistant", "old"))
        with self.assertRaises(ValueError):
            lab.compact(rows, 2, lambda _: "old")

    def test_memory(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "history.jsonl"
            self.assertEqual(lab.recall(path), [])
            lab.remember(path, {"text": "你好"})
            with path.open("a", encoding="utf-8") as stream:
                stream.write('{"text"')
            self.assertEqual(lab.recall(path), [{"text": "你好"}])

    def test_skill(self):
        reads = []
        entries = {"echo": ("echo text", lambda: reads.append("read") or "body")}
        self.assertEqual(lab.skill_menu(entries)[0]["id"], "echo")
        self.assertEqual(reads, [])
        self.assertEqual(lab.load_skill(entries, "echo"), "body")
        self.assertEqual(reads, ["read"])

    def test_mcp(self):
        rows = [{"id": 1, "method": "initialize"}, {"method": "notifications/initialized"},
                {"id": 4, "method": "tools/call", "params": {"name": "echo", "arguments": []}},
                {"id": 2, "method": "tools/list"},
                {"id": 3, "method": "tools/call", "params": {"name": "echo", "arguments": {"text": "local"}}}]
        result = subprocess.run([sys.executable, str(Path(__file__).with_name("mcp_server.py"))],
                                input="".join(json.dumps(row) + "\n" for row in rows),
                                capture_output=True, text=True, check=True)
        replies = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([row["id"] for row in replies], [1, 4, 2, 3])
        self.assertEqual(replies[1]["error"]["code"], -32602)
        self.assertEqual(replies[3]["result"]["content"][0]["text"], "local")

    def test_delegation(self):
        self.assertEqual(lab.delegate({"writer": lambda v: {"summary": v["goal"]}}, "writer", "mock", "text"), "mock")
        with self.assertRaises(ValueError):
            lab.delegate({}, "writer", "mock", "text")

    def test_evals(self):
        self.assertEqual(lab.evaluate([("a", "a", "A"), ("b", "", "B")], str.upper), [("a", True), ("b", False)])

    def test_coding_agent(self):
        with tempfile.TemporaryDirectory() as directory:
            def model(filename):
                def turn(history):
                    if history[-1]["role"] == "tool":
                        return {"kind": "done", "text": history[-1].get("result", history[-1].get("error"))}
                    return {"kind": "tool", "name": "write", "filename": filename, "text": "hi"}
                return turn
            self.assertEqual(lab.mini_coding_agent(directory, model("demo.txt"), "write")[0], "Denied")
            self.assertFalse((Path(directory) / "demo.txt").exists())
            self.assertEqual(lab.mini_coding_agent(directory, model("../x.txt"), "write", lambda _: True)[0], "Invalid filename")
            self.assertEqual(lab.mini_coding_agent(directory, model("demo.txt"), "write", lambda _: True)[0], "saved")
            self.assertEqual((Path(directory) / "demo.txt").read_text(), "hi")
