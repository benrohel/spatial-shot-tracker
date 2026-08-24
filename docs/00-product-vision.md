# Product Vision

A spatial, collaborative shot tracker where users organize production visually.

It combines:

- Figma-like infinite canvas
- Miro-like moodboarding
- Shot tracker hierarchy
- Production graph/dependency awareness

The innovation is the UI, not the initial database complexity.

The backend can be Aquarium, but the app must remain backend-agnostic.

Media is a first-class citizen, not decoration. Figma cannot play a clip
properly; review — frame-accurate playback, timecode, version comparison — is
where production actually happens, so it lives in the tracker rather than in the
second tool people keep open beside it. See `docs/08-media-and-review.md`.
