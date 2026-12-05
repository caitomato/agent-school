# 安装与启动

免安装时把发布后的项目网址交给联网 Agent。发布前可让 Agent 直接打开本地 [教务入口](school.md)。

在已审阅的 checkout 使用 Node.js 22.18+，并先执行 `npm ci`。运行 `node scripts/install.mjs codex` 或 `node scripts/install.mjs claude` 查看目标。追加 `--project` 可选择项目级作用域，追加 `--apply` 安装薄加载器。已有 Skill 目录会停止安装。

Codex 用户级路径为 `~/.agents/skills/c2ai-agent-school/`，项目级为 `.agents/skills/c2ai-agent-school/`。用 `$c2ai-agent-school` 开课。Claude Code 用户级使用 `~/.claude/skills/`，项目级使用 `.claude/skills/`，用 `/c2ai-agent-school` 开课。

有原压缩包时按 [迁移报告](reports/migration-report.md) 导入，使用 `node scripts/sync.mjs start --local . --import-root .local`。网络不可用时可追加 `--offline` 读取已校验缓存。课程更新由加载器完成。GitHub Raw 不可达时，加载器通过同一仓库的 Contents API 获取版本与校验文件。升级加载器时先审阅新版本，再备份旧安装目录并重新安装。

## 独立 CLI

在仓库根目录运行 `npm ci`，再执行 `npm pack ./cli`。用 `npm install -g ./caitomato-agent-school-2.0.0.tgz` 安装本地包，或在临时目录用 `npm install <tarball>` 试用。

`c2ai-school install --codex` 和 `c2ai-school install --claude` 安装对应 Skill。加 `--project` 可安装到当前项目。用 `c2ai-school --help` 查看命令。课程通过 `update` 更新。替换 Skill、卸载或重置时 CLI 提示确认并保留备份。计划中的 npm 发布包名为 `@caitomato/agent-school`。
