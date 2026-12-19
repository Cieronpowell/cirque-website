import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const run = (...cmd: string[]) =>
  spawnSync('bash', [path.resolve(__dirname, '../../scripts/ci/annotate.sh'), 'Step', ...cmd], {
    encoding: 'utf8',
  })

describe('scripts/ci/annotate.sh', () => {
  it('passes output through and adds nothing when the command succeeds', () => {
    const r = run('bash', '-c', 'echo fine')
    expect(r.status).toBe(0)
    expect(r.stdout).toBe('fine\n')
  })

  it('keeps the exit code and repeats the error as a GitHub annotation', () => {
    const r = run('bash', '-c', 'echo "\x1b[31mboom\x1b[0m"; echo "100% broken"; exit 7')
    expect(r.status).toBe(7)
    expect(r.stdout).toContain('::error title=Step failed::boom%0A100%25 broken%0A')
  })
  it('keeps only the last 25 lines in the annotation', () => {
    const r = run('bash', '-c', 'for i in $(seq 1 30); do echo "line$i"; done; exit 1')
    const annotation = r.stdout.split('\n').find((l) => l.startsWith('::error'))!
    expect(annotation).not.toContain('line5%0A')
    expect(annotation).toContain('line6%0A')
    expect(annotation).toContain('line30%0A')
  })
})
