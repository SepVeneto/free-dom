import type { CoreFnCallback } from '../components/freeDomCore'
import type { GridItemProps } from '../components/gridItem'
import type { GridLayoutConfig, GridLayoutItem, GridLayoutProps } from '../components/gridLayout'
import type { ResizeFnCallback } from '../components/resizeDomCore'
import { computed, ref, shallowRef, watch } from 'vue-demi'
import { clamp, log } from '../util'

export function useLayout(props: GridLayoutProps) {
  const width = computed(() => props.width ?? 1200)
  const margin = computed(() => props.margin)
  const cols = computed(() => props.cols)
  const containerPadding = computed(() => props.containerPadding)
  const cellWidth = computed(() => (
    (width.value - margin.value[0] * (cols.value - 1) - (containerPadding.value?.[0] ?? margin.value[0]) * 2)) / props.cols,
  )
  const rowHeight = computed(() => props.rowHeight)
  const maxRows = computed(() => props.maxRows)
  const minW = computed(() => props.minW)
  const minH = computed(() => props.minH)
  const heightWidth = { x: 'w', y: 'h' } as const
  const layout = shallowRef(normalize(props.modelValue))
  const layoutById = computed(() => {
    const items = new Map<string, GridLayoutItem>()
    layout.value.forEach((item) => {
      const key = String(item.i)
      if (!items.has(key))
        items.set(key, item)
    })
    return items
  })
  watch(() => props.modelValue, () => {
    layout.value = normalize(props.modelValue)
  }, { deep: true })

  function getItem(key: string | number | symbol) {
    return layoutById.value.get(String(key))
  }
  function getFull() {
    return layout.value
  }
  function setFull(l: GridLayoutConfig) {
    layout.value = l
  }

  function _moveElement(
    layout: GridLayoutConfig,
    config: GridLayoutConfig[number],
    x?: number,
    y?: number,
    isUserAction?: boolean,
    preventCollision?: boolean,
  ) {
    if (config.static)
      return layout
    if (config.y === y && config.x === x)
      return layout

    log(
      `Moving element ${config.i} to [${String(x)},${String(y)}] from [${config.x},${config.y}]`,
    )

    const oldX = config.x
    const oldY = config.y

    if (typeof x === 'number')
      config.x = x
    if (typeof y === 'number')
      config.y = y
    config.moved = true

    const sortable = _sortLayoutItems(layout)

    // const moveup = typeof y === 'number' && oldY >= y

    // TODO: 碰撞检测
    const collisions = sortable.filter(l => _collides(l, config))
    const hasCollsions = collisions.length > 0

    if (hasCollsions && preventCollision) {
      config.x = oldX
      config.y = oldY
      config.moved = false
      return layout
    }

    collisions.forEach((collision) => {
      log(
        `Resolving collision between ${config.i} at [${config.x},${config.y}] and ${collision.i} at [${collision.x},${collision.y}]`,
        collision.moved,
        collision.i,
      )
      if (collision.moved)
        return

      if (collision.static) {
        layout = _moveElementAwayFromCollision(
          layout,
          collision,
          config,
          isUserAction,
        )
      }
      else {
        layout = _moveElementAwayFromCollision(
          layout,
          config,
          collision,
          isUserAction,
        )
      }
    })

    // config.x = oldX
    // config.y = oldY
    return layout
  }

  function _moveElementAwayFromCollision(
    layout: GridLayoutConfig,
    collideWith: GridLayoutItem,
    itemToMove: GridLayoutItem,
    isUserAction?: boolean,
  ) {
    const preventCollision = collideWith.static

    if (isUserAction) {
      isUserAction = false

      const fakeItem = {
        x: itemToMove.x,
        y: Math.max(collideWith.y - itemToMove.h, 0),
        w: itemToMove.w,
        h: itemToMove.h,
        i: '-1',
      }

      if (!_getFirstCollision(layout, fakeItem)) {
        log(
          `Doing reverse collision on ${itemToMove.i} up to [${fakeItem.x},${fakeItem.y}].`,
        )
        return _moveElement(
          layout,
          itemToMove,
          undefined,
          fakeItem.y,
          isUserAction,
          preventCollision,
        )
      }
    }
    return _moveElement(
      layout,
      itemToMove,
      undefined,
      itemToMove.y + 1,
      isUserAction,
      preventCollision,
    )
  }

  function moveTo(item: GridLayoutConfig[number], x?: number, y?: number) {
    const oldX = item.x
    const oldY = item.y
    const isUserAction = true
    const _layout = _moveElement(layout.value, item, x, y, isUserAction, !props.collision)
    if (item.x === oldX && item.y === oldY && !item.moved)
      return layout.value
    layout.value = normalize(_layout)
    return layout.value
  }
  function resizeTo(item: GridLayoutConfig[number], w: number, h: number) {
    if (item.static)
      return layout.value

    let hasCollisions = false
    if (!props.collision) {
      const collisions = layout.value.filter(l => _collides(l, { ...item, w, h }))
      hasCollisions = collisions.length > 0

      // 禁用碰撞时，如果缩放位置周围有其它元素
      if (hasCollisions) {
        let leastX = Infinity
        let leastY = Infinity
        // 记录下离缩放位置最近的元素的坐标
        collisions.forEach((collision) => {
          if (collision.x > item.x)
            leastX = Math.min(collision.x, leastX)
          if (collision.y > item.y)
            leastY = Math.min(collision.y, leastY)
        })
        // 缩放元素的宽高 = 最近的碰撞元素的坐标 - 缩放元素的坐标
        // 即填满两坐标之间的区域
        if (Number.isFinite(leastX))
          item.w = leastX - item.x
        if (Number.isFinite(leastY))
          item.h = leastY - item.y
      }
    }
    if (!hasCollisions) {
      item.w = w
      item.h = h
    }
    layout.value = normalize([...layout.value])
    return layout.value
  }

  // 以在y轴上的距离升序排列
  function _sortLayoutItems(layout: GridLayoutConfig) {
    return layout.slice(0).sort((a, b) => {
      if (a.y > b.y || (a.y === b.y && a.x > b.x)) {
        return 1
      }
      else if (a.y === b.y && a.x === b.x) {
        return 0
      }
      else {
        return -1
      }
    })
  }
  function _collides(l1: GridLayoutConfig[number], l2: GridLayoutConfig[number]) {
    if (l1.i === l2.i)
      return false
    else if (l1.x + l1.w <= l2.x)
      return false
    else if (l1.x >= l2.x + l2.w)
      return false
    else if (l1.y + l1.h <= l2.y)
      return false
    else if (l1.y >= l2.y + l2.h)
      return false
    else return true
  }
  // 第一个触发碰撞的网格
  function _getFirstCollision(layout: GridLayoutConfig, layoutItem: GridLayoutConfig[number]) {
    for (let i = 0; i < layout.length; ++i) {
      if (_collides(layout[i], layoutItem))
        return layout[i]
    }
  }

  function normalize(layout: GridLayoutConfig) {
    const originalIndexes = new Map(layout.map((item, index) => [item, index]))
    const compareWith: GridLayoutConfig = layout
      .filter(item => item.static)
      .map(item => _correctItemBounds(JSON.parse(JSON.stringify(item))))
    const sorted = _sortLayoutItems(layout)
    const _layout: GridLayoutItem[] = Array.from({ length: layout.length })

    sorted.forEach((item, index) => {
      let l = _correctItemBounds(JSON.parse(JSON.stringify(item)))

      if (!l.static) {
        l = _normalizeItem(compareWith, l, sorted)
        l = _correctItemBounds(l)
        compareWith.push(l)
      }

      // 不直接push是为了还原layout的原始顺序
      _layout[originalIndexes.get(sorted[index])!] = l
      l.moved = false
    })
    return _layout
  }

  function _correctItemBounds(item: GridLayoutItem) {
    const w = clamp(
      Number.isFinite(item.w) ? Math.round(item.w) : minW.value,
      1,
      cols.value,
    )
    const h = clamp(
      Number.isFinite(item.h) ? Math.round(item.h) : minH.value,
      1,
      maxRows.value,
    )
    item.w = w
    item.h = h
    item.x = clamp(Number.isFinite(item.x) ? Math.round(item.x) : 0, 0, cols.value - w)
    item.y = clamp(Number.isFinite(item.y) ? Math.round(item.y) : 0, 0, maxRows.value - h)
    return item
  }

  function _normalizeItem(
    compareWith: any[],
    l: GridLayoutConfig[number],
    layout: GridLayoutConfig,
  ) {
    // 这里与react-grid-layout不同
    // 直接通过判断是否允许碰撞来决定是否需要在水平方向上对齐
    if (props.collision) {
      l.y = Math.min(_calBottom(compareWith), l.y)

      while (l.y > 0 && !_getFirstCollision(compareWith, l)) {
        --l.y
      }
    }

    let collides
    // 存在即使被碰撞网格高度大于1个单位的情况
    // 因此即使下移一格，当前拖曳元素仍然可能处于碰撞状态
    while (props.collision) {
      collides = _getFirstCollision(compareWith, l)
      if (!collides)
        break
      resolveCompactionCollision(layout, l, collides.y + collides.h, 'y')
    }

    return l
  }
  // 计算整个布局的高度，也就是在y轴上的位置
  function _calBottom(layout: GridLayoutConfig) {
    let max = 0
    layout.forEach((l) => {
      const val = l.y + l.h
      if (val > max)
        max = val
    })
    return max
  }

  function calContainerHeight() {
    if (!props.autoHeight)
      return
    const bottom = _calBottom(layout.value)
    const paddingY = containerPadding.value?.[1] ?? margin.value[1]
    if (!Number.isFinite(bottom) || bottom <= 0)
      return `${paddingY * 2}px`

    const rows = Math.min(Math.ceil(bottom), maxRows.value)

    return `${
      rows * rowHeight.value
      + margin.value[1] * (rows - 1)
      + paddingY * 2
    }px`
  }

  function resolveCompactionCollision(
    layout: GridLayoutConfig,
    item: GridLayoutConfig[number],
    position: number,
    axis: 'x' | 'y',
  ) {
    const sizeProp = heightWidth[axis]
    item[axis] += 1

    const itemIndex = layout.findIndex(each => each === item)

    for (let i = itemIndex + 1; i < layout.length; ++i) {
      const otherItem = layout[i]

      // if (otherItem.i === item.i) continue
      // TODO: optimization
      if (otherItem.y > item.y + item.h)
        break

      if (_collides(item, otherItem)) {
        resolveCompactionCollision(
          layout,
          otherItem,
          position + item[sizeProp],
          axis,
        )
      }
    }

    item[axis] = position
  }

  function updateDroppingItem(droppingItem: any) {
    const withoutExisting = layout.value.filter(item => String(item.i) !== String(droppingItem.i))
    layout.value = normalize([...withoutExisting, droppingItem])
  }

  return {
    width,
    cellWidth,
    cols,
    rowHeight,
    margin,
    maxRows,
    containerPadding,
    minW,
    minH,

    updateDroppingItem,
    calContainerHeight,
    moveTo,
    resizeTo,
    getItem,
    getFull,
    setFull,
    normalize,
  }
}

