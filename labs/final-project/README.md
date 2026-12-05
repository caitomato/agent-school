# 毕业项目 · Mini Coding Agent

## 目标

交付能读写学生示例文件的最小 Coding Agent，并保留审批和事件证据。

## 前置知识

Agent Loop、审批与评测。

## 初始代码和分阶段任务

复制本目录到独立实验工作区。编辑 [starter.mjs](starter.mjs) 后，按顺序完成。接通 Mock Model；实现受限文件工具；加入审批、JSONL 和 E2E。

## 提示

先限制到独立目录内的单个文件名。写入前批准，读入前校验实际路径。

## 测试与验收

运行 `node --test test.mjs` 检查参考实现。设置 `C2AI_LAB_IMPL=starter` 后运行同一命令检查你的实现。所有 [验收用例](test.mjs) 通过后，向导师展示实际运行结果。

## 参考实现

学生需要提示或主动要求时查阅 [solution.mjs](solution.mjs)。

## 复盘

什么证据能证明一次拒绝没有产生文件副作用？

运行 `node demo.mjs` 观察默认拒绝。追加 `--approve-demo` 可批准写入示例文件。每次运行使用新的临时目录。
