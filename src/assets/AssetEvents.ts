import type { AssetError } from './AssetErrors';

export interface AssetProgressInfo {
  id: string;
  url: string;
  loadedBytes?: number;
  /** Undefined when the server or loader does not report it. */
  totalBytes?: number;
  complete: boolean;
}

export type AssetEvents = {
  loadStarted: AssetProgressInfo;
  loadProgress: AssetProgressInfo;
  loadCompleted: AssetProgressInfo;
  loadFailed: { id: string; url: string; error: AssetError };
  unloaded: { id: string; url: string };
  cacheCleared: { count: number };
};