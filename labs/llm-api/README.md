# 调用 LLM API

## 目标

把 OpenAI Responses API 的请求、输出和失败分支映射到应用。

## 前置知识

JSON 与 HTTP。

## 初始代码和分阶段任务

复制本目录到独立实验工作区。编辑 [starter.mjs](starter.mjs) 后，按顺序完成。注入 fetch 再发送一次请求；解析 output_text；保留 HTTP 失败。

## 提示

先检查路径和请求体，再决定如何处理非文本输出。

## 测试与验收

运行 `node --test test.mjs` 检查参考实现。设置 `C2AI_LAB_IMPL=starter` 后运行同一命令检查你的实现。所有 [验收用例](test.mjs) 通过后，向导师展示实际运行结果。

## 参考实现

学生需要提示或主动要求时查阅 [solution.mjs](solution.mjs)。

## 复盘

为什么 200 不一定表示得到了可用文本？
