'use client'

import { Button } from '@/components/ui/button'
import { Home, Layers, ZoomIn, ZoomOut } from 'lucide-react'

interface ViewerControlsProps {
  onResetCamera: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  showGrid: boolean
  onToggleGrid: () => void
}

export function ViewerControls({
  onResetCamera,
  onZoomIn,
  onZoomOut,
  showGrid,
  onToggleGrid,
}: ViewerControlsProps) {
  return (
    <div className="absolute top-4 right-4 flex flex-col gap-2 bg-background/80 backdrop-blur-sm rounded-lg p-2 border border-border">
      {/* 视角控制 */}
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={onResetCamera} title="重置视角" aria-label="重置视角">
          <Home className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onZoomIn} title="放大" aria-label="放大">
          <ZoomIn className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onZoomOut} title="缩小" aria-label="缩小">
          <ZoomOut className="w-4 h-4" />
        </Button>
      </div>

      {/* 显示选项 */}
      <div className="border-t border-border pt-2">
        <Button
          variant={showGrid ? 'secondary' : 'ghost'}
          size="sm"
          className="w-full justify-start"
          onClick={onToggleGrid}
        >
          <Layers className="w-4 h-4 mr-2" />
          {showGrid ? '隐藏网格' : '显示网格'}
        </Button>
      </div>
    </div>
  )
}
