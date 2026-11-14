'use client'

import { useMemo, useState } from 'react'
import { PartCard } from './PartCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import type { PartListItem } from '@/types'

interface PartListProps {
  parts: PartListItem[]
}

export function PartList({ parts }: PartListProps) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    if (!search.trim()) return parts
    const q = search.toLowerCase()
    return parts.filter(
      (p) =>
        p.colorName.toLowerCase().includes(q) ||
        p.partNum.includes(q) ||
        p.partName.toLowerCase().includes(q)
    )
  }, [parts, search])

  const totalStuds = useMemo(
    () => parts.reduce((sum, p) => sum + p.quantity, 0),
    [parts]
  )

  if (parts.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>零件清单</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-32 items-center justify-center rounded-lg bg-muted">
            <p className="text-muted-foreground">生成马赛克后查看零件清单</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          零件清单
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {parts.length} 种颜色 · 共 {totalStuds.toLocaleString()} 个
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 搜索框 */}
        <Input
          placeholder="搜索颜色或零件..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {/* 零件列表 */}
        <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              未找到匹配的零件
            </p>
          ) : (
            filtered.map((part) => (
              <PartCard key={`${part.partNum}-${part.colorId}`} part={part} />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  )
}
