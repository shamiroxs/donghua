# Engine Core Handoff — v1

## 1. Summary

Implemented the initial repository, engine lifecycle, WebGL2 renderer, scene/camera/time/asset/event managers, debug panel and test scene. Implementation complete for initial scope; execution verification blocked by unavailable npm registry. No physics or production assets implemented.

## 2. Files Changed

- package.json: dependencies and scripts
- tsconfig.json: strict TypeScript
- vite.config.ts: Vite development/build settings
- index.html: canvas host and error UI
- src/main.ts: bootstrap and page teardown
- src/core/Engine.ts: lifecycle and loop
- src/core/EngineConfig.ts: configuration and validation
- src/core/RenderManager.ts: WebGL2 rendering and resizing
- src/core/SceneManager.ts: scene ownership
- src/core/CameraManager.ts: perspective camera and orbit controls
- src/core/TimeManager.ts: fixed timestep clock
- src/core/AssetManager.ts: glTF cache and loading
- src/core/EventSystem.ts: typed events
- src/debug/DebugPanel.ts: runtime statistics
- src/scenes/TestScene.ts: lit primitive environment
- tests/core.test.ts: core unit tests
- docs/handoffs/01-engine-core.md: this handoff

## 3. Contracts/APIs

Module interface version: 1 (initial, unverified). Dependencies: Engine -> RenderManager, SceneManager, CameraManager, TimeManager, AssetManager, EventSystem, DebugPanel. TestScene -> SceneManager and EngineConfig. No circular imports at runtime (type-only references excluded).

Engine(host, Partial<EngineConfig>): initialize(), start(), stop(), dispose(). EngineEvents: fixedUpdate(number seconds), frame({delta,alpha}), error(Error). Access managers via public readonly fields. initialize/start/stop/dispose are idempotent where appropriate; disposed engines cannot restart. start requires initialize. Runtime errors stop loop and emit error.

EngineConfig: width, height, pixelRatio, targetFps, antialias, shadows ('off'|'low'|'medium'), exposure, fov (degrees), near, far, fixedStep (seconds), maxFrameDelta (seconds), debug. ACES tone mapping is currently fixed; exposure configurable. Resolution is an upper bound preserving host aspect. Pixel ratio is capped by configuration and device DPR. Shadows low=512, medium=1024.

TimeManager(fixedStep,maxDelta,maxSteps=8): advance(timestamp milliseconds, fixed callback seconds), reset(), pauseClock(), alpha, realDelta, simulationDelta, elapsed, simulationElapsed. Long frame delta is clamped; excess backlog after maxSteps is dropped. No interpolation state storage is supplied. Simulation elapsed advances only for executed steps.

SceneManager: scene, add(object, owned=false), remove(object), dispose(). Owned trees must exclusively own their geometry/material/texture resources. Borrowed objects are detached without disposal. Shared resources across independently owned roots are prohibited. disposeTree traverses mesh geometry/material and direct texture properties, not arbitrary shader uniform graphs. Background/environment textures and render targets are caller-owned.

CameraManager: camera, controls, resize(aspect), update(), dispose(). OrbitControls are development-only.

RenderManager: renderer, canvas, resize(host):aspect, render(scene,camera), dispose(). WebGL2 required; no fallback.

AssetManager: load(url):Promise<GLTF>, instantiate(url):Promise<Object3D>, dispose(). Cached GLTF resources are manager-owned; cloned instances share those resources and must not outlive the manager or dispose shared resources independently. Cache failures are evicted. Pending loads cannot be cancelled; resolved resources are disposed if manager closed. Progress callback (url,loaded,total); total may be zero. No Draco/KTX2 support yet. SkeletonUtils is only used for safe hierarchy cloning, not animation playback.

EventSystem<E>: on(key,listener):unsubscribe, emit(key,value), clear(). Listener exceptions propagate. No replay.

Coordinates: right-handed, Y-up, +X right, -Z forward, meters, radians for rotations, seconds for simulation. Camera FOV is degrees because Three.js PerspectiveCamera expects degrees. Three.js 0.180-compatible API, TypeScript 5.9, Vite 7, Vitest 3. No deterministic random generator is included; future simulation systems must inject seeded PRNG and record seed. No Math.random in core simulation.

## 4. Known Issues

No dependencies could be installed in the current environment: npm registry DNS resolution failed. Consequently compilation and browser runtime are unverified. Dependency ranges are not locked; npm install must produce package-lock.json on the developer machine. No Playwright dependency or browser tests included. No real hardware performance data. Fixed target FPS is a render cap, not a performance guarantee. Debug FPS measures render callback frequency over a half-second window; frame time is derived average, not percentile. Asset disposal does not cover scene environment/background textures, custom shader uniforms or render targets. Owned object reparenting across roots is not supported. No asset eviction or cancellation. No WebGL context restoration handling. No adaptive quality or renderer backend interface beyond isolation in RenderManager. No production physics, worker or replay integration.

## 5. Verification

Executed: Node v22.16.0 and npm 10.9.2 available. Attempted `npm install --no-audit --no-fund` followed by `npm test` and `npm run build`; installation timed out before tests/build. Registry diagnostic `curl -I -m 8 https://registry.npmjs.org/three` returned `Could not resolve host: registry.npmjs.org`. No test pass claimed.

On Windows with Node 22 and working network:

```
cd donghua-engine
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

Open http://localhost:5173. Check WebGL2, scene, orbit controls, debug panel, resizing, error console and disposal. Browser, production preview, actual FPS, memory, draw calls and triangle counts not executed or measured. Use DevTools Performance and Task Manager on target Ryzen/Radeon hardware. Renderer info is available in debug panel; browser GPU memory is not reliably available. Expected 1280x720 upper bound, DPR 1, target 30 FPS, not verified.

Integration: create Engine, initialize, register fixedUpdate callback before start, add scene content through SceneManager, start. On teardown unsubscribe external listeners and dispose engine. Keep asset instances alive only while AssetManager lives.

## 6. Next Chat Prompt

SUB-CHAT 02 — JOLTPHYSICS AND SIMULATION

Continue Engine Core v1 from this repository. Read this handoff and inspect actual source before integration. Implement JoltPhysics WASM as an optional simulation module, not inside RenderManager or SceneManager. Use a dedicated physics worker if supported and justified by measured latency; define typed messages for initialization, fixed-step input, body creation/removal, snapshots, errors and disposal. Define body ownership and IDs, command ordering, worker startup/shutdown and backpressure. Do not assume shared memory or cross-origin isolation; start with transferable buffers or ordinary messages, document costs. Synchronize visual transforms from worker snapshots using interpolation alpha; keep render thread independent. Preserve right-handed Y-up, +X right, -Z forward, meters, radians, seconds. Physics fixed timestep must use engine TimeManager fixedUpdate seconds; do not create an independent wall clock. Define deterministic seed policy: injected seed, recorded commands, stable IDs/order, same runtime/version only; do not promise cross-platform bitwise determinism. No terrain, character controller, combat, VFX or gameplay. Implement a ground body and dynamic primitive bodies matching test scene only. Add tests for worker protocol, lifecycle, fixed step, body creation/removal, transform synchronization and cleanup; verify actual browser rendering and record performance honestly. Document Jolt dependency/version, WASM loading, worker packaging, coordinate conversions, ownership, public interfaces and all changed files. Open questions: synchronous versus asynchronous stepping, snapshot buffering, collision layer scheme, maximum bodies, worker latency and context-loss behavior. Master approval required before expanding shared contracts.

Status: engine core implemented, unverified; physics not started.
