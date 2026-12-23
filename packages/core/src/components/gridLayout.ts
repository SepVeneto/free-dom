import type { ExtractPropTypes, PropType, VNode } from 'vue-demi'
import type { GridItemInfo } from './gridItem'
import type { ResizeDomCoreProps } from './resizeDomCore'
import * as VueDemi from 'vue-demi'
import { computed, defineComponent, h, onBeforeUnmount, onMounted, provide, reactive, ref, toRefs, watch } from 'vue-demi'
import { useLayout } from '../hooks'
import { useDroppingItem } from '../hooks/use-droppingitem'
import { createRender } from '../util'
import { GridItem } from './gridItem'
import { gridLayoutContextKey } from './tokens'

// Fragment is only exported by Vue 3; keep the Vue 2 bundle linkable.
const Fragment = (VueDemi as typeof VueDemi & { Fragment?: symbol }).Fragment

export interface GridLayoutItem {
  i: string | number
  x: number
  y: number
  w: number
  h: number
  moved?: boolean
  static?: boolean
  scale?: ResizeDomCoreProps['scale']
}
export type GridLayoutConfig = GridLayoutItem[]
export type GridLayoutKey = string | number | symbol

const gridLayoutProps = {
  droppable: Boolean,
  droppingItem: {
    type: Object,
    default: () => ({
      i: '__dropping-elem__',
      w: 1,
      h: 1,
    }),
  },
  modelValue: {
    type: Array as PropType<GridLayoutConfig>,
    required: true,
    default: () => ([]),
  },
  autoHeight: {
    type: Boolean,
    default: true,
  },
  cols: {
    type: Number,
    default: 12,
  },
  maxRows: {
    type: Number,
    default: Infinity,
  },
  minW: {
    type: Number,
    default: 1,
  },
  minH: {
    type: Number,
    default: 1,
  },
  rowHeight: {
    type: Number,
    default: 150,
  },
  width: {
    type: Number,
    default: undefined,
  },
  margin: {
    type: Array as PropType<number[]>,
    default: () => ([10, 10]),
  },
  containerPadding: {
    type: Array as PropType<number[]>,
    default: undefined,
  },
  disabledDrag: Boolean,
  disabledResize: Boolean,
  collision: Boolean,
}
export type GridLayoutProps = ExtractPropTypes<typeof gridLayoutProps>

