import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const script = path.resolve(__dirname, '../../scripts/ci/annotate.sh')
const run = (...cmd: string[]) =>
  spawnSync('bash', [script, 'Step', ...cmd], {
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

  it('works with a command whose stdout goes to a file (as in the deploy workflow)', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'annotate-'))
    const out = path.join(dir, 'target.env')
    const ok = run('bash', '-c', `echo SITE=dev > ${out}`)
    expect(ok.status).toBe(0)
    expect(readFileSync(out, 'utf8')).toBe('SITE=dev\n')

    const bad = run('bash', '-c', `echo SITE=x > ${out}; echo "Branch x does not deploy" >&2; exit 1`)
    expect(bad.status).toBe(1)
    expect(bad.stdout).toContain('::error title=Step failed::Branch x does not deploy%0A')
  })

  it('leaves no temporary log behind, whether the command works, fails or the script is stopped', () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'annotate-tmp-'))
    const runIn = (cmd: string) =>
      spawnSync('bash', [script, 'Step', 'bash', '-c', cmd], { env: { ...process.env, TMPDIR: tmp } })
    expect(runIn('echo fine').status).toBe(0)
    expect(runIn('exit 3').status).toBe(3)
    expect(readdirSync(tmp)).toEqual([])

    // $PPID is the script's own shell, so this stops the script part way, like a cancelled job.
    expect(runIn(`ls "${tmp}"; kill -TERM $PPID; sleep 0.2`).signal).toBe('SIGTERM')
    expect(readdirSync(tmp)).toEqual([])
  })
})
