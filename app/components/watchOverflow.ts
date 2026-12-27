/**
 * A ref callback for the horizontally scrolling box around a wide table. While
 * columns are hidden to the right it marks the parent `.scroll-cue` element,
 * which shades that edge, and it makes the box focusable so it can be scrolled
 * from the keyboard. Mark first-column cells `sticky-cell` to keep the row names
 * on screen.
 */
export function watchOverflow(box: HTMLDivElement | null): void {
  if (!box) return

  const update = () => {
    const overflows = box.scrollWidth > box.clientWidth + 1
    const moreRight = box.scrollLeft + box.clientWidth < box.scrollWidth - 1
    box.parentElement?.setAttribute('data-more', String(moreRight))
    if (overflows) box.tabIndex = 0
    else box.removeAttribute('tabindex')
  }

  box.onscroll = update
  update()
  if (typeof ResizeObserver === 'undefined') return
  // Also fires when a hidden tab pane is shown again.
  const observer = new ResizeObserver(update)
  observer.observe(box)
  if (box.firstElementChild) observer.observe(box.firstElementChild)
}
