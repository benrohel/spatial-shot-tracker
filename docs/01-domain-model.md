# Domain Model

## Production hierarchy

Project
Sequence
Shot
Task
Version
Publish

## Entity types

- project
- sequence
- shot
- task
- version
- publish
- asset
- review

## Canvas artifacts

- frame
- note
- image
- arrow
- group
- comment

Production entities are authoritative data.
Canvas artifacts are visual/spatial data.

## Collaboration data

Comment threads and presence are a third layer, separate from both:

- threads reference `entityId` but never extend `ProductionEntity`
- presence is ephemeral and never persisted or undoable

See `docs/05-comments-and-presence.md`.
