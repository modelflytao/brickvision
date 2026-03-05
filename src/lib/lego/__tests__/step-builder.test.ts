// src/lib/lego/__tests__/step-builder.test.ts
import { describe, it, expect } from 'vitest'
import { generateBuildSteps } from '../step-builder'

describe('generateBuildSteps', () => {
  it('generates steps for a 2x2 matrix', () => {
    const matrix = [[0, 15], [4, 1]]
    const steps = generateBuildSteps(matrix)
    expect(steps.length).toBeGreaterThan(0)
    expect(steps[0].stepNumber).toBe(1)
  })

  it('covers all cells', () => {
    const matrix = [[0, 15, 4], [1, 2, 3]]
    const steps = generateBuildSteps(matrix)
    const totalParts = steps.reduce((sum, s) =>
      sum + s.parts.reduce((ps, p) => ps + p.positions.length, 0), 0
    )
    expect(totalParts).toBe(6) // 3x2
  })

  it('each step has correct totalSteps', () => {
    const matrix = [[0, 15], [4, 1]]
    const steps = generateBuildSteps(matrix)
    const total = steps.length
    for (const step of steps) {
      expect(step.totalSteps).toBe(total)
    }
  })

  it('groups by color in each step', () => {
    const matrix = [[0, 0, 15], [15, 4, 4]]
    const steps = generateBuildSteps(matrix, 6) // partsPerStep=6, should be 1 step
    expect(steps.length).toBe(1)
    expect(steps[0].parts.length).toBe(3) // 3 colors: 0, 15, 4
  })

  it('handles empty matrix', () => {
    const matrix: number[][] = []
    const steps = generateBuildSteps(matrix)
    expect(steps.length).toBe(0)
  })

  it('handles single cell matrix', () => {
    const matrix = [[5]]
    const steps = generateBuildSteps(matrix)
    expect(steps.length).toBe(1)
    expect(steps[0].parts.length).toBe(1)
    expect(steps[0].parts[0].colorId).toBe(5)
    expect(steps[0].parts[0].positions.length).toBe(1)
  })

  it('splits into multiple steps when exceeding partsPerStep', () => {
    const matrix = [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0]
    ] // 10 cells
    const steps = generateBuildSteps(matrix, 4) // partsPerStep=4
    expect(steps.length).toBeGreaterThan(1)
  })
})
