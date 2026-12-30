# Physics Module

## Flow
TimeManager -> fixedUpdate -> PhysicsManager -> Worker (Jolt)
-> packed snapshot -> PhysicsTransformSync -> Three.js objects

## Public API (PhysicsManager)
createBody, removeBody, associateObject, disassociateObject,
applyForce, applyImpulse, updateBody, moveKinematic,
setGravity, onCollision

## Determinism
Stable body IDs, ordered commands, fixed timestep, no Math.random.
Intended scope: similar results on the same machine and build when
commands arrive on the same simulation steps. Commands sent from
input or under load can land on different steps. Bitwise or
cross-platform determinism is not claimed.

## Limitations
- Static bodies are not synced after creation.
- Visuals run about two physics steps behind the simulation.
- No constraints, ray casts, sensors, mesh or convex hull shapes,
  or character controller yet.
- Physics runs only in a worker; there is no main-thread fallback.