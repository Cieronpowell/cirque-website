import type { PayloadLogger } from 'payload'

/**
 * An Error's message, stack and cause aren't enumerable, so JSON.stringify drops them. Spell them
 * out. The cause matters most: Payload and the database often wrap the real failure in one.
 */
function serialize(value: unknown, depth = 0): unknown {
  if (value instanceof Error) {
    // Causes can be nested, or even point back at the same error, so stop after a few.
    const cause = value.cause === undefined ? {} : { cause: depth >= 3 ? '[more causes]' : serialize(value.cause, depth + 1) }
    return { ...value, name: value.name, message: value.message, stack: value.stack, ...cause }
  }
  return value
}

/** Logging must never throw. A value JSON can't hold (e.g. one that contains itself) is described instead. */
function toJson(line: Record<string, unknown>): string {
  try {
    return JSON.stringify(line)
  } catch {
    const safe = Object.entries(line).map(([k, v]) => {
      try {
        JSON.stringify(v)
        return [k, v]
      } catch {
        const message = (v as { message?: unknown } | null)?.message
        return [k, typeof message === 'string' ? { message, note: 'could not be logged in full' } : '[could not be logged]']
      }
    })
    return JSON.stringify(Object.fromEntries(safe))
  }
}

/** Builds one JSON log line, e.g. {"level":"error","err":{"name":...,"message":...},"msg":...}. */
export function formatLogLine(level: string, objOrMsg: object | string, msg?: string): string {
  if (typeof objOrMsg === 'string') return JSON.stringify({ level, msg: objOrMsg })
  const fields = Object.fromEntries(Object.entries(objOrMsg).map(([k, v]) => [k, serialize(v)]))
  // Only matters when the object is itself an Error; otherwise `fields` already has everything.
  const base = serialize(objOrMsg) as Record<string, unknown>
  return toJson({ level, ...base, ...fields, msg: msg ?? (objOrMsg as { msg?: string }).msg })
}

const log =
  (level: string, fn: typeof console.log) => (objOrMsg: object | string, msg?: string) =>
    fn(formatLogLine(level, objOrMsg, msg))

/** Payload logger for Workers: Workers logs read JSON lines best. */
export function createCloudflareLogger(level = 'info'): PayloadLogger {
  return {
    level,
    trace: log('trace', console.debug),
    debug: log('debug', console.debug),
    info: log('info', console.log),
    warn: log('warn', console.warn),
    error: log('error', console.error),
    fatal: log('fatal', console.error),
    silent: () => {},
  } as unknown as PayloadLogger
}
