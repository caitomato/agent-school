# 比较两种执行环境 · 图解

```mermaid
flowchart LR
  A["会话请求"] --> B["执行环境选择"]
  B --> C["结果回传"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/miniclaw--execution-model.md)
