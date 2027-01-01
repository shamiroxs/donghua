export type AssetErrorCode =
  | 'disposed'
  | 'invalid'
  | 'duplicate'
  | 'unsupported'
  | 'wrong-type'
  | 'load-failed'
  | 'unloaded';

export class AssetError extends Error {
  constructor(
    readonly code: AssetErrorCode,
    readonly assetId: string,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = 'AssetError';
  }
}