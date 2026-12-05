---
name: c2ai-agent-school
description: "C²AI Agent School 的在线入口。用于 Agent 学校、带我学 Agent、学习 Agent 开发、手写 Agent、Agent 架构、Coding Agent、Harness Engineering、Agent 源码学习、继续上次的课和三十天速成计划。"
---

# C²AI Agent School

确认联网、读取和本地存档能力后开始教务流程。安装包有 Node.js 22+ 启动器。在本 Skill 目录运行 `node scripts/school.mjs start`，使用返回的学校入口、已校验版本与学生状态。接续用 `node scripts/school.mjs get <path-or-id> --version <release>`，离线时追加 `--offline`。

学生给出了本地 checkout 时，命令追加 `--local <checkout>`。使用中文入学流程，学生可选择其他授课语言。

仅有网页读取能力时，从 [manifest.json](https://raw.githubusercontent.com/caitomato/agent-school/main/manifest.json) 获取标签，读取同一发布标签的 `school.md` 及它引用的文件。Raw 不可达时可读取 [GitHub Contents API](https://api.github.com/repos/caitomato/agent-school/contents/manifest.json?ref=main) 或 [Pages 清单](https://caitomato.github.io/agent-school/manifest.json)。API 使用标签作为 ref，Pages 内容与当前清单配套。能读取原始字节时核对 SHA-256。只具备网页读取能力时说明完整性未校验。网络和缓存均不可用时报告材料缺失。

读取入口后在当前对话欢迎或恢复课程，只读当前阶段需要的资料。没有本地文件权限时提供会话进度 JSON。
