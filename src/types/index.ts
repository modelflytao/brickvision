import type { VoxelGrid } from '@/lib/compute/voxel-grid'
// LEGO 颜色定义
export interface LegoColor {
  id: number
  name: string
  rgb: string
  hex: string
  isTrans: boolean
  isCommon: boolean // 是否为常用色
  ldrawCode?: number
}

// 零件清单项
export interface PartListItem {
  partNum: string
  partName: string
  colorId: number
  colorName: string
  quantity: number
  price?: number
  isAvailable?: boolean
  imageUrl?: string
}

// 马赛克项目
export interface MosaicProject {
  id: string
  name: string
  createdAt: Date
  updatedAt: Date

  // 原始图片
  originalImage: string // data URL；OBJ 项目允许空字符串
  sourceType?: 'image' | 'obj' | 'depth'

  // 马赛克配置
  width: number // studs
  height: number // studs
  colorMode: 'precise' | 'common'

  // 设计数据；尚未生成时为 null。二维马赛克只有一层且没有空格
  grid: VoxelGrid | null
  is3D: boolean // 是否为 3D 模式（单层的三维模型仍为 true）

  // 零件清单
  partsList: PartListItem[]

  // 预估价格
  estimatedPrice?: number
}

// 搭建步骤
export interface BuildStep {
  stepNumber: number
  totalSteps: number
  layerIndex?: number // 3D 模式下当前层级
  totalLayers?: number // 3D 模式下总层数
  parts: {
    partNum: string
    colorId: number
    positions: { x: number; y: number; z?: number }[]
  }[]
}

// 应用设置
export interface AppSettings {
  colorMode: 'precise' | 'common'
  defaultWidth: number
  defaultHeight: number
  showPriceEstimate: boolean
}
