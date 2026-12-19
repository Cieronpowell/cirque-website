import { describe, expect, it, vi } from 'vitest'

import { createCloudflareLogger, formatLogLine } from '@/lib/logger'

describe('Cloudflare logger', () => {
  it('keeps an error\'s name, message and stack (they are not enumerable)', () => {
    const err = new Error('PBKDF2 iterations not supported')
    err.name = 'InvalidConfiguration'
    const line = JSON.parse(formatLogLine('error', { err }, 'signup failed'))
    expect(line).toMatchObject({
      level: 'error',
      msg: 'signup failed',
      err: { name: 'InvalidConfiguration', message: 'PBKDF2 iterations not supported' },
    })
    expect(line.err.stack).toContain('PBKDF2 iterations not supported')
  })

  it('keeps extra enumerable fields on errors, such as status', () => {
    const err = Object.assign(new Error('nope'), { status: 500 })
    expect(JSON.parse(formatLogLine('error', { err })).err).toMatchObject({ message: 'nope', status: 500 })
  })

  it('logs a bare Error passed as the object', () => {
    const line = JSON.parse(formatLogLine('error', new Error('bare')))
    expect(line).toMatchObject({ level: 'error', message: 'bare' })
  })

  it('logs plain strings and objects as JSON lines', () => {
    expect(JSON.parse(formatLogLine('info', 'hello'))).toEqual({ level: 'info', msg: 'hello' })
    expect(JSON.parse(formatLogLine('warn', { msg: 'm', n: 1 }))).toEqual({ level: 'warn', msg: 'm', n: 1 })
  })

  it('sends errors to console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    createCloudflareLogger().error({ err: new Error('x') }, 'boom')
    expect(JSON.parse(spy.mock.calls[0][0] as string)).toMatchObject({ msg: 'boom', err: { message: 'x' } })
    spy.mockRestore()
  })
})
