# 学习存档

默认目录为 `~/.c2ai-agent-school`，环境变量 `C2AI_SCHOOL_HOME` 可指定临时目录。`students/default.json` 使用 [Schema](state-schema.json)。`cache/` 保存版本和内容，`labs/` 可存学生实验。可选的 `config.json` 支持 `{"sync":"offline","default_student":"default"}`。默认在线检查课程，`--offline` 可以在单次命令中选择离线。

`state show` 查看，`state export <文件>` 导出。新状态通过 `state save - --expect new` 从标准输入保存，之后使用当前 `revision`。`state import <文件> --expect <revision 或 new>` 可导入。遇到并发冲突先读取再合并证据。旧 schema 0 会备份后迁移。

每次有效推进后记录章节、步骤和下一步。完成后将 ID 从 `in_progress_lessons` 移到 `completed_lessons`。`skill_profile` 保存档位和证据。
