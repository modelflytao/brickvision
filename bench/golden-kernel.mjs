// Runs the golden inputs through the job executor used by the worker. The caller initializes the kernel first.
import { executeJob } from '@/lib/compute/execute-job'
import { packPalette } from '@/lib/compute/palette'

const bytes = data => new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
const run = job => executeJob(job, () => {}).grid

export const kernelAdapter = {
  match: (data, width, height, mode) => run({ kind: 'match', rgba: bytes(data), width, height, ...packPalette(mode) }),
  obj: (content, width, depth, maxLayers, colorId) => run({ kind: 'obj', content, width, depth, maxLayers, colorId }),
}
