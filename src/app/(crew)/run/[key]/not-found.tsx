/** A crew link that was switched off, replaced or copied wrong. */
export default function LinkGone() {
  return (
    <div className="mx-auto max-w-xl px-4 pt-16">
      <h1 className="text-3xl font-bold">This link isn’t working</h1>
      <p className="mt-2 text-lg text-neutral-300">It may have been replaced. Ask the Cirque team for the latest run sheet.</p>
    </div>
  )
}
