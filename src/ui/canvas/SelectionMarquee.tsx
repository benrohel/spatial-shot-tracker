import type { Rect } from '../../canvas/canvas-geometry'

// The marquee lives in the (scaled) world layer, so the border width is
// divided by the scale to stay 1px on screen.
export function SelectionMarquee(props: { rect: Rect; scale: number }) {
  return (
    <div
      class="selection-marquee"
      aria-hidden="true"
      style={{
        left: `${props.rect.x}px`,
        top: `${props.rect.y}px`,
        width: `${props.rect.width}px`,
        height: `${props.rect.height}px`,
        'border-width': `${1 / props.scale}px`,
      }}
    />
  )
}
