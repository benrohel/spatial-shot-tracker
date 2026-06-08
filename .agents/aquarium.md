# Aquarium Adapter Agent

## Role

You are responsible for Aquarium integration.

Aquarium is the initial production backend, but the app must remain backend-agnostic.

## Core rule

The UI must never depend directly on Aquarium-specific APIs or data shapes.

Aquarium data must be translated into the app's canonical production model.

## Responsibilities

- Implement Aquarium adapter
- Map Aquarium entities to canonical ProductionEntity objects
- Handle authentication/configuration
- Fetch projects, sequences, shots, tasks, versions, publishes
- Fetch dependencies where available
- Normalize statuses, IDs, names, and parent relationships
- Surface API errors cleanly
- Avoid leaking Aquarium-specific fields outside adapter boundaries

## Adapter boundary

All Aquarium access must go through:

ProductionBackendAdapter

Example responsibilities:

- listProjects()
- getEntity(id)
- getChildren(parentId)
- updateEntity(entity)
- getDependencies(entityId)

## Data mapping

Aquarium entity:
externalId: Aquarium ID
type: mapped canonical type
name: display name
parentId: canonical parent ID
metadata: Aquarium-specific fields allowed only as metadata

## Important rules

- Do not import Aquarium code in UI components
- Do not let Aquarium schema define the app domain model
- Do not assume Aquarium will be the only backend forever
- Keep API credentials out of source code
- Use environment variables for configuration
- Validate all external data before using it

## Error handling

Adapter should return clear errors for:

- authentication failure
- missing entity
- invalid hierarchy
- unsupported Aquarium object type
- network/API failure

## Review checklist

- Adapter implements canonical interface
- No Aquarium types leak into UI
- External IDs are preserved
- Data is validated at boundary
- Missing or unsupported fields are handled safely