const GridLayout = defineComponent({
  name: 'GridLayout',
  inheritAttrs: false,
  props: gridLayoutProps,
  emits: ['update:modelValue', 'dropItem'],

  setup(props, { emit }) {
    const containerRef = ref<HTMLElement>()
    const measuredWidth = ref(0)
    const isPositiveInteger = (value: number) => Number.isInteger(value) && value > 0
    const isValidSpacing = (value?: number[]) => value === undefined || (
      Array.isArray(value) && value.length === 2
      && Number.isFinite(value[0]) && value[0] >= 0
      && Number.isFinite(value[1]) && value[1] >= 0
    )
    const cols = computed(() => isPositiveInteger(props.cols) ? props.cols : 12)
    const maxRows = computed(() => (
      props.maxRows === Infinity || isPositiveInteger(props.maxRows) ? props.maxRows : Infinity
    ))
    const minW = computed(() => Math.min(
      isPositiveInteger(props.minW) ? props.minW : 1,
      cols.value,
    ))
    const minH = computed(() => Math.min(
      isPositiveInteger(props.minH) ? props.minH : 1,
      maxRows.value,
    ))
    const rowHeight = computed(() => (
      Number.isFinite(props.rowHeight) && props.rowHeight > 0 ? props.rowHeight : 150
    ))
    const margin = computed(() => isValidSpacing(props.margin) ? props.margin : [10, 10])
    const containerPadding = computed(() => isValidSpacing(props.containerPadding)
      ? props.containerPadding
      : undefined)
    const width = computed(() => (
      props.width === undefined || (Number.isFinite(props.width) && props.width > 0)
        ? props.width ?? (measuredWidth.value || 1200)
        : measuredWidth.value || 1200
    ))
    const layoutProps = reactive({
      ...toRefs(props),
      cols,
      maxRows,
      minW,
      minH,
      rowHeight,
      margin,
      containerPadding,
      width,
    })
    const layout = useLayout(layoutProps)
    const droppingItem = useDroppingItem(layout, props)

    watch(() => [props.cols, props.maxRows, props.minW, props.minH, props.rowHeight, props.width, props.margin, props.containerPadding], () => {
      if (!isPositiveInteger(props.cols))
        console.warn('[grid-layout] cols must be a positive integer; using 12.')
      if (props.maxRows !== Infinity && !isPositiveInteger(props.maxRows))
        console.warn('[grid-layout] maxRows must be a positive integer or Infinity; using Infinity.')
      if (!isPositiveInteger(props.minW))
        console.warn('[grid-layout] minW must be a positive integer; using 1.')
      if (!isPositiveInteger(props.minH))
        console.warn('[grid-layout] minH must be a positive integer; using 1.')
      if (isPositiveInteger(props.minW) && props.minW > cols.value)
        console.warn('[grid-layout] minW cannot exceed cols; clamping to cols.')
      if (isPositiveInteger(props.minH) && props.minH > maxRows.value)
        console.warn('[grid-layout] minH cannot exceed maxRows; clamping to maxRows.')
      if (!Number.isFinite(props.rowHeight) || props.rowHeight <= 0)
        console.warn('[grid-layout] rowHeight must be a positive finite number; using 150.')
      if (props.width !== undefined && (!Number.isFinite(props.width) || props.width <= 0))
        console.warn('[grid-layout] width must be a positive finite number; using the measured width.')
      if (!isValidSpacing(props.margin))
        console.warn('[grid-layout] margin must contain two finite non-negative numbers; using [10, 10].')
      if (!isValidSpacing(props.containerPadding))
        console.warn('[grid-layout] containerPadding must contain two finite non-negative numbers; using margin.')
    }, { immediate: true, deep: true })
    const setContainerRef = (element: unknown) => {
      containerRef.value = element ? element as HTMLElement : undefined
    }

    let resizeObserver: ResizeObserver | undefined
    onMounted(() => {
      const container = containerRef.value
      if (!isSameLayout(props.modelValue, layout.getFull())) {
        emit('update:modelValue', layout.getFull())
      }
      if (!container || typeof ResizeObserver === 'undefined')
        return

      const updateWidth = () => {
        measuredWidth.value = container.getBoundingClientRect().width
      }
      updateWidth()
      resizeObserver = new ResizeObserver(updateWidth)
      resizeObserver.observe(container)
    })
    onBeforeUnmount(() => resizeObserver?.disconnect())

    provide(gridLayoutContextKey, layout)

    const activeDrag = ref<GridItemInfo | null>(null)

    watch(() => props.modelValue, () => {
      if (droppingItem.droppingNode.value)
        droppingItem.reset()
      activeDrag.value = null
      const normalized = layout.getFull()
      if (!isSameLayout(props.modelValue, normalized))
        emit('update:modelValue', normalized)
    }, { deep: true })

    function processItem(node: VNode) {
      const key = node.key
      if (key === null || key === undefined)
        return
      const config = layout.getItem(String(key))
      if (!config)
        return
      const isDraggable = !config.static && !props.disabledDrag
      const isResizable = !config.static && !props.disabledResize
      const _props = {
        x: config.x,
        y: config.y,
        width: config.w,
        height: config.h,
        isDraggable,
        isResizable,
        scale: config.scale,
        dragEndFn: (evt: any, rect: any) => {
          const { x, y } = rect
          const current = layout.getItem(config.i) || config
          const _layout = layout.moveTo(current, x, y)
          emit('update:modelValue', _layout)
          activeDrag.value = null
        },
        dragStartFn: () => {
          /** pass */
        },
        dragFn: (evt: any, data: any) => {
          const current = layout.getItem(config.i) || config
          if (!activeDrag.value) {
            activeDrag.value = {
              x: current.x,
              y: current.y,
              width: current.w,
              height: current.h,
            }
          }
          const { x, y } = data
          layout.moveTo(current, x, y)
        },
        resizeFn: (_evt: any, _data: any) => {
          const current = layout.getItem(config.i) || config
          if (!activeDrag.value) {
            activeDrag.value = {
              x: current.x,
              y: current.y,
              width: current.w,
              height: current.h,
            }
          }
        },
        resizeStopFn: (evt: any, data: any) => {
          const { w, h } = data
          const current = layout.getItem(config.i) || config
          const _layout = layout.resizeTo(current, w, h)
          emit('update:modelValue', _layout)
          activeDrag.value = null
        },
      }
      return createRender(GridItem, {}, _props)({ default: () => node })
    }

    function placeholder() {
      if (!activeDrag.value)
        return null
      const { x, y, width, height } = activeDrag.value
      const _props = {
        x,
        y,
        width,
        height,
        move: false,
      }
      return createRender(GridItem, {
        class: 'vv-grid-layout--placeholder',
      }, _props)()
    }
    function onDrop(evt: DragEvent) {
      evt.stopPropagation()
      evt.preventDefault()

      const item = droppingItem.finish()
      activeDrag.value = null
      if (!item)
        return
      const currentLayout = layout.getFull()
      if (!isSameLayout(props.modelValue, currentLayout))
        emit('update:modelValue', currentLayout)
      emit('dropItem', item)
    }
    function onDragLeave(evt: DragEvent) {
      evt.stopPropagation()
      evt.preventDefault()
      const container = evt.currentTarget as HTMLElement
      if (evt.relatedTarget && container.contains(evt.relatedTarget as Node))
        return
      droppingItem.cancel()
      activeDrag.value = null
    }
    function onDragEnter(evt: DragEvent) {
      evt.stopPropagation()
      evt.preventDefault()
    }

    watch(() => props.droppable, (enabled) => {
      if (!enabled)
        activeDrag.value = null
    })

    return {
      setContainerRef,
      processItem,
      placeholder,
      onDrop,
      onDragLeave,
      onDragEnter,
      layout,
      droppingItem,
    }
  },

  render() {
    const mergedStyle = {
      ...(this.$attrs.style || {}),
      ...(this.autoHeight ? { height: this.layout.calContainerHeight() } : {}),
    }
    const classes = Array.isArray(this.$attrs.class) ? this.$attrs.class : [this.$attrs.class]
    const mergedClass = [
      ...(classes || []),
      'vv-grid-layout',
    ]
    const defaultSlot
      = typeof this.$slots.default === 'function'
        ? this.$slots.default()
        : this.$slots.default
          || []
    const slotList = flattenSlots(defaultSlot)
    return h('div', {
      ref: this.setContainerRef,
      class: mergedClass,
      style: mergedStyle,
      onDragover: this.droppable ? this.droppingItem.onDropover : noop,
      onDrop: this.droppable ? this.onDrop : noop,
      onDragleave: this.droppable ? this.onDragLeave : noop,
      onDragenter: this.droppable ? this.onDragEnter : noop,
    }, [
      slotList.map((slot) => {
        return this.processItem(slot)
      }),
      this.droppable && this.droppingItem.droppingNode.value && this.processItem(this.droppingItem.droppingNode.value()),
      this.placeholder(),
    ])
  },
})

function noop() { /* pass */ }

function flattenSlots(slots: VNode[]) {
  const slotList: VNode[] = []

  slots.forEach((slot) => {
    if (Fragment && slot.type === Fragment && Array.isArray(slot.children)) {
      slotList.push(...flattenSlots(slot.children as VNode[]))
    }
    else {
      slotList.push(slot)
    }
  })

  return slotList
}

function isSameLayout(a: GridLayoutConfig, b: GridLayoutConfig) {
  return a.length === b.length && a.every((item, index) => {
    const other = b[index]
    const scale = item.scale
    const otherScale = other.scale
    const sameScale = item.scale === other.scale || (
      Array.isArray(scale) && Array.isArray(otherScale)
      && scale.length === otherScale.length
      && scale.every((value, scaleIndex) => value === otherScale[scaleIndex])
    )
    return item.i === other.i && item.x === other.x && item.y === other.y
      && item.w === other.w && item.h === other.h && item.static === other.static
      && sameScale
  })
}

export default GridLayout
