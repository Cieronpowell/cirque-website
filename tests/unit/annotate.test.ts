import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

const run = (...cmd: string[]) =>
  spawnSync('bash', ['scripts/ci/annotate.sh', 'Step', ...cmd], { encoding: 'utf8' })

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
})
