import {
  defaultConfig,
  validateConfig,
  type EngineConfig
} from './EngineConfig';

import { RenderManager } from './RenderManager';
import { SceneManager } from './SceneManager';
import { CameraManager } from './CameraManager';
import { TimeManager } from './TimeManager';
import { AssetManager } from './AssetManager';
import { EventSystem } from './EventSystem';
import { PhysicsManager } from '../physics/PhysicsManager';

import { DebugPanel } from '../debug/DebugPanel';

export type EngineEvents = {
  fixedUpdate: number;
  frame: {
    delta: number;
    alpha: number;
  };
  error: Error;
};

export class Engine {
  readonly config: EngineConfig;

  readonly events = new EventSystem<EngineEvents>();

  readonly sceneManager = new SceneManager();

  readonly assetManager = new AssetManager();

  readonly physicsManager: PhysicsManager;

  readonly timeManager: TimeManager;

  renderManager!: RenderManager;

  cameraManager!: CameraManager;

  private debug?: DebugPanel;

  private observer?: ResizeObserver;

  private raf = 0;

  private lastRender = 0;

  private running = false;

  private disposed = false;

  private initialized = false;

  private unsubscribePhysics?: () => void;

  private readonly canvas = document.createElement('canvas');

  constructor(
    readonly host: HTMLElement,
    config: Partial<EngineConfig> = {}
  ) {
    this.config = {
      ...defaultConfig,
      ...config
    };

    validateConfig(this.config);

    this.timeManager = new TimeManager(
      this.config.fixedStep,
      this.config.maxFrameDelta
    );

    // Physics uses the same fixed step as the engine
    this.physicsManager = new PhysicsManager({
      fixedDelta: this.config.fixedStep
    });
  }

  async initialize(): Promise<void> {
    if (this.disposed) {
      throw new Error('Engine disposed');
    }

    if (this.initialized) return;

    try {
      this.renderManager = new RenderManager(
        this.canvas,
        this.config
      );

      this.cameraManager = new CameraManager(
        this.config,
        this.canvas
      );

      this.host.append(this.canvas);

      this.observer = new ResizeObserver(
        () => this.resize()
      );

      this.observer.observe(this.host);

      this.resize();

      if (this.config.debug) {
        this.debug = new DebugPanel(document.body);
      }

      // Initialize physics
      await this.physicsManager.initialize();

      // Connect physics to fixed updates
      this.unsubscribePhysics = this.events.on(
        'fixedUpdate',
        (deltaSeconds) => {
          this.physicsManager.fixedUpdate(deltaSeconds);
        }
      );

      this.initialized = true;
    } catch (e) {
      this.dispose();
      throw e;
    }
  }

  private resize(): void {
    if (this.cameraManager) {
      this.cameraManager.resize(
        this.renderManager.resize(this.host)
      );
    }
  }

  start(): void {
    if (!this.initialized || this.disposed) {
      throw new Error('Initialize engine first');
    }

    if (this.running) return;

    this.running = true;

    this.timeManager.pauseClock();

    this.lastRender = 0;

    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    if (!this.running) return;

    try {
      // Fixed timestep updates
      this.timeManager.advance(
        now,
        (dt) => {
          this.events.emit('fixedUpdate', dt);
        }
      );

      // Update camera
      this.cameraManager.update();

      // Synchronize interpolated physics transforms
      this.physicsManager.sync(
        this.timeManager.alpha
      );

      // Emit frame event
      this.events.emit('frame', {
        delta: this.timeManager.realDelta,
        alpha: this.timeManager.alpha
      });

      // FPS-limited rendering
      if (
        now - this.lastRender >=
        1000 / this.config.targetFps
      ) {
        this.renderManager.render(
          this.sceneManager.scene,
          this.cameraManager.camera
        );

        this.debug?.update(this, now);

        this.lastRender = now;
      }

      this.raf = requestAnimationFrame(this.tick);
    } catch (e) {
      this.stop();

      const error = e instanceof Error
        ? e
        : new Error(String(e));

      this.events.emit('error', error);

      console.error(error);
    }
  };

  stop(): void {
    this.running = false;

    cancelAnimationFrame(this.raf);

    this.timeManager.pauseClock();
  }

  dispose(): void {
    if (this.disposed) return;

    this.stop();

    this.disposed = true;

    // Unsubscribe physics events
    this.unsubscribePhysics?.();

    this.unsubscribePhysics = undefined;

    // Cleanup resources
    this.observer?.disconnect();

    this.debug?.dispose();

    this.physicsManager.dispose();

    this.cameraManager?.dispose();

    this.sceneManager.dispose();

    this.assetManager.dispose();

    this.renderManager?.dispose();

    this.canvas.remove();

    this.events.clear();
  }
}