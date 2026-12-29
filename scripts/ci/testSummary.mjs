/**
 * Writes the test counts and coverage of a CI run as Markdown, for the run's page on GitHub.
 * Usage: node scripts/ci/testSummary.mjs <vitest.json> <coverage-summary.json> <playwright.json>...
 * A missing file (that job failed early) shows as "no results".
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** @typedef {{ file: string, passed: number, failed: number, skipped: number }} FileResult */

const readJson = (file) => (file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null)
const add = (results, key) => results.reduce((n, r) => n + r[key], 0)

/** @returns {FileResult[]} */
export function vitestFiles(report) {
  return (report?.testResults ?? []).map((f) => {
    const count = (...status) => f.assertionResults.filter((a) => status.includes(a.status)).length
    const failed = count('failed')
    return {
      file: f.name.replace(/^.*\/(?=tests\/)/, ''),
      passed: count('passed'),
      // A file that crashed before its first test still counts as a failure.
      failed: failed || (f.status === 'failed' ? 1 : 0),
      skipped: count('skipped', 'pending', 'todo'),
    }
  })
}

/** @returns {FileResult[]} */
export function playwrightFiles(report) {
  const tests = (suite) => [...(suite.specs ?? []).flatMap((s) => s.tests), ...(suite.suites ?? []).flatMap(tests)]
  return (report?.suites ?? []).map((suite) => {
    const all = tests(suite)
    const count = (...status) => all.filter((t) => status.includes(t.status)).length
    return { file: `tests/e2e/${suite.file}`, passed: count('expected', 'flaky'), failed: count('unexpected'), skipped: count('skipped') }
  })
}

/** Tests that only passed on a second try: worth fixing before they hide a real problem. */
export function flakyTests(report) {
  const walk = (suite) => [
    ...(suite.specs ?? []).filter((s) => s.tests.some((t) => t.status === 'flaky')).map((s) => s.title),
    ...(suite.suites ?? []).flatMap(walk),
  ]
  return (report?.suites ?? []).flatMap(walk)
}

export function summary({ vitest, coverage, playwright }) {
  const code = vitestFiles(vitest)
  const groups = [
    ['Unit', code.filter((f) => f.file.startsWith('tests/unit/'))],
    ['Integration', code.filter((f) => f.file.startsWith('tests/int/'))],
    ['End-to-end', playwrightFiles(playwright)],
  ]
  const out = ['## Tests', '', '| Tests | Passed | Failed | Skipped |', '| --- | ---: | ---: | ---: |']
  for (const [name, files] of groups)
    out.push(files.length ? `| ${name} | ${add(files, 'passed')} | ${add(files, 'failed')} | ${add(files, 'skipped')} |` : `| ${name} | no results | | |`)

  const flaky = flakyTests(playwright)
  if (flaky.length) out.push('', '**Passed only on a retry:**', ...flaky.map((t) => `- ${t}`))

  out.push('', '## Coverage', '')
  if (coverage) {
    const areas = new Map()
    for (const [file, c] of Object.entries(coverage)) {
      if (file === 'total') continue
      const [, area = 'other'] = path.dirname(file).match(/\/src\/((?:lib|components|collections|app)(?:\/[^/]+)?)/) ?? []
      const sum = areas.get(area) ?? { covered: 0, total: 0 }
      areas.set(area, { covered: sum.covered + c.lines.covered, total: sum.total + c.lines.total })
    }
    out.push(
      `**${coverage.total.lines.pct}%** of lines and **${coverage.total.branches.pct}%** of branches run in the unit and integration tests. End-to-end tests aren't measured, so pages (\`app\`) look lower than they are.`,
      '',
      '<details><summary>By area</summary>',
      '',
      '| Area | Lines covered |',
      '| --- | ---: |',
      ...[...areas].sort(([a], [b]) => a.localeCompare(b)).map(([area, s]) => `| ${area} | ${s.total ? Math.round((s.covered / s.total) * 100) : 100}% |`),
      '',
      '</details>',
    )
  } else out.push('No results.')

  out.push('', '<details><summary>Every test file</summary>', '', '| File | Tests |', '| --- | ---: |')
  for (const [, files] of groups)
    for (const f of [...files].sort((a, b) => a.file.localeCompare(b.file))) out.push(`| ${f.file} | ${f.passed + f.failed + f.skipped}${f.failed ? ' ❌' : ''} |`)
  return [...out, '', '</details>', ''].join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [vitest, coverage, ...e2e] = process.argv.slice(2).map(readJson)
  const playwright = { suites: e2e.flatMap((report) => report?.suites ?? []) }
  console.log(summary({ vitest, coverage, playwright }))
}
