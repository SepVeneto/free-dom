import './style/index.scss'
// import { FreeDom } from './components/freeDom'
import { FreeDomWrap } from './components/freeDomWrap'
import _GridLayout from './components/gridLayout'
import _FreeDom from './components/freeDom'
import _FreeDomCore from './components/freeDomCore'
import _ResizeDomCore from './components/resizeDomCore'

// export const freeDom = FreeDom
export const FreeScene = FreeDomWrap
export const GridLayout = _GridLayout
export const FreeDom = _FreeDom
export const FreeDomCore = _FreeDomCore
export const ResizeDomCore = _ResizeDomCore

export * from './components/gridLayout'
