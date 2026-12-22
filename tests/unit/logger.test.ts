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

  it('keeps the cause of an error, which is often the real failure', () => {
    const err = new Error('Query failed', { cause: new Error('too many SQL variables') })
    const line = JSON.parse(formatLogLine('error', { err }))
    expect(line.err).toMatchObject({ message: 'Query failed', cause: { message: 'too many SQL variables' } })
    expect(JSON.parse(formatLogLine('error', { err: new Error('plain') })).err).not.toHaveProperty('cause')
  })

  it('still logs when a value contains itself', () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    const err = Object.assign(new Error('nope'), { request: loop })
    const line = JSON.parse(formatLogLine('error', { err, loop, order: 7 }, 'refund failed'))
    expect(line).toMatchObject({ level: 'error', msg: 'refund failed', order: 7, err: { message: 'nope' } })

    const own = new Error('caused by itself')
    own.cause = own
    const { err: logged } = JSON.parse(formatLogLine('error', { err: own }))
    expect(logged).toMatchObject({ message: 'caused by itself', stack: expect.stringContaining('caused by itself') })
    expect(logged.cause.cause.cause.cause).toBe('[more causes]')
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
