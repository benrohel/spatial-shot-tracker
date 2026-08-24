// Typing in a field must never reach the canvas shortcuts.
export function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

// Space activates a focused button or frame, so the hand-tool hold must not
// swallow it there.
export function isFocusableChrome(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('button, [tabindex], a[href]') !== null
  )
}
