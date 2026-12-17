import { cn } from '@/lib/utils'

// Torii mark, traced from the brand logo (400×400 artboard): orange gate, white pillar, orange spark.
function Mark({ withWord = false }: { withWord?: boolean }) {
  return (
    <svg viewBox={withWord ? '64 70 272 280' : '64 70 272 254'} className="size-full" aria-hidden>
      <path d="M94 302V99h214v203h-16V115H110v187Z" fill="#F05E22" />
      <rect x="193" y="164" width="16" height="136" fill="#fff" />
      <g stroke="#F05E22" strokeWidth="3" strokeLinecap="round">
        <path d="M201 128v26M188 141h26M191.8 131.8l18.4 18.4M191.8 150.2l18.4-18.4" />
      </g>
      {withWord && (
        <text x="201" y="336" textAnchor="middle" fill="#fff" fontSize="22" letterSpacing="21" fontFamily="var(--font-sans)" fontWeight="500">
          TORII
        </text>
      )}
    </svg>
  )
}

/** Brand tile: always black with the orange/white mark, in both themes, as in the logo. */
export function Logo({ className, withWord }: { className?: string; withWord?: boolean }) {
  return (
    <span className={cn('inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black p-1', className)} role="img" aria-label="ToriiMinds">
      <Mark withWord={withWord} />
    </span>
  )
}
