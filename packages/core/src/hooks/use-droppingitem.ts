import type { GridLayoutConfig, GridLayoutProps } from '../components/gridLayout'
import type { PositionParams } from '../util'
import type { useLayout } from './use-layout'
import { onBeforeUnmount, ref, watch } from 'vue-demi'
import { calcXY, createRender } from '../util'

export function useDroppingItem(
  layout: ReturnType<typeof useLayout>,
  props: GridLayoutProps,
) {
  const droppingNode = ref()
  let originalLayout: GridLayoutConfig | undefined

  function reset() {
    droppingNode.value = null
    originalLayout = undefined
  }

  function cancel() {
    if (originalLayout)
      layout.setFull(layout.normalize(originalLayout))
    reset()
  }

  function finish() {
    if (!droppingNode.value || !originalLayout) {
      reset()
      return
    }
    const item = layout.getItem(props.droppingItem.i)
    if (!item) {
      cancel()
      return
    }

    const droppedItem = { ...item }
    const remaining = layout.normalize(layout.getFull().filter(each => String(each.i) !== String(props.droppingItem.i)))
    layout.setFull(remaining)
    reset()
    return droppedItem
  }

  function onDropover(evt: DragEvent) {
    evt.preventDefault()
    evt.stopPropagation()

    const gridRect = (evt.currentTarget as HTMLElement).getBoundingClientRect()
    const layerX = evt.clientX - gridRect.left
    const layerY = evt.clientY - gridRect.top
    const params: PositionParams = {
      cols: layout.cols.value,
      margin: layout.margin.value,
      maxRows: layout.maxRows.value,
      rowHeight: layout.rowHeight.value,
      width: layout.width.value,
      containerPadding: layout.containerPadding.value ?? layout.margin.value,
    }
    if (!droppingNode.value) {
      if (layout.getItem(props.droppingItem.i))
        return
      originalLayout = layout.getFull()
        .map(item => ({ ...item }))
      droppingNode.value = createRender('div', { key: props.droppingItem.i })
      const calPos = calcXY(params, layerX, layerY, props.droppingItem.w, props.droppingItem.h)
      layout.updateDroppingItem({
        ...props.droppingItem,
        x: calPos.x,
        y: calPos.y,
        static: false,
        isDraggable: true,
      })
    }

    const item = layout.getItem(props.droppingItem.i)
    if (!item)
      return
    const calPos = calcXY(params, layerX, layerY, item.w, item.h)
    layout.moveTo(item, calPos.x, calPos.y)
  }

  watch(() => props.droppable, (enabled) => {
    if (!enabled)
      cancel()
  })
  watch(() => props.modelValue, reset, { deep: true })
  onBeforeUnmount(cancel)

  return {
    onDropover,
    droppingNode,
    cancel,
    finish,
  }
}
