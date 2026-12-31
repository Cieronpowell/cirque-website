export type Print = { id: number; url: string }

const TILTS = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2']

/** Developed photos as a scatter of prints. `save` adds a link to keep each one. */
export function Prints({ prints, label, save = false }: { prints: Print[]; label: string; save?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3" data-testid="prints">
      {prints.map(({ id, url }, i) => (
        <li key={id} className={`${TILTS[i % TILTS.length]} bg-[#f1ead9] p-2 text-center text-stub-ink shadow-xl`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${label}, ${i + 1} of ${prints.length}`} width={1080} height={1440} loading="lazy" decoding="async" className="h-auto w-full" />
          {save ? (
            <a href={url} download={`the-cirque-${i + 1}.jpg`} className="inline-block py-2 text-sm underline">
              Save<span className="sr-only"> photo {i + 1}</span>
            </a>
          ) : (
            <span aria-hidden className="block h-4" />
          )}
        </li>
      ))}
    </ul>
  )
}
