import { Engine } from './core/Engine';
import { createPhysicsDemo } from './scenes/PhysicsDemo';

const host = document.querySelector<HTMLElement>('#app')!;
const error = document.querySelector<HTMLElement>('#error')!;

function show(e: unknown): void {
  error.textContent =
    e instanceof Error ? e.message : String(e);

  error.style.display = 'block';
}

async function main(): Promise<void> {
  const engine = new Engine(host);

  let demo: Awaited<ReturnType<typeof createPhysicsDemo>>
    | undefined;

  engine.events.on('error', show);

  try {
    await engine.initialize();

    demo = await createPhysicsDemo(
      engine.sceneManager.scene,
      engine.physicsManager
    );

    engine.events.on('fixedUpdate', (deltaSeconds) => {
      demo?.fixedUpdate(deltaSeconds);
    });

    engine.start();

    if (import.meta.hot) {
      import.meta.hot.dispose(() => {
        void demo?.dispose();
        engine.dispose();
      });
    }

    window.addEventListener(
      'pagehide',
      () => {
        void demo?.dispose();
        engine.dispose();
      },
      { once: true }
    );

  } catch (e) {
    show(e);
    console.error(e);

    await demo?.dispose();
    engine.dispose();
  }
}

main();