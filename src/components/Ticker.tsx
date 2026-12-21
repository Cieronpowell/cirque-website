import { MotionToggle } from './MotionToggle'

/**
 * Red scrolling news band (design 1b). The items are printed twice so the loop is seamless;
 * the second copy is hidden from screen readers, and the list stays readable when motion is
 * reduced (the animation simply stops).
 */
export function Ticker({ items, label = 'News' }: { items: string[]; label?: string }) {
  if (!items.length) return null
  const row = (hidden: boolean) =>
    items.map((t, i) => (
      <li key={`${hidden ? 'b' : 'a'}${i}`} aria-hidden={hidden || undefined} className="shrink-0">
        ✦ {t}
      </li>
    ))
  return (
    <section aria-label={label} className="relative z-10 overflow-hidden border-y-2 border-circus bg-oxblood py-2.5 md:py-3.5">
      <ul className="animate-ticker tracked flex w-max gap-12 whitespace-nowrap text-sm font-bold text-cream md:text-base">
        {row(false)}
        {row(true)}
      </ul>
      <MotionToggle className="absolute inset-y-0 right-0 bg-oxblood px-3 font-bold text-cream underline" />
    </section>
  )
}
