import type { EntityType, ProductionEntity } from './entities'

// Names a newly created entity the way the show already names things, so a
// created frame reads like the ones around it instead of "Untitled".
//
// Every rule looks at the siblings first and falls back to the parent, because
// a shot's number comes from its sequence and a version's stem comes from its
// task.

interface NumberedName {
  prefix: string
  digits: number
  value: number
}

// Takes the LAST number in a name as the one that counts, with whatever
// precedes it as the prefix, and drops any descriptive tail:
//
//   "SH010_0020"          -> prefix "SH010_", 20
//   "SEQ 010 - Arrival"   -> prefix "SEQ ",   10
//   "anim_v006"           -> prefix "anim_v", 6
//
// The leading number in a shot name belongs to its sequence, which is why the
// last one is the one to continue.
function parseSeriesNumber(name: string): NumberedName | null {
  const matches = [...name.matchAll(/(\d+)/g)]
  const last = matches.at(-1)

  if (last === undefined || last.index === undefined) {
    return null
  }

  return {
    prefix: name.slice(0, last.index),
    digits: last[1].length,
    value: Number.parseInt(last[1], 10),
  }
}

function formatNumbered(name: NumberedName, value: number): string {
  return `${name.prefix}${String(value).padStart(name.digits, '0')}`
}

// Continues the sibling series: the highest number wins, so a gap in the
// middle is left alone rather than filled.
function nextInSeries(
  siblings: ProductionEntity[],
  step: number,
): string | null {
  const numbered = siblings
    .map((sibling) => parseSeriesNumber(sibling.name))
    .filter((parsed): parsed is NumberedName => parsed !== null)

  if (numbered.length === 0) {
    return null
  }

  let highest = numbered[0]
  for (const candidate of numbered) {
    if (candidate.value > highest.value) {
      highest = candidate
    }
  }

  return formatNumbered(highest, highest.value + step)
}

function firstNumberIn(name: string): string | null {
  return /(\d+)/.exec(name)?.[1] ?? null
}

// "Layout" -> "layout", "Matte Painting" -> "matte_painting"
function toStem(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function uniqueName(base: string, siblings: ProductionEntity[]): string {
  const taken = new Set(siblings.map((sibling) => sibling.name))

  if (!taken.has(base)) {
    return base
  }

  let suffix = 2
  while (taken.has(`${base} ${suffix}`)) {
    suffix += 1
  }
  return `${base} ${suffix}`
}

export function nextEntityName(
  type: EntityType,
  siblings: ProductionEntity[],
  parent: ProductionEntity | null,
): string {
  if (type === 'sequence') {
    // Sequences climb in tens, leaving room to insert between them later.
    return nextInSeries(siblings, 10) ?? 'SEQ 010'
  }

  if (type === 'shot') {
    const continued = nextInSeries(siblings, 10)
    if (continued !== null) {
      return continued
    }

    // First shot in a sequence takes the sequence's number: SEQ 030 -> SH030_0010.
    const sequenceNumber =
      parent === null ? null : firstNumberIn(parent.name)
    return sequenceNumber === null ? 'SH_0010' : `SH${sequenceNumber}_0010`
  }

  if (type === 'version') {
    const continued = nextInSeries(siblings, 1)
    if (continued !== null) {
      return continued
    }

    // First version of a task takes the task's name as its stem.
    const stem = parent === null ? 'version' : toStem(parent.name)
    return `${stem}_v001`
  }

  if (type === 'task') {
    return uniqueName('New Task', siblings)
  }

  return uniqueName('New Project', siblings)
}
