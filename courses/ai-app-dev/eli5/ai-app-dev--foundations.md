# 从输入走到可检查的输出 · 图解

```mermaid
flowchart LR
  A["固定的学生输入"] --> B["应用组装请求"]
  B --> C["Mock Model 响应"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/ai-app-dev--foundations.md)
