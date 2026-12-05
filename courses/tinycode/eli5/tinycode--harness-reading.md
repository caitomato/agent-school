# 画出 Harness 的执行边界 · 图解

```mermaid
flowchart LR
  A["模型建议"] --> B["注册表与审批"]
  B --> C["工具结果"]
```

这张教学图描述本章的验证路径。阅读源码时把每个箭头换成已核实的调用。

[文字导读](../lessons/tinycode--harness-reading.md)
