# AGENTS.md

## Product

We are building a spatial shot tracker: a Figma-like infinite canvas for production tracking.

The foreground UI is freeform and creative.
The background data model is strict and hierarchical.

## Stack

- Bun
- TypeScript
- SolidJS
- Vite
- SQLite/Postgres later
- Yjs collaboration later
- Aquarium backend adapter later

## Core invariant

Never couple UI canvas state directly to backend production data.

Production hierarchy:

Project > Sequence > Shot > Task > Version/Publish

Canvas items may visually represent production entities, but visual layout and production data are separate systems.

## Commands

- Install: `bun install`
- Dev: `bun run dev`
- Typecheck: `bun run typecheck`
- Test: `bun test`
- Build: `bun run build`

## Coding rules

- Keep types explicit.
- Prefer small modules.
- keep function names descriptive and concise.
- Do not add large dependencies without explanation.
- UI components must not import Aquarium-specific code.
- Backend integrations must go through adapter interfaces.
- Add tests for hierarchy validation and data transforms.

## Agents location

Specialized agent instructions live in `.agents/`. Use the relevant file for the task: architect, frontend, collaboration, or aquarium.
