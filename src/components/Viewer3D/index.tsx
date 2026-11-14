'use client'

import { Component, Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Scene, type SceneHandle } from './Scene'
import { MosaicMesh } from './MosaicMesh'
import { ViewerControls } from './ViewerControls'
import { LEGO_UNITS } from '@/lib/lego/geometry'
import { Button } from '@/components/ui/button'

interface Viewer3DProps {
  mosaicData: number[][] | null
  layers?: number[][][] | null // 3D 层级数据
  width: number
  height: number
}

function LoadingFallback() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-background/80">
      <div className="flex flex-col items-center gap-2">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">加载 3D 场景...</p>
      </div>
    </div>
  )
}

function ViewerFailure({ onRetry }: { onRetry: () => void }) {
  return <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
    <p>3D 预览暂不可用。请检查浏览器图形加速后重试。</p>
    <Button onClick={onRetry} variant="outline">重试 3D</Button>
  </div>
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function Viewer3D({ mosaicData, layers, width, height }: Viewer3DProps) {
  const sceneRef = useRef<SceneHandle>(null)
  const [showGrid, setShowGrid] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [contextLost, setContextLost] = useState(false)
  const bounds = useMemo(() => ({ width, depth: height, height: (layers?.length || 1) * LEGO_UNITS.PLATE_HEIGHT + LEGO_UNITS.STUD_HEIGHT }), [width, height, layers?.length])
  const handleContextLost = useCallback(() => setContextLost(true), [])
  const handleRetry = useCallback(() => { setContextLost(false); setAttempt(value => value + 1) }, [])

  const handleResetCamera = useCallback(() => sceneRef.current?.resetCamera(), [])
  const handleZoomIn = useCallback(() => sceneRef.current?.zoomIn(), [])
  const handleZoomOut = useCallback(() => sceneRef.current?.zoomOut(), [])

  if (!mosaicData || mosaicData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>3D 预览</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-64 bg-muted rounded-lg">
            <p className="text-muted-foreground">生成马赛克后可查看 3D 预览</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>3D 预览 {layers && layers.length > 1 ? `(${layers.length} 层)` : ''}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="relative w-full h-[500px] rounded-lg overflow-hidden">
          <SceneBoundary key={attempt} fallback={<ViewerFailure onRetry={handleRetry} />}>
          {contextLost ? <ViewerFailure onRetry={handleRetry} /> : <Suspense fallback={<LoadingFallback />}>
            <Scene ref={sceneRef} showGrid={showGrid} bounds={bounds} onContextLost={handleContextLost}>
              <MosaicMesh
                mosaicData={mosaicData}
                layers={layers || undefined}
                width={width}
                height={height}
              />
            </Scene>
          </Suspense>}
          </SceneBoundary>

          <ViewerControls
            onResetCamera={handleResetCamera}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((g) => !g)}
          />
        </div>
        <p className="text-center text-sm text-muted-foreground mt-4">
          鼠标拖拽旋转 · 滚轮缩放 · 右键平移
        </p>
      </CardContent>
    </Card>
  )
}

export { Scene } from './Scene'
export { MosaicMesh } from './MosaicMesh'
export { ViewerControls } from './ViewerControls'
