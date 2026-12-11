/** Recoverable project error with a stable machine-readable code. */
export class AtlasError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AtlasError';
    this.code = code;
  }
}

export function assertNever(value: never, where: string): never {
  throw new AtlasError('assert', `${where} received ${JSON.stringify(value)}`);
}
