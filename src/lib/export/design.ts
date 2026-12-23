import { getColorById } from '@/lib/lego/colors'
import type { GridSummary } from '@/lib/compute/voxel-grid'
import type { PartListItem } from '@/types'

export function getDesignParts({ counts }: GridSummary): PartListItem[] {
  return Array.from(counts, ([colorId, quantity]) => ({
    partNum: '3024', partName: '1 x 1 Plate', colorId,
    colorName: getColorById(colorId)?.name ?? `Color ${colorId}`, quantity,
  })).sort((a, b) => b.quantity - a.quantity)
}
