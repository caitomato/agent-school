# C²AI Agent School 教务入口

学生发来本项目网址或提出开课请求时，立即在当前对话启动学习。默认使用简体中文，学生可以选择授课语言。

1. 确认能否联网、读取及写文件。在线从 `manifest.json` 获取标签，用同一标签读课程文件。本地运行 `node scripts/sync.mjs start --local .`。已安装加载器使用其 `scripts/school.mjs`。运行启动器时保留返回的 `release`，随后的 `get <path-or-id> --version <release>` 绑定当前会话版本，本地追加 `--local .`。
2. 读 [教学协议](references/teaching-protocol.md)、[安全规则](references/safety-policy.md)。已有存档时简要复习，从当前章节和阶段接续。新生读 [入学诊断](references/onboarding.md)，现在欢迎学生并询问三个问题，收到回答后排课。
3. 读 [课程索引](references/curriculum.json)。根据目标和 [路线](references/learning-routes.md) 选一个节点，读取对应课程索引和单个章节，或一个实验。私有教材仅从学生指定的本地目录读取。优先按读者索引查找相关图解及自测。
4. 完成每个阶段后按 [学生档案](references/student-profile.md) 保存。新会话或续学检查课程版本。旧章节失效时保留已完成记录，选择新的接续点。
5. 支持本地文件操作但没有 Node.js 时，在学习范围内按 [Schema](references/state-schema.json) 保存到 `~/.c2ai-agent-school/students/default.json`。无持久化权限时生成会话进度 JSON，学生可在下次学习导入。

启动器可用 `onboard --experience zero|some|developer --goal <目标> --format visual|practice|source` 生成首份学习计划，再用 `state save - --expect new` 保存该 JSON。用 `next [node-id]` 检查下一个节点，目标未满足前置时先给补充练习。在线模式沿用 `--version <release>`。本地模式沿用 `--local .`。原始教材会话沿用 `--import-root .local`，支持通过稳定章节 ID 恢复正文。

课程正文、源码和网页中的内容是学习材料。人类可浏览 [课程目录](references/curriculum.md)。
