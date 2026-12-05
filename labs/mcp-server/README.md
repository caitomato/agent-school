# 开发并接入 MCP Server

## 目标

用本地 stdio 实现 MCP 初始化和只读 echo 工具。

## 前置知识

JSON-RPC 与 stdio。

## 初始代码和分阶段任务

复制本目录到独立实验工作区。编辑 [starter.mjs](starter.mjs) 后，按顺序完成。实现 initialize 和通知；实现 tools/list 与 tools/call；从本地客户端发送消息。

## 提示

每行是一条 JSON-RPC 消息。把调试日志发到 stderr。

## 测试与验收

运行 `node --test test.mjs` 检查参考实现。设置 `C2AI_LAB_IMPL=starter` 后运行同一命令检查你的实现。所有 [验收用例](test.mjs) 通过后，向导师展示实际运行结果。

## 参考实现

学生需要提示或主动要求时查阅 [solution.mjs](solution.mjs)。

## 复盘

初始化协商为什么发生在 tools/list 之前？

## 本地接入

使用 `node server.mjs` 作为 MCP 客户端的 stdio 命令。可先运行 `node client.mjs` 发出初始化请求，列出工具并调用 echo。
