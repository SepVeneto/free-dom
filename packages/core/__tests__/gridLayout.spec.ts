import type { GridLayoutProps } from '../src/components/gridLayout'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, h, nextTick, reactive } from 'vue'
import GridLayout from '../src/components/gridLayout'
import { useLayout } from '../src/hooks/use-layout'

function createLayout(modelValue: GridLayoutProps['modelValue'], options: Partial<GridLayoutProps> = {}) {
  const scope = effectScope()
  let layout!: ReturnType<typeof useLayout>

  scope.run(() => {
    layout = useLayout(reactive({
      modelValue,
      cols: 4,
      maxRows: 5,
      minW: 1,
      minH: 1,
      rowHeight: 100,
      width: 400,
      margin: [0, 0],
      containerPadding: [0, 0],
      autoHeight: true,
      collision: false,
      ...options,
    }) as GridLayoutProps)
  })

  return { layout, scope }
}

function dragEvent(type: string, clientX = 0, clientY = 0) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, {
    clientX: { value: clientX },
    clientY: { value: clientY },
  })
  return event
}

describe('gridLayout state and interactions', () => {
  it('normalizes initial item sizes and positions to grid bounds', () => {
    const { layout, scope } = createLayout([
      { i: 'a', x: -2, y: 9, w: 8, h: 10 },
    ])

    expect(layout.getItem('a')).toMatchObject({ x: 0, y: 0, w: 4, h: 5 })
    scope.stop()
  })

  it('emits the corrected layout when the initial model is out of bounds', async () => {
    const update = vi.fn()
    const wrapper = mount(GridLayout, {
      props: {
        'modelValue': [{ i: 'a', x: -1, y: 8, w: 7, h: 8 }],
        'cols': 4,
        'maxRows': 5,
        'onUpdate:modelValue': update,
      },
      slots: { default: () => h('div', { key: 'a' }) },
    })
    await nextTick()

    expect(update).toHaveBeenCalledWith([
      expect.objectContaining({ i: 'a', x: 0, y: 0, w: 4, h: 5 }),
    ])
    wrapper.unmount()
  })

  it('rejects a drag that would overlap when collision handling is off', () => {
    const { layout, scope } = createLayout([
      { i: 'a', x: 0, y: 0, w: 1, h: 1 },
      { i: 'b', x: 2, y: 0, w: 1, h: 1 },
    ])

    layout.moveTo(layout.getItem('a')!, 2, 0)
    expect(layout.getItem('a')?.x).toBe(0)
    scope.stop()
  })

  it('does not resize static items through the layout API', () => {
    const { layout, scope } = createLayout([
      { i: 'fixed', x: 0, y: 0, w: 1, h: 1, static: true },
    ])

    layout.resizeTo(layout.getItem('fixed')!, 3, 2)
    expect(layout.getItem('fixed')).toMatchObject({ w: 1, h: 1, static: true })
    scope.stop()
  })

  it('clears the dropping placeholder and restores the original layout on drag leave', async () => {
    const wrapper = mount(GridLayout, {
      props: {
        modelValue: [{ i: 'a', x: 0, y: 0, w: 1, h: 1 }],
        droppable: true,
        width: 300,
        cols: 3,
        rowHeight: 100,
        margin: [0, 0],
        containerPadding: [0, 0],
      },
      slots: { default: () => h('div', { key: 'a' }, 'item') },
    })

    Object.defineProperty(wrapper.element, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 }),
    })
    wrapper.element.dispatchEvent(dragEvent('dragover', 250, 150))
    await nextTick()
    expect(wrapper.findAll('.vv-grid-layout--item')).toHaveLength(2)

    const innerLeave = dragEvent('dragleave')
    Object.defineProperty(innerLeave, 'relatedTarget', {
      value: wrapper.find('.vv-grid-layout--item').element,
    })
    wrapper.element.dispatchEvent(innerLeave)
    await nextTick()
    expect(wrapper.findAll('.vv-grid-layout--item')).toHaveLength(2)

    wrapper.element.dispatchEvent(dragEvent('dragleave'))
    await nextTick()
    expect(wrapper.findAll('.vv-grid-layout--item')).toHaveLength(1)
    expect(wrapper.emitted('dropItem')).toBeUndefined()
    wrapper.unmount()
  })

  it('clears a dropping preview when the parent replaces modelValue', async () => {
    const wrapper = mount(GridLayout, {
      props: {
        modelValue: [],
        droppable: true,
        width: 300,
        cols: 3,
        rowHeight: 100,
        margin: [0, 0],
        containerPadding: [0, 0],
      },
    })
    Object.defineProperty(wrapper.element, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 }),
    })
    wrapper.element.dispatchEvent(dragEvent('dragover', 250, 150))
    await nextTick()
    expect(wrapper.findAll('.vv-grid-layout--item')).toHaveLength(1)

    await wrapper.setProps({ modelValue: [{ i: 'replacement', x: 0, y: 0, w: 1, h: 1 }] })
    wrapper.element.dispatchEvent(dragEvent('drop', 250, 150))
    await nextTick()

    expect(wrapper.emitted('dropItem')).toBeUndefined()
    wrapper.unmount()
  })

  it('commits a valid external drop and emits its final grid position', async () => {
    const wrapper = mount(GridLayout, {
      props: {
        modelValue: [],
        droppable: true,
        width: 300,
        cols: 3,
        rowHeight: 100,
        margin: [0, 0],
        containerPadding: [0, 0],
      },
    })

    Object.defineProperty(wrapper.element, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 }),
    })
    wrapper.element.dispatchEvent(dragEvent('dragover', 250, 150))
    await nextTick()
    wrapper.element.dispatchEvent(dragEvent('drop', 250, 150))
    await nextTick()

    expect(wrapper.emitted('dropItem')?.[0]?.[0]).toMatchObject({ x: 2, y: 2, w: 1, h: 1 })
    expect(wrapper.findAll('.vv-grid-layout--item')).toHaveLength(0)
    wrapper.unmount()
  })
})
