/** Wavy torn-paper edge where a dark section meets the cream paper below it. */
export function Scallop() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 40"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 z-20 h-8 w-full text-paper"
    >
      <path
        fill="#b3121e"
        d="M0 14 Q 25 0 50 14 T 100 14 T 150 14 T 200 14 T 250 14 T 300 14 T 350 14 T 400 14 T 450 14 T 500 14 T 550 14 T 600 14 T 650 14 T 700 14 T 750 14 T 800 14 T 850 14 T 900 14 T 950 14 T 1000 14 T 1050 14 T 1100 14 T 1150 14 T 1200 14 V40 H0Z"
      />
      <path
        fill="currentColor"
        d="M0 22 Q 25 8 50 22 T 100 22 T 150 22 T 200 22 T 250 22 T 300 22 T 350 22 T 400 22 T 450 22 T 500 22 T 550 22 T 600 22 T 650 22 T 700 22 T 750 22 T 800 22 T 850 22 T 900 22 T 950 22 T 1000 22 T 1050 22 T 1100 22 T 1150 22 T 1200 22 V40 H0Z"
      />
    </svg>
  )
}
