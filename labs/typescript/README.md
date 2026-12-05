# TypeScript Agent 实验

在项目中使用 Node.js 22.18+，执行 `node --test labs/typescript/test.mts` 和 `npm run typecheck`。复制本目录到隔离的实验工作区后，也可直接用 Node.js 运行测试。先实现一个主题，再比对 [参考实现](solution.mts) 和 [验收用例](test.mts)。

十个主题与 [Python 实验](../python/README.md) 一一对应。先运行 LLM 请求、注册表与 Agent Loop，再按需加入上下文、JSONL 会话、Skill、MCP、本地委派和评测。最后将显式审批和受限文件操作接入 Mini Coding Agent。所有测试使用 Mock Model。

运行 `node labs/typescript/mcp-server.mts` 可启动 [本地 MCP stdio 服务](mcp-server.mts)。开发课程时用 TypeScript 的严格类型检查对照模型输出、工具调用和历史消息的数据契约。

[在线源码与下载](https://caitomato.github.io/agent-school/labs/typescript/solution.mts.html) · [完整实验目录](https://github.com/caitomato/agent-school/tree/main/labs/typescript)
