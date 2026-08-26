// Card density rules for the page canvas (docs/10-sequence-pages.md).
//
// Reveal tiers used to decide which nesting depth existed at a zoom level.
// With pages there is no nesting: every card on a page is the same kind of
// thing, and zoom only decides how much one card says. Pure functions of
// scale and selection — no canvas or DOM state.

export type CardDensity = 'far' | 'default' | 'expanded'

// Below this a card is a poster: thumb, status colour, name.
export const farDensityThreshold = 0.45
// Past this every card opens up without being selected.
export const expandedDensityThreshold = 1.4

export function cardDensityFor(scale: number, isSelected: boolean): CardDensity {
  if (isSelected || scale > expandedDensityThreshold) {
    return 'expanded'
  }

  if (scale < farDensityThreshold) {
    return 'far'
  }

  return 'default'
}

// The in-page zoom preset `]` lands on when expanding into a selection.
export const expandedStepScale = 1.5
