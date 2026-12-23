// Wording for the codes in crates/brickvision-core/src/error.rs, in code order starting at 1.
const MESSAGES = [
  '图像像素缓冲区尺寸无效',
  '调色板为空',
  '深度图没有有效深度：0 和透明像素均为空',
  '当前采样尺寸没有有效深度，请增大尺寸或调整深度图',
  'RGB 图与深度图必须具有相同尺寸和完整 RGBA 数据',
  'OBJ 必须包含顶点和面',
  'OBJ 顶点格式无效',
  'OBJ 顶点必须是有限坐标',
  'OBJ 齐次坐标无效',
  'OBJ 顶点数量超过限制',
  'OBJ 每个面须包含 3–256 个顶点',
  'OBJ 顶点索引无效',
  'OBJ 顶点索引越界',
  'OBJ 面数量超过限制',
  'OBJ 三角面数量不能超过 20000',
  'OBJ 面含重复顶点',
  'OBJ 面退化',
  'OBJ 面退化或自相交',
  'OBJ 多边形必须共面',
  'OBJ 多边形自相交',
  'OBJ 多边形无法三角化，请检查重复边或共线顶点',
  'OBJ 含退化三角面',
  'OBJ 实体尺寸无效',
  'OBJ 含退化边',
  'OBJ 必须是封闭且面方向一致的流形实体',
  'OBJ 实体体积为零或无效',
  'OBJ 实体的三个方向均须有非零尺寸',
  'OBJ 射线交点不成对，请检查自相交或非流形几何',
  '当前网格未采样到实体，请增大尺寸或检查模型',
  '设计数据尺寸无效',
  '颜色缺少 LDraw 映射',
] as const

export function kernelErrorMessage(code: number, fallback = '3D 生成失败'): string {
  return MESSAGES[code - 1] ?? fallback
}
