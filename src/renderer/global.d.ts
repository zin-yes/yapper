import type { YapperApi } from '../preload/index'

declare global {
  interface Window {
    yapper: YapperApi
  }
}

export {}
