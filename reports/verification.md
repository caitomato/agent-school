# 交付与验证

## 项目结构

    agent-school/
    ├── README.md · README.en.md · AGENTS.md
    ├── SKILL.md · school.md · install.md · llms.txt
    ├── manifest.json · release.json · CHANGELOG.md
    ├── CONTRIBUTING.md · LICENSE · NOTICE.md
    ├── references/         教学、诊断、排课与存档协议
    ├── courses/            六套公开导读和课程索引
    ├── labs/               十个实验与毕业项目
    ├── publish/loader/    薄加载器及 Codex 元数据
    ├── scripts/           提取、同步、安装、构建与校验
    ├── web/               静态网页资源
    ├── tests/             课程、存档、同步和安全测试
    ├── reports/           迁移、参考与验收记录
    ├── .github/workflows/ 校验与 Pages 发布
    └── .local/imports/    本地原始教材及映射，Git 忽略

## 验收结果

| 场景 | 结果 |
| --- | --- |
| 从项目首页发现学校入口 | 模拟 HTTP 仓库验证入口发现。Codex CLI 本地挂载验证了主动入学三问 |
| 初学者与有经验的学生 | CLI 验证了零基础路线和源码路线，以及缺少前置知识时插入实验 |
| 按需读取与续学 | CLI 验证了单章读取、阶段存档、重新启动恢复及 schema 0 备份迁移 |
| 更新与回退 | 模拟 HTTP 服务发布了新课程、移动章节并维持完成记录。损坏文件阻止切换，断网使用缓存 |
| 教材 | 从实际 ZIP 提取 181 篇文字与 121 章图解。公开版本来源记录、ID、前置关系与链接校验通过 |
| 安装器 | Codex 和 Claude Code 分别在临时项目作用域安装，验证目录、脚本和覆盖保护。两份 Skill 通过 Codex 官方工具目录中的格式验证脚本 |
| 原创实验 | 十个实验和一个毕业项目测试通过，运行了本机 MCP 客户端和毕业项目演示 |
| 页面 | 公开与本地版本均构建；Chrome 在 /agent-school/ 子路径实测导航、复制提示词、主题、图文切换、Mermaid SVG 和移动宽度 |

## 待发布核验

发布状态可在 [GitHub Actions](https://github.com/caitomato/agent-school/actions) 查看。Claude Code 的项目安装方式通过本地测试，实际教学请求因 API 连接被拒绝而未验证。公开版提供每个方向的原创导读与实验。恢复的完整教材等待权利方授权。上游仓库许可证请求遇到连接中断或速率限制，引用具体源码前按 [来源规则](../references/source-policy.md) 核对固定提交和授权。原件里没有明确可解析映射的相对源码链接保留原引用。 [发布步骤](../CONTRIBUTING.md) · [迁移报告](migration-report.md)
