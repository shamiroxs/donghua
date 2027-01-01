import { Engine } from './core/Engine';
import { createWorldDemo } from './scenes/WorldDemo';

const host = document.querySelector<HTMLElement>('#app')!;
const error = document.querySelector<HTMLElement>('#error')!;

const loader = document.querySelector<HTMLElement>('#loader')!;
const bar = document.querySelector<HTMLProgressElement>('#loader-bar')!;
const label = document.querySelector<HTMLElement>('#loader-text')!;

function progress(value: number, text: string): void {
  bar.value = value;
  label.textContent = text;
}

function show(e: unknown): void {
  error.textContent = e instanceof Error ? e.message : String(e);
  error.style.display = 'block';
  loader.remove();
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

        progress(30, 'Building world…');
    // Let the browser paint before the blocking world setup.
    await new Promise((resolve) => setTimeout(resolve, 50));

    engine.assetManager.events.on('loadProgress', ({ loadedBytes = 0, totalBytes }) => {
      if (totalBytes) {
        progress(30 + Math.min(1, loadedBytes / totalBytes) * 60, 'Loading hero…');
      }
    });

    demo = createWorldDemo(engine);
    void demo.ready.then(() => {
      progress(100, 'Ready');
      loader.remove();
    });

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