# Python Agent 实验

使用 Python 3.9 或更新版本。实验依赖标准库。复制本目录到独立工作区，在该目录运行 `python -m unittest -v`。每次先尝试一项，再对照 [参考实现](lab.py) 和 [验收用例](test_lab.py)。

| 主题 | 任务 | 验收 |
| --- | --- | --- |
| LLM API | 构造 Responses 请求并解析输出 | Mock 返回文本，无文本时报告错误 |
| Tool Calling | 解析 JSON 并查注册表 | 已注册工具返回结果，未知工具被拒绝 |
| Agent Loop | 回传工具结果并限制轮数 | 正常结束，超限可观察 |
| Context Engineering | 保留系统消息和最近一轮 | 摘要后的内容在预算内 |
| Memory System | 追加 JSONL 并恢复历史 | 重新读取后保留记录，跳过未写完的尾行 |
| Skill Loader | 先展示能力描述，再读取正文 | 枚举时记录的正文读取次数为零 |
| MCP Server | 用 stdio 完成初始化、发现和 echo | 客户端得到三个有 ID 的响应 |
| Multi-Agent | 把摘要任务交给已登记的 Mock 角色 | 未登记角色被拒绝 |
| Agent Evals | 对固定输入判定结果 | 报告保留每个案例的通过状态 |
| Mini Coding Agent | 在独立目录内执行经审批的示例写入 | 默认拒绝，审批后创建文件，越界路径被拒绝 |

可用 `python mcp_server.py` 启动 [MCP stdio 示例](mcp_server.py)。测试默认用 Mock Model，LLM 实验的发送函数由调用者注入。[依赖与运行环境](pyproject.toml)

[在线源码与下载](https://caitomato.github.io/agent-school/labs/python/lab.py.html) · [完整实验目录](https://github.com/caitomato/agent-school/tree/main/labs/python)
