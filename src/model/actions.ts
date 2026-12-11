export type Dir = 'n' | 'e' | 's' | 'w';

export const DIRS: readonly Dir[] = ['n', 'e', 's', 'w'];

export function dirDelta(dir: Dir): { dx: number; dy: number } {
  switch (dir) {
    case 'n':
      return { dx: 0, dy: 1 };
    case 's':
      return { dx: 0, dy: -1 };
    case 'e':
      return { dx: 1, dy: 0 };
    case 'w':
      return { dx: -1, dy: 0 };
    default: {
      const neverDir: never = dir;
      throw new Error(`bad dir ${String(neverDir)}`);
    }
  }
}
