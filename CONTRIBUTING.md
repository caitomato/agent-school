# 维护与发布

## 修改课程

1. 为新课或章节选择不依赖顺序的 ID。更新课程的 course.json、index.md 和 sources.json。新方向也可加入 references/routes.json。课程目录会自动扫描。已有章节改变文件名时保留 ID。确需改 ID 时更新 release.json 的 migrations，从旧 ID 直接映射到仍然存在的 ID。跨版本迁移时继续保留先前公开过的旧 ID。
2. 实验放进 labs，添加 README、起始代码、测试和参考实现，再在 labs/catalog.json 注册。运行测试覆盖正常和失败路径。源码课程引用固定提交，出处及授权要求见 [来源规则](references/source-policy.md)。
3. 增加 release.json 的版本号，更新发布时间和 CHANGELOG。运行 npm ci、npm run manifest、npm run validate、npm test 和 npm run build。检查 dist、Git 暂存内容和 [版权说明](NOTICE.md)。
4. 回滚时把旧内容发布为一个更高版本，保留旧标签和必要的迁移关系，避免客户端误判成重放旧清单。

## 首次发布和后续更新

经仓库所有者授权后，在 GitHub 创建 caitomato/agent-school 的空仓库，把本目录的独立 Git 项目配置为 origin。先在本地通过校验并提交。用实际版本打标签，再把 main 与标签原子推送。例如 1.0.0 使用以下命令。

    git remote add origin https://github.com/caitomato/agent-school.git
    git tag v1.0.0
    git push --atomic origin main refs/tags/v1.0.0

维护者需要保护已发布标签及 main。更新发布按相同方式推送新版本标签和 main。manifest 的标签与每个文件的哈希共同固定发布内容。加载器在新会话读取 main 的 manifest，然后从标签获取必要文件。损坏或网络不可用时可继续使用已校验的旧内容。可执行加载器不在课程同步清单。

## GitHub Pages

在仓库 Settings → Pages → Build and deployment 中选择 GitHub Actions。main 的发布工作流在验证标签和文件后构建及部署。首次启用后可在 Actions 手动运行部署。预设地址为 https://caitomato.github.io/agent-school/ 。站点使用相对路径，也可以位于其他子路径下。

本地用 npm run build，再执行 npm run preview。若有本地导入，使用 npm run build -- --local 生成 dist-local。仅 dist 可以进入 Pages。

## AI 协同开发署名

用可公开文件和明确的验收标准发起独立审查。记录工具、模型或客户端、被审查的提交、发现、采纳的改动及测试结果。[协作记录](https://github.com/caitomato/agent-school/tree/main/reviews/ai)

实际贡献进入 `.github/AI_CONTRIBUTORS.json`，使用完整 SHA 引用。待审查时记录原因并保留任务文件。生态头像使用官方资源。

共同作者须有实际贡献，署名邮箱通过官方资料或 GitHub 已关联的公开提交核验。在实际共同开发的提交中使用 `Co-authored-by: Codex <noreply@openai.com>` 等已核验的 trailer。提交正文与 trailer 之间留空行。合并后检查 GitHub 的归属结果。[GitHub 共同作者说明](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors)

## 开发与验收

使用 Node.js 22.18+ 和 Python 3.9+。运行 npm ci 后执行 npm run check，覆盖 strict TypeScript、ESLint、课程校验、JavaScript 兼容测试、Python 实验、CLI 打包安装、Vite 构建和发布目录审计。

- 教学运行时与缓存位于 publish/loader/scripts，类型契约位于 packages/core。已有 .mjs 入口转发到 .mts。CLI 把 TypeScript 编译为 JavaScript，并随 npm 包交付薄加载器。
- scripts/build-site.mts 读取公开清单并渲染 web 下的 HTML 模板。Vite 编译浏览器 TypeScript 和 CSS。发布以原有 Pages 相对路径提供静态页面与 Markdown。
- labs/python 与 labs/typescript 按同一组主题练习。旧实验路径仍可运行。单独验证可用 npm run test:python、npm run test:cli 和 npm run build。

发布 npm 包前运行 npm run test:cli，核对 @caitomato scope 的发布权限。
