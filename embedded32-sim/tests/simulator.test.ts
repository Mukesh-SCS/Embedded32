import {
  TransmissionECU,
  EngineSimulator,
  SimulationRunner,
  VehicleSimulator,
} from '../src/index.js';
import { VirtualCANPort } from '@embedded32/can';
import { decodeSPNValue } from '@embedded32/j1939';
import { jest } from '@jest/globals';

it('encodes idle as SPN 190 in bytes four and five', () => {
  const engine = new EngineSimulator();
  engine.start();
  expect(engine.encodeEEC1().slice(3, 5)).toEqual([0xc0, 0x12]);
});
it('runs a packaged car from any directory, then releases the bus', async () => {
  const runner = new SimulationRunner({ quiet: true });
  expect(() => runner.loadBuiltinProfile('../bad')).toThrow();
  const profile = runner.loadBuiltinProfile('vehicle/basic-car');
  const seen: number[] = [];
  runner.on('frame', (f) => {
    if (f.pgn === 0xf004) seen.push(decodeSPNValue(190, f.data, 3).value);
  });
  await runner.start();
  try {
    await new Promise((resolve) => setTimeout(resolve, 400));
  } finally {
    runner.stop();
  }
  expect(seen[0]).toBe(850);
  expect(VirtualCANPort.getBusInfo(profile.bus.interface).portCount).toBe(0);
});
it('accepts a manual RPM setpoint and does not leak timers on repeated start', () => {
  jest.useFakeTimers();
  const v = new VehicleSimulator({
    enabled: { engine: true, brakes: false, transmission: false, aftertreatment: false },
  });
  try {
    v.start();
    v.start();
    v.setTargetRpm(1700);
    jest.advanceTimersByTime(10000);
    expect(v.getState().engine?.rpm).toBeCloseTo(1700, 0);
    v.stop();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    v.stop();
    jest.useRealTimers();
  }
});
it('rejects invalid profiles before opening the bus and allows a retry', async () => {
  const runner = new SimulationRunner({ quiet: true });
  const profile = runner.loadBuiltinProfile('basic-truck');
  profile.ecus[1].address = 0;
  await expect(runner.start()).rejects.toThrow('Duplicate');
  expect(runner.isRunning()).toBe(false);
  profile.ecus[1].address = 3;
  profile.simulation = { tickMs: -1 };
  await expect(runner.start()).rejects.toThrow('timing');
  profile.simulation = { tickMs: 10 };
  await runner.start();
  try {
    expect(() => runner.loadBuiltinProfile('basic-car')).toThrow('Stop');
  } finally {
    runner.stop();
  }
});
it('broadcasts coolant and DM1 in the overheat profile', async () => {
  jest.useFakeTimers();
  const runner = new SimulationRunner({ quiet: true });
  runner.loadBuiltinProfile('overheat');
  const seen: any[] = [];
  runner.on('frame', (f) => seen.push(f));
  try {
    await runner.start();
    await jest.advanceTimersByTimeAsync(1200);
    expect(seen.find((f) => f.pgn === 0xfeee).data[0]).toBe(152);
    expect(seen.filter((f) => f.pgn === 0xfeca).map((f) => f.decoded)).toEqual(
      Array(2).fill({ spn: 110, fmi: 16, occurrences: 1 })
    );
  } finally {
    runner.stop();
    jest.useRealTimers();
  }
});
it('shifts on simulation time and cancels pending changes on stop', async () => {
  const ecu = new TransmissionECU({ name: 'transmission', address: 3, rateMs: 100 });
  await ecu.start();
  ecu.shiftTo(0);
  ecu.tick(199, 199);
  expect(ecu.getECUState().gear).toBe(3);
  ecu.tick(200, 1);
  expect(ecu.getECUState().outputShaftSpeed).toBe(0);
  ecu.shiftTo(12);
  await ecu.stop();
  await ecu.start();
  ecu.tick(400, 200);
  expect(ecu.getECUState().gear).toBe(0);
  await ecu.stop();
});
