# 追踪桌面交互的请求边界 · 图解

```mermaid
flowchart LR
  A["界面操作"] --> B["进程通信"]
  B --> C["运行结果回传"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/craft-agents--desktop-boundaries.md)
