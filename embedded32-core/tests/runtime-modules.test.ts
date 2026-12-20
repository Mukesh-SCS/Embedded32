import { Runtime } from '../src/runtime/Runtime';
import { HeartbeatModule } from '../src/modules/HeartbeatModule';
import { J1939EngineModule } from '../src/modules/J1939EngineModule';
import { SystemHealthModule } from '../src/modules/SystemHealthModule';
import { LEDModule } from '../src/modules/LEDModule';
import { Scheduler } from '../src/scheduler/Scheduler';

describe('public module runtime', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('starts built-in modules, publishes an eight-byte EEC1 and releases listeners and timers', async () => {
    const runtime = new Runtime({ logLevel: 'error' });
    const bus = runtime.getMessageBus();
    for (const mod of [
      new J1939EngineModule(),
      new HeartbeatModule('beat', 100),
      new SystemHealthModule(),
      new LEDModule(),
    ])
      runtime.registerModule(mod);
    const frames: any[] = [];
    bus.subscribe('j1939.tx', (msg) => {
      frames.push(msg.payload);
    });
    for (let round = 1; round <= 2; round++) {
      await runtime.start();
      await runtime.start();
      expect(bus.getSubscriberCount('engine.command')).toBe(1);
      await bus.publish('engine.command', { cmd: 'start' });
      await bus.publish('led.blink', { interval: 20 });
      await jest.advanceTimersByTimeAsync(100);
      expect(frames).toHaveLength(round);
      expect(frames[round - 1]).toMatchObject({
        sa: 0,
        pgn: 0xf004,
        rpm: 50,
        data: [255, 255, 127, 144, 1, 255, 255, 255],
      });
      await runtime.stop();
      expect(jest.getTimerCount()).toBe(0);
      for (const topic of ['system.heartbeat', 'led.blink', 'engine.command'])
        expect(bus.getSubscriberCount(topic)).toBe(0);
    }
  });
  it('executes a full priority round even if more work arrives after startup', async () => {
    const scheduler = new Scheduler();
    scheduler.start();
    expect(jest.getTimerCount()).toBe(0);
    scheduler.stop();
    const order: string[] = [];
    for (const priority of [1, 5, 2]) {
      const id = String(priority);
      scheduler.addTask({
        id,
        name: id,
        priority,
        execute: async () => {
          order.push(id);
          scheduler.removeTask(id);
        },
      });
    }
    scheduler.start();
    await jest.advanceTimersByTimeAsync(10);
    expect(order).toEqual(['5', '2', '1']);
    scheduler.addTask({
      id: 'late',
      name: 'late',
      priority: 1,
      execute: async () => {
        order.push('late');
        scheduler.stop();
      },
    });
    await jest.advanceTimersByTimeAsync(5);
    expect(order).toEqual(['5', '2', '1', 'late']);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('does not spawn extra timers when stopped inside a callback', async () => {
    const scheduler = new Scheduler();
    expect(() => scheduler.every(-1, () => {})).toThrow();
    const tick = jest.fn(() => scheduler.stopAll());
    scheduler.every(10, tick);
    scheduler.start();
    await jest.advanceTimersByTimeAsync(50);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});
