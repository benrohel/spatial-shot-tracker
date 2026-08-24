import { For, Show } from 'solid-js'
import { isCanvasToolEnabled } from '../flags'
import type { EntityType } from '../../domain/entities'
import type { CanvasToolDefinition, CanvasToolId, ToolState } from './canvas-tools'
import { canvasTools } from './canvas-tools'

interface CanvasToolbarProps {
  toolState: ToolState
  activeTool: CanvasToolId
  scale: number
  tierLabel: string
  // What the frame tool would create where the pointer is; null where nothing
  // may be created.
  creationType: EntityType | null
  onChooseTool: (id: CanvasToolId, options?: { locked?: boolean }) => void
  onZoomBy: (multiplier: number) => void
  onStepTier: (direction: 1 | -1) => void
}

// Tools render in their declared order, with a divider where the group changes.
function isGroupStart(tool: CanvasToolDefinition, index: number): boolean {
  return index > 0 && canvasTools[index - 1].group !== tool.group
}

export function CanvasToolbar(props: CanvasToolbarProps) {
  return (
    <div class="canvas-tools" role="toolbar" aria-label="Canvas tools">
      <For each={canvasTools}>
        {(tool, index) => {
          const enabled = isCanvasToolEnabled(tool.id)
          const isActive = () => props.activeTool === tool.id
          // The frame tool is context-typed, so it says what it will make.
          const label = () =>
            tool.id === 'frame' && isActive() && props.creationType !== null
              ? props.creationType
              : tool.label
          const isLocked = () =>
            props.toolState.selected === tool.id && props.toolState.locked

          return (
            <>
              <Show when={isGroupStart(tool, index())}>
                <span class="canvas-tools__divider" aria-hidden="true" />
              </Show>
              <button
                type="button"
                class="canvas-tools__button"
                classList={{
                  'canvas-tools__button--active': isActive(),
                  'canvas-tools__button--blocked':
                    isActive() && tool.id === 'frame' && props.creationType === null,
                  'canvas-tools__button--locked': isLocked(),
                }}
                disabled={!enabled}
                aria-pressed={isActive()}
                aria-label={tool.label}
                aria-keyshortcuts={tool.shortcut}
                title={
                  enabled
                    ? `${tool.label} — ${tool.shortcut} · ${tool.hint}`
                    : `${tool.label} — not wired up yet`
                }
                onClick={() => props.onChooseTool(tool.id)}
                onDblClick={() => props.onChooseTool(tool.id, { locked: true })}
              >
                <span class="canvas-tools__glyph" aria-hidden="true">
                  {tool.glyph}
                </span>
                <span class="canvas-tools__label">{label()}</span>
              </button>
            </>
          )
        }}
      </For>

      <span class="canvas-tools__divider" aria-hidden="true" />

      <div class="canvas-tools__zoom">
        <button
          type="button"
          class="canvas-tools__step"
          aria-label="Step out one tier"
          aria-keyshortcuts="["
          title="Step out one tier — ["
          onClick={() => props.onStepTier(-1)}
        >
          [
        </button>
        <button
          type="button"
          class="canvas-tools__step"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => props.onZoomBy(0.85)}
        >
          −
        </button>
        <span class="canvas-tools__readout">
          <span class="canvas-tools__tier">{props.tierLabel}</span>
          <span class="canvas-tools__scale">
            {Math.round(props.scale * 100)}%
          </span>
        </span>
        <button
          type="button"
          class="canvas-tools__step"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => props.onZoomBy(1.18)}
        >
          +
        </button>
        <button
          type="button"
          class="canvas-tools__step"
          aria-label="Step in one tier"
          aria-keyshortcuts="]"
          title="Step in one tier — ]"
          onClick={() => props.onStepTier(1)}
        >
          ]
        </button>
      </div>
    </div>
  )
}