export function useLayoutItem(props: GridItemProps, layout: ReturnType<typeof useLayout>) {
  const { cellWidth, margin, rowHeight, cols, maxRows, containerPadding: cPadding } = layout
  const dragging = ref<{ x: number, y: number }>()
  const resizing = ref<{ width: number, height: number }>()

  const containerPadding = computed(() => cPadding.value ?? margin.value)

  const x = computed(() => {
    if (!dragging.value) {
      return Math.round(props.x * (cellWidth.value + margin.value[0]) + containerPadding.value[0])
    }
    else {
      return Math.round(dragging.value.x)
    }
  })
  const y = computed(() => {
    if (!dragging.value) {
      return Math.round(props.y * (rowHeight.value + margin.value[1]) + containerPadding.value[1])
    }
    else {
      return Math.round(dragging.value.y)
    }
  })
  const width = computed(() => {
    if (!resizing.value) {
      return Math.round(cellWidth.value * props.width + Math.max(0, props.width - 1) * margin.value[0])
    }
    else {
      return Math.round(resizing.value.width)
    }
  })
  const height = computed(() => {
    if (!resizing.value) {
      return Math.round(rowHeight.value * props.height + Math.max(0, props.height - 1) * margin.value[1])
    }
    else {
      return Math.round(resizing.value.height)
    }
  })
  const minWidth = computed(() => {
    const minW = layout.minW.value
    return Math.round(cellWidth.value * minW + Math.max(0, minW - 1) * margin.value[0])
  })
  const minHeight = computed(() => {
    const minH = layout.minH.value
    return Math.round(rowHeight.value * minH + Math.max(0, minH - 1) * margin.value[1])
  })

  const style = computed(() => {
    return {
      position: 'absolute',
      width: `${width.value}px`,
      height: `${height.value}px`,
      transform: `translate(${x.value}px, ${y.value}px)`,
    }
  })

  const onDragStart: CoreFnCallback = (evt, { node }) => {
    const parentRect = node.offsetParent!.getBoundingClientRect()
    const clientRect = node.getBoundingClientRect()

    dragging.value = {
      x: clientRect.left - parentRect.left + node.offsetParent!.scrollLeft,
      y: clientRect.top - parentRect.top + node.offsetParent!.scrollTop,
    }
  }
  const onDrag: CoreFnCallback = (evt, coreData) => {
    if (!dragging.value) {
      throw new Error('onDrag called before onDragStart')
    }
    const { deltaX, deltaY } = coreData
    const dragX = dragging.value.x + deltaX
    const dragY = dragging.value.y + deltaY

    // TODO: bounded
    // if (true) {
    //   const { offsetParent } = coreData.node
    //   if (offsetParent) {
    //     const bottomBoundary = offsetParent.clientHeight - props.height * gridLayoutContext.rowHeight
    //     dragX = clamp(dragX, 0, bottomBoundary)
    //     const rightBoundary = gridLayoutContext.width - props.width * cellWidth.value
    //     dragY = clamp(dragY, 0, rightBoundary)
    //   }
    // }

    dragging.value = { x: dragX, y: dragY }
    const { x, y } = _calcXY(dragX, dragY)
    props.dragFn(evt, { x, y })
  }
  const onDragStop: CoreFnCallback = (evt) => {
    if (!dragging.value) {
      throw new Error('onDragStop called before onDratStart')
    }
    const { x: _x, y: _y } = dragging.value
    const { x, y } = _calcXY(_x, _y)
    dragging.value = undefined
    props.dragEndFn(evt, { x, y })
  }

  const onResizeStart: ResizeFnCallback = (evt, { width, height }) => {
    resizing.value = { width, height }
  }
  const onResize: ResizeFnCallback = (evt, coreData) => {
    const { width, height } = coreData
    const { w, h } = _calcWH(width, height)
    resizing.value = { width, height }

    props.resizeFn(evt, { w, h })
  }
  const onResizeStop: ResizeFnCallback = (evt, coreData) => {
    resizing.value = undefined
    const { width, height } = coreData
    const { w, h } = _calcWH(width, height)
    props.resizeStopFn(evt, { w, h })
  }

  function _calcXY(left: number, top: number) {
    let x = Math.round((left - margin.value[0]) / (cellWidth.value + margin.value[0]))
    let y = Math.round((top - margin.value[1]) / (rowHeight.value + margin.value[1]))
    x = clamp(x, 0, cols.value - props.width)
    y = clamp(y, 0, maxRows.value - props.height)
    return { x, y }
  }
  function _calcWH(width: number, height: number) {
    let w = Math.round((width + margin.value[0]) / (cellWidth.value + margin.value[0]))
    let h = Math.round((height + margin.value[1]) / (rowHeight.value + margin.value[1]))
    w = clamp(w, 0, cols.value - props.x)
    h = clamp(h, 0, maxRows.value - props.y)

    return { w, h }
  }

  return {
    x,
    y,
    width,
    height,
    dragging,
    resizing,
    style,
    minWidth,
    minHeight,

    onDragStart,
    onDrag,
    onDragStop,
    onResizeStart,
    onResize,
    onResizeStop,
  }
}
