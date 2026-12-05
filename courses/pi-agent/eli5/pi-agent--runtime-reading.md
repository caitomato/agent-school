# 追踪一次模型请求 · 图解

```mermaid
flowchart LR
  A["请求入口"] --> B["工具执行"]
  B --> C["工具结果写入上下文"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/pi-agent--runtime-reading.md)
