import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/**
 * Single-line text that ellipsizes; hovering (or focusing) shows the full text, only when it was actually cut off.
 * One stable element whatever the state: swapping elements would leave the ResizeObserver on a detached node.
 */
export function Truncated({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  const ref = useRef<HTMLElement>(null) // Trigger types its ref as a button; it renders our <span>
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setCut(el.scrollWidth > el.clientWidth + 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [children])

  return (
    <Tooltip disabled={!cut}>
      <TooltipTrigger ref={ref as RefObject<HTMLButtonElement>} render={<span className={cn('block min-w-0 truncate', className)} />}>{children}</TooltipTrigger>
      <TooltipPopup className="max-w-sm whitespace-pre-wrap break-words">{title ?? children}</TooltipPopup>
    </Tooltip>
  )
}
