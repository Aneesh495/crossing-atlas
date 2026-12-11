/** Binary heap. `less` means the first argument should come out first. */
export class MinHeap<T> {
  private readonly items: T[] = [];

  constructor(private readonly less: (a: T, b: T) => boolean) {}

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const root = this.items[0];
    const last = this.items.pop();
    if (root === undefined || last === undefined) return undefined;
    if (this.items.length === 0) return root;
    this.items[0] = last;
    this.siftDown(0);
    return root;
  }

  private siftUp(index: number): void {
    let cursor = index;
    while (cursor > 0) {
      const parent = (cursor - 1) >> 1;
      const child = this.items[cursor];
      const above = this.items[parent];
      if (child === undefined || above === undefined || !this.less(child, above)) return;
      this.items[parent] = child;
      this.items[cursor] = above;
      cursor = parent;
    }
  }

  private siftDown(index: number): void {
    let cursor = index;
    const length = this.items.length;
    for (;;) {
      const left = cursor * 2 + 1;
      const right = left + 1;
      let best = cursor;
      if (left < length) {
        const a = this.items[left];
        const b = this.items[best];
        if (a !== undefined && b !== undefined && this.less(a, b)) best = left;
      }
      if (right < length) {
        const a = this.items[right];
        const b = this.items[best];
        if (a !== undefined && b !== undefined && this.less(a, b)) best = right;
      }
      if (best === cursor) return;
      const chosen = this.items[best];
      const current = this.items[cursor];
      if (chosen === undefined || current === undefined) return;
      this.items[cursor] = chosen;
      this.items[best] = current;
      cursor = best;
    }
  }
}
