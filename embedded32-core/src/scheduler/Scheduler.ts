import type { Task } from '../types.js';

/** Cooperative priority rounds plus independent periodic module callbacks. */
export class Scheduler {
  private tasks = new Map<string, Task>();
  private running = false;
  private generation = 0;
  private nextRound?: ReturnType<typeof setTimeout>;
  private timers = new Map<
    number,
    { delay: number; callback: () => unknown; handle?: ReturnType<typeof setInterval> }
  >();
  private nextId = 1;

  addTask(task: Task): void {
    const idle = this.tasks.size === 0;
    this.tasks.set(task.id, task);
    if (idle && this.running) this.wake();
  }

  removeTask(taskId: string): void {
    this.tasks.delete(taskId);
  }

  /** Register before or after start. A slow callback never overlaps itself. */
  every(delay: number, callback: () => unknown): number {
    if (!Number.isInteger(delay) || delay < 1 || delay > 2147483647)
      throw new RangeError('Invalid timer interval');
    const id = this.nextId++;
    this.timers.set(id, { delay, callback });
    if (this.running) this.arm(id);
    return id;
  }

  private arm(id: number) {
    const entry = this.timers.get(id);
    if (!entry || entry.handle !== undefined) return;
    let busy = false;
    entry.handle = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        await entry.callback();
      } catch (e) {
        console.error('Periodic task failed', e);
      } finally {
        busy = false;
      }
    }, entry.delay);
  }

  clear(id: number): void {
    clearInterval(this.timers.get(id)?.handle);
    this.timers.delete(id);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    for (const id of this.timers.keys()) this.arm(id);
    this.wake();
  }

  stop(): void {
    this.running = false;
    this.generation++;
    clearTimeout(this.nextRound);
    this.nextRound = undefined;
    for (const id of this.timers.keys()) this.clear(id);
  }

  stopAll(): void {
    this.stop();
  }

  private activeRound?: number;
  private wake() {
    if (
      !this.running ||
      !this.tasks.size ||
      this.nextRound !== undefined ||
      this.activeRound === this.generation
    )
      return;
    void this.round(this.generation);
  }

  private async round(generation: number) {
    this.activeRound = generation;
    const ordered = [...this.tasks.values()].sort((a, b) => b.priority - a.priority);
    for (const task of ordered) {
      if (generation !== this.generation) return;
      if (this.tasks.get(task.id) !== task) continue;
      try {
        await task.execute();
      } catch (error) {
        console.error('Task %s failed', task.name, error);
      }
    }
    if (generation !== this.generation) return;
    this.activeRound = undefined;
    if (this.tasks.size)
      this.nextRound = setTimeout(() => {
        this.nextRound = undefined;
        this.wake();
      }, 1);
  }

  getTaskCount(): number {
    return this.tasks.size;
  }
}
