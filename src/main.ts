import { Engine } from './core/Engine';
import { createWorldDemo } from './scenes/WorldDemo';

const host = document.querySelector<HTMLElement>('#app')!;
const error = document.querySelector<HTMLElement>('#error')!;

function show(e: unknown): void {
  error.textContent = e instanceof Error ? e.message : String(e);
  error.style.display = 'block';
}

async function main(): Promise<void> {
  // Expand far clip plane so multi-chunk mountain ranges render cleanly
  const engine = new Engine(host, {
    far: 650
  });

  let demo: ReturnType<typeof createWorldDemo> | undefined;
  let unsubscribeFrame: (() => void) | undefined;

  engine.events.on('error', show);

  try {
    await engine.initialize();

    demo = createWorldDemo(engine);

    unsubscribeFrame = engine.events.on('frame', ({ delta }) => {
      demo?.update(delta);
    });

    engine.start();

    const cleanup = () => {
      unsubscribeFrame?.();
      unsubscribeFrame = undefined;
      demo?.dispose();
      demo = undefined;
      engine.dispose();
    };

    if (import.meta.hot) {
      import.meta.hot.dispose(cleanup);
    }

    window.addEventListener('pagehide', cleanup, { once: true });
  } catch (e) {
    show(e);
    console.error(e);

    unsubscribeFrame?.();
    demo?.dispose();
    engine.dispose();
  }
}

main();