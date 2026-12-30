import initJolt from "jolt-physics";

export type JoltModule =
  Awaited<ReturnType<typeof initJolt>>;

let initializationPromise:
  Promise<JoltModule> | null = null;

export function initializeJolt(): Promise<JoltModule> {
  if (!initializationPromise) {
    initializationPromise = initJolt().catch(
      (error: unknown) => {
        initializationPromise = null;

        throw new Error(
          `Failed to initialize Jolt WASM: ${String(error)}`
        );
      }
    );
  }

  return initializationPromise;
}