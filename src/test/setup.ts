import '@testing-library/jest-dom/vitest'

// jsdom has no layout engine; Radix only needs observation lifecycle in unit tests.
globalThis.ResizeObserver = class implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
