/**
 * Runs `work` for every item, at most `limit` at a time. If one fails, no new items are started,
 * the ones already running are left to finish, and then the first error is thrown.
 */
export async function inParallel<T>(items: readonly T[], work: (item: T) => Promise<unknown>, limit = 8): Promise<void> {
  // One shared iterator: every worker takes its next item from it, so no item is done twice.
  const queue = items.values()
  const errors: unknown[] = []
  const worker = async () => {
    for (const item of queue) {
      try {
        await work(item)
      } catch (err) {
        errors.push(err)
      }
      if (errors.length) return
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  if (errors.length) throw errors[0]
}
