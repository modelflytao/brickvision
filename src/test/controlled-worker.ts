import { vi } from 'vitest'

/** A Worker whose replies are driven by the test. */
export class ControlledWorker {
  static instances: ControlledWorker[] = []
  static get last(): ControlledWorker { return ControlledWorker.instances[ControlledWorker.instances.length - 1] }
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: (() => void) | null = null
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() { ControlledWorker.instances.push(this) }
  reply(data: unknown) { this.onmessage?.(new MessageEvent('message', { data })) }
  complete(grid: unknown) { this.reply({ type: 'complete', result: { kind: 'grid', grid } }) }
  get sent(): string[] { return this.postMessage.mock.calls.map(([message]) => message.type) }
}
