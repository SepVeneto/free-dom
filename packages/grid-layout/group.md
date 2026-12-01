
---
title: 与外部元素交互
---

# 与外部元素交互

设置 `droppable` 后，可以把外部可拖动元素拖入网格。`dropping-item` 用来配置预览项，默认尺寸为 `1 × 1`；预览落点会按网格实时计算，并遵循边界和碰撞规则。

放置成功时触发 `drop-item`，参数为最终网格项（包含 `i`、`x`、`y`、`w`、`h`）。组件会先通过 `update:modelValue` 回传放置过程对现有布局造成的调整；监听 `drop-item` 的代码负责把新项加入业务数据。拖出容器或关闭 `droppable` 会取消预览并恢复原布局。

:::demo
grid-layout/group/vuedraggable
:::
