import {
  arbitrateCan,
  decodeObdReply,
  j1939Sample,
  linFrame,
  obdExchange,
  vinExchange,
} from '../src/lab.js';
import { decodeSPNValue, decodeDiagnosticPayload } from '@embedded32/j1939';

const sample = { rpm: 1500, speed: 72, coolant: 90 };
it('matches independent J1939 and OBD-II wire vectors', () => {
  const [engine, wheels, temp, dm1] = j1939Sample(sample);
  expect(engine).toEqual({
    id: 0x0cf00400,
    extended: true,
    data: [255, 255, 255, 224, 46, 255, 255, 255],
  });
  expect(wheels.data.slice(1, 3)).toEqual([0, 72]);
  expect(temp.data[0]).toBe(130);
  expect(decodeDiagnosticPayload(dm1.data)?.dtcs).toHaveLength(0);
  expect(
    decodeDiagnosticPayload(j1939Sample({ ...sample, coolant: 105 })[3].data)?.dtcs[0]
  ).toMatchObject({ spn: 110, fmi: 16, oc: 1 });
  expect(obdExchange(sample, 12)[1].data).toEqual([4, 65, 12, 23, 112, 0, 0, 0]);
  for (const [pid, expected] of [
    [12, 1500],
    [13, 72],
    [5, 90],
  ] as const) {
    const [q, a] = obdExchange(sample, pid);
    expect(decodeObdReply(q)).toBeNull();
    expect(decodeObdReply(a)?.value).toBe(expected);
    expect(decodeObdReply({ ...a, data: a.data.slice(0, 3) })).toBeNull();
  }
});
it('round trips engine speeds without truncation', () => {
  for (let rpm = 0; rpm <= 8000; rpm += 37) {
    const state = { ...sample, rpm };
    expect(decodeSPNValue(190, j1939Sample(state)[0].data, 3).value).toBe(rpm);
    expect(decodeObdReply(obdExchange(state, 12)[1])?.value).toBe(rpm);
  }
  expect(() => j1939Sample({ ...sample, speed: 256 })).toThrow();
  expect(decodeSPNValue(190, [0xff])).toMatchObject({ isValid: false });
});
it('compares the first differing CAN bit and protects LIN bytes', () => {
  expect(arbitrateCan(0x120, 0x121)).toEqual({ winner: 0x120, decidingBit: 0 });
  expect(arbitrateCan(5, 5).winner).toBeNull();
  expect(() => arbitrateCan(2048, 1)).toThrow();
  expect(linFrame(0x12, [0xff, 1])).toMatchObject({ pid: 0x92, checksum: 0x6c });
  expect(linFrame(0x12, [0xff, 1], false).checksum).toBe(254);
  expect(() => linFrame(60, [0])).toThrow();
});
it('reassembles the 20-byte VIN payload in two consecutive frames', () => {
  const [req, first, flow, one, two] = vinExchange();
  expect(req.data.slice(0, 4)).toEqual([3, 34, 241, 144]);
  expect(first.data.slice(0, 5)).toEqual([16, 20, 98, 241, 144]);
  expect([flow.data[0], one.data[0], two.data[0]]).toEqual([48, 33, 34]);
  expect(
    String.fromCharCode(...first.data.slice(5), ...one.data.slice(1), ...two.data.slice(1))
  ).toBe('TEST1234567890123');
  expect(() => vinExchange('A')).toThrow();
});
