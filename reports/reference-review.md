# 参考项目核验

本次阅读 HA7CH 上游 4774f0d92c55a965eff771d550807da53e174197 的 README、SKILL、school、install、manifest、references、publish/loader、cli 与发布工作流。[固定提交](https://github.com/HA7CH/ha7ch-school/tree/4774f0d92c55a965eff771d550807da53e174197)

- 根 SKILL 与在线 school 接管对话，主动开课。教学法和存档规范分文件，按课读取对应章节。通过学生能力选择下一节，默认由主线程授课。
- 薄加载器只指向在线入口，CLI 则可安装带课程目录的完整 Skill。学习档案独立于安装。参考项目 Vercel 自动发布站点，标签触发 npm 发布，工作流比对包版本和清单。
- 本项目采用同一教学入口、课程索引和私有学生存档。加载器以 Git 标签和逐文件摘要固定课程版本，按需缓存。脚本随安装包独立更新。Pages 构建仅读取公开清单。
- 在固定版本的目录和 git 文件清单中未找到许可证文件。未复制参考项目代码、课程或品牌。
