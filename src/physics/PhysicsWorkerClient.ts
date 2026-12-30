import type {
  PhysicsWorkerRequest,
  PhysicsWorkerResponse
} from "./PhysicsWorkerProtocol";

export class PhysicsWorkerClient {
  private readonly worker: Worker;

  private readonly listeners =
    new Set<
      (response: PhysicsWorkerResponse) => void
    >();

  private initialization:
    Promise<void> | null = null;

  private resolveInitialization:
    (() => void) | null = null;

  private rejectInitialization:
    ((error: Error) => void) | null = null;

  private resolveDisposal:
    (() => void) | null = null;

  private disposed = false;

  constructor() {
    this.worker = new Worker(
      new URL(
        "../workers/physics.worker.ts",
        import.meta.url
      ),
      {
        type: "module"
      }
    );

    this.worker.onmessage = (
      event: MessageEvent<PhysicsWorkerResponse>
    ) => {
      this.handleResponse(event.data);
    };

    this.worker.onerror = (event) => {
      const error = new Error(
        event.message || "Physics worker failed."
      );

      this.rejectInitialization?.(error);

      this.emit({
        type: "error",
        message: error.message
      });
    };
  }

  initialize(
    request: Extract<
      PhysicsWorkerRequest,
      { type: "initialize" }
    >
  ): Promise<void> {
    if (this.initialization) {
      return this.initialization;
    }

    this.initialization =
      new Promise<void>((resolve, reject) => {
        this.resolveInitialization = resolve;

        this.rejectInitialization = reject;

        this.post(request);
      });

    return this.initialization;
  }

  post(request: PhysicsWorkerRequest): void {
    if (this.disposed) {
      return;
    }

    this.worker.postMessage(request);
  }

  subscribe(
    listener: (
      response: PhysicsWorkerResponse
    ) => void
  ): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.resolveDisposal = resolve;

      this.post({
        type: "dispose"
      });
    });
  }

  terminate(): void {
    if (this.disposed) {
      return;
    }

    this.worker.terminate();

    this.listeners.clear();

    this.disposed = true;
  }

  private handleResponse(
    response: PhysicsWorkerResponse
  ): void {
    if (response.type === "initialized") {
      this.resolveInitialization?.();

      this.resolveInitialization = null;

      this.rejectInitialization = null;
    }

    if (response.type === "disposed") {
      this.resolveDisposal?.();

      this.resolveDisposal = null;

      this.terminate();
    }

    if (
      response.type === "error" &&
      this.rejectInitialization
    ) {
      this.rejectInitialization(
        new Error(response.message)
      );

      this.rejectInitialization = null;

      this.resolveInitialization = null;
    }

    this.emit(response);
  }

  private emit(
    response: PhysicsWorkerResponse
  ): void {
    for (const listener of this.listeners) {
      listener(response);
    }
  }
}