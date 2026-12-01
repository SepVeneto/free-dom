---
title: grid-layout
---

# 介绍

[react-grid-layout](https://github.com/react-grid-layout/react-grid-layout)的`vue`实现。


参考了`react-grid-layout`的代码，实现了部分功能。

布局项使用 `i` 与子组件的 `key` 对应。初始化或外部更新的布局超出 `cols` / `maxRows` 时，会缩小超出边界的尺寸并把位置限制在网格内，纠正后的布局通过 `update:modelValue` 回传。拖动和缩放结束后也会回传最终布局；缩放过程中只显示预览，结束后提交一次。

:::demo
grid-layout/introduction/intro
:::
