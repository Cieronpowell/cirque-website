import { describe, expect, it } from 'vitest'

import { flakyTests, playwrightFiles, summary, vitestFiles } from '../../scripts/ci/testSummary.mjs'

const vitest = {
  testResults: [
    { name: '/home/runner/work/x/tests/unit/a.test.ts', status: 'failed', assertionResults: [{ status: 'passed' }, { status: 'failed' }, { status: 'skipped' }] },
    { name: '/home/runner/work/x/tests/int/b.int.spec.ts', status: 'passed', assertionResults: [{ status: 'passed' }] },
  ],
}
const lines = (covered: number, total: number) => ({ lines: { covered, total, pct: (covered / total) * 100 }, branches: { pct: 40 } })
const coverage = { total: lines(3, 4), '/x/src/lib/ticketing/a.ts': lines(1, 2), '/x/src/lib/ticketing/b.ts': lines(2, 2) }
const spec = (title: string, status: string) => ({ title, tests: [{ status }] })
const playwright = {
  suites: [{ file: 'tickets.e2e.spec.ts', specs: [spec('one', 'expected')], suites: [{ specs: [spec('two', 'unexpected'), spec('wobbly', 'flaky')] }] }],
}

describe('the test summary on a CI run', () => {
  it('counts tests per file, however they are nested', () => {
    expect(vitestFiles(vitest)[0]).toEqual({ file: 'tests/unit/a.test.ts', passed: 1, failed: 1, skipped: 1 })
    expect(playwrightFiles(playwright)).toEqual([{ file: 'tests/e2e/tickets.e2e.spec.ts', passed: 2, failed: 1, skipped: 0 }])
  })

  it('counts a file that crashed before its first test as a failure', () => {
    expect(vitestFiles({ testResults: [{ name: '/x/tests/unit/c.test.ts', status: 'failed', assertionResults: [] }] })[0].failed).toBe(1)
  })

  it('shows the counts, the coverage by area, and tests that needed a retry', () => {
    const text = summary({ vitest, coverage, playwright })
    expect(text).toContain('| Unit | 1 | 1 | 1 |')
    expect(text).toContain('| Integration | 1 | 0 | 0 |')
    expect(text).toContain('| End-to-end | 2 | 1 | 0 |')
    expect(text).toContain('**75%** of lines and **40%** of branches')
    expect(text).toContain('| lib/ticketing | 75% |')
    expect(text).toContain('- wobbly')
    expect(flakyTests(playwright)).toEqual(['wobbly'])
  })

  it('says so when a job left no results, rather than showing zeros', () => {
    const text = summary({ vitest: null, coverage: null, playwright: null })
    expect(text).toContain('| End-to-end | no results | | |')
    expect(text).toContain('No results.')
  })
})
