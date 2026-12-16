import { useMemo } from 'react'
import { Avatar as DiceAvatar, Style } from '@dicebear/core'
import gaze from '@dicebear/styles/gaze.json'
import { cn } from '@/lib/utils'

const style = new Style(gaze)

/**
 * DiceBear "Gaze" avatar rendered locally (no request to a third party).
 * Seeded by the user's id: looks random, but each person always gets the same one.
 * Animated (blink, look, hop); the SVG itself pauses for prefers-reduced-motion. Seeded delay keeps neighbours out of step.
 */
export function UserAvatar({ seed, name, className }: { seed: string; name: string; className?: string }) {
  const src = useMemo(() => `data:image/svg+xml;utf8,${encodeURIComponent(new DiceAvatar(style, { seed, animation: true, animationDelay: [-6, 0] }).toString())}`, [seed])
  return <img src={src} alt={name} title={name} className={cn('size-8 shrink-0 rounded-lg bg-muted', className)} />
}
