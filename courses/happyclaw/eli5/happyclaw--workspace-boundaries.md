# 验证工作区隔离 · 图解

```mermaid
flowchart LR
  A["请求方身份"] --> B["工作区权限检查"]
  B --> C["访问结果"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/happyclaw--workspace-boundaries.md)
