import { test as base, expect } from '@playwright/test'

export const test = base.extend<{ checkedPageErrors: void }>({
  checkedPageErrors: [async ({ page }, use, testInfo) => {
    const errors: string[] = []
    const graphicsUnavailable: string[] = []
    const consoleErrors: string[] = []
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
    page.on('pageerror', error => {
      if (/^(Error creating WebGL context|Could not create a WebGL context|WebGL not supported|Error: Error creating WebGL context)/i.test(error.message)) graphicsUnavailable.push(error.message)
      else errors.push(`${error.name}: ${error.message}`)
    })
    await use()
    if (consoleErrors.length) await testInfo.attach('browser-console-errors.txt', { body: consoleErrors.join('\n'), contentType: 'text/plain' })
    if (graphicsUnavailable.length) {
      testInfo.annotations.push({ type: 'graphics-environment', description: graphicsUnavailable.join('\n') })
    }
    expect(errors, 'unexpected uncaught browser errors').toEqual([])
    expect(consoleErrors.filter(message => !/Error creating WebGL context|Could not create a WebGL context|WebGL not supported/i.test(message)), 'unexpected browser console errors').toEqual([])
  }, { auto: true }],
})

export { expect } from '@playwright/test'
