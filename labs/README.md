# 原创实验

双语言实践见 [Python](python/README.md) 和 [TypeScript](typescript/README.md)。两个版本都包含十个对应主题及测试。

- [1. 调用 LLM API](llm-api/README.md)
- [2. 实现工具调用与注册表](tool-calling/README.md)
- [3. 实现最小 Agent Loop](agent-loop/README.md)
- [4. 实现 JSONL 会话](session-jsonl/README.md)
- [5. 管理与压缩上下文](context-management/README.md)
- [6. 实现工具审批](permissions/README.md)
- [7. 渐进加载 Skill](skill-system/README.md)
- [8. 开发并接入 MCP Server](mcp-server/README.md)
- [9. 实现受限任务委派](subagent/README.md)
- [10. 用 Mock Model 评测](evals/README.md)
- [11. 毕业项目 · Mini Coding Agent](final-project/README.md)

把选中的实验目录复制到学生专用工作目录。`node --test test.mjs` 运行参考实现。PowerShell 用 `$env:C2AI_LAB_IMPL='starter'` 切换到起始代码，其他 shell 可用 `C2AI_LAB_IMPL=starter node --test test.mjs`。
