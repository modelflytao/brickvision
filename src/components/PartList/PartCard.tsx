'use client'

import { getColorById } from '@/lib/lego/colors'
import type { PartListItem } from '@/types'

interface PartCardProps {
  part: PartListItem
}

export function PartCard({ part }: PartCardProps) {
  const color = getColorById(part.colorId)

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
      {/* 色块 */}
      <div
        className="h-10 w-10 shrink-0 rounded border border-border shadow-sm"
        style={{ backgroundColor: color?.hex ?? '#cccccc' }}
        aria-label={part.colorName}
      />

      {/* 信息 */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{part.colorName}</p>
        <p className="text-xs text-muted-foreground">
          {part.partName} · #{part.partNum}
        </p>
      </div>

      {/* 数量 */}
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{part.quantity.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground">个</p>
      </div>
    </div>
  )
}
