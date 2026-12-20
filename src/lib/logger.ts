import type { PayloadLogger } from 'payload'

/** An Error's message and stack aren't enumerable, so JSON.stringify drops them. Spell them out. */
function serialize(value: unknown): unknown {
  if (value instanceof Error) {
    return { ...value, name: value.name, message: value.message, stack: value.stack }
  }
  return value
}

/** Builds one JSON log line, e.g. {"level":"error","err":{"name":...,"message":...},"msg":...}. */
export function formatLogLine(level: string, objOrMsg: object | string, msg?: string): string {
  if (typeof objOrMsg === 'string') return JSON.stringify({ level, msg: objOrMsg })
  const fields = Object.fromEntries(Object.entries(objOrMsg).map(([k, v]) => [k, serialize(v)]))
  const base = serialize(objOrMsg) as Record<string, unknown>
  return JSON.stringify({ level, ...base, ...fields, msg: msg ?? (objOrMsg as { msg?: string }).msg })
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
