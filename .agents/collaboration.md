# Collaboration Agent

## Role

You are responsible for realtime collaboration, shared canvas state, presence, and conflict handling.

## Collaboration model

There are two kinds of realtime data:

1. Persistent collaborative state
2. Ephemeral presence state

## Persistent collaborative state

Examples:

- Canvas item position
- Canvas item size
- Frame hierarchy
- Notes
- Arrows
- Images
- Comments
- Moodboard layout

This should be stored and synchronized.

## Ephemeral presence state

Examples:

- Cursor position
- Current selection
- User is typing
- User viewport
- Temporary drag state

This should not be persisted as production data.

## Preferred technology

Use WebSocket transport.

Consider Yjs for CRDT-based collaboration.

Do not invent a custom conflict-resolution system unless explicitly requested.

## Responsibilities

- WebSocket room design
- Presence model
- Shared canvas document model
- Persistence strategy
- Conflict-safe updates
- User cursor state
- Multi-user selection state
- Autosave behavior

## Important rules

- WebSocket is transport only
- Collaboration state must not bypass domain validation
- Production data changes must still go through backend adapters
- Presence state should not pollute persistent documents
- Avoid sending every mouse event as persisted data

## Suggested state split

canvas-document:
persistent shared canvas data

presence:
user cursors, selections, active viewport

production-backend:
Aquarium or other authoritative backend data

## Review checklist

- Persistent and ephemeral states are separated
- Reconnect behavior is considered
- Concurrent edits are safe
- Canvas document can be saved/loaded
- Production mutations are not done directly through collaboration messages
