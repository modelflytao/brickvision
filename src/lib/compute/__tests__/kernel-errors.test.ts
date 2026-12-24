import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { kernelErrorMessage } from '../kernel-errors'

/** The wording of every code, by its name in the kernel. */
const EXPECTED: Record<string, string> = {
  PixelBufferSize: '图像像素缓冲区尺寸无效',
  EmptyPalette: '调色板为空',
  NoValidDepth: '深度图没有有效深度：0 和透明像素均为空',
  NoSampledDepth: '当前采样尺寸没有有效深度，请增大尺寸或调整深度图',
  ImagePairMismatch: 'RGB 图与深度图必须具有相同尺寸和完整 RGBA 数据',
  ObjNoGeometry: 'OBJ 必须包含顶点和面',
  ObjVertexFormat: 'OBJ 顶点格式无效',
  ObjVertexNotFinite: 'OBJ 顶点必须是有限坐标',
  ObjWeight: 'OBJ 齐次坐标无效',
  ObjTooManyVertices: 'OBJ 顶点数量超过限制',
  ObjFaceCorners: 'OBJ 每个面须包含 3–256 个顶点',
  ObjIndexInvalid: 'OBJ 顶点索引无效',
  ObjIndexOutOfRange: 'OBJ 顶点索引越界',
  ObjTooManyFaces: 'OBJ 面数量超过限制',
  ObjTooManyTriangles: 'OBJ 三角面数量不能超过 20000',
  ObjRepeatedCorner: 'OBJ 面含重复顶点',
  ObjZeroExtentFace: 'OBJ 面退化',
  ObjDegenerateFace: 'OBJ 面退化或自相交',
  ObjNonPlanar: 'OBJ 多边形必须共面',
  ObjSelfIntersecting: 'OBJ 多边形自相交',
  ObjUntriangulable: 'OBJ 多边形无法三角化，请检查重复边或共线顶点',
  ObjDegenerateTriangle: 'OBJ 含退化三角面',
  ObjInvalidExtent: 'OBJ 实体尺寸无效',
  ObjDegenerateEdge: 'OBJ 含退化边',
  ObjNotManifold: 'OBJ 必须是封闭且面方向一致的流形实体',
  ObjZeroVolume: 'OBJ 实体体积为零或无效',
  ObjFlat: 'OBJ 实体的三个方向均须有非零尺寸',
  ObjUnpairedHits: 'OBJ 射线交点不成对，请检查自相交或非流形几何',
  ObjNothingSampled: '当前网格未采样到实体，请增大尺寸或检查模型',
  GridSize: '设计数据尺寸无效',
  UnmappedColor: '颜色缺少 LDraw 映射',
}
const codes = [...readFileSync('crates/brickvision-core/src/error.rs', 'utf8').matchAll(/^\s+(\w+) = (\d+),/gm)].map(([, name, code]) => ({ name, code: Number(code) }))

describe('kernel error wording', () => {
  it('covers exactly the codes defined by the kernel', () => {
    expect(codes.map(({ code }) => code)).toEqual(Array.from({ length: Object.keys(EXPECTED).length }, (_, index) => index + 1))
    expect(Object.fromEntries(codes.map(({ name, code }) => [name, kernelErrorMessage(code)]))).toEqual(EXPECTED)
  })

  it('falls back to a general message for unknown codes', () => {
    for (const code of [0, codes.length + 1, -1, 1.5, NaN]) expect(kernelErrorMessage(code)).toBe('3D 生成失败')
  })
})
