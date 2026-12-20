/** Deterministic teaching examples. Pure functions, no I/O or vehicle connection. */
import { buildJ1939Id, encodeCCVS1, encodeDM1, encodeEEC1, encodeET1 } from '@embedded32/j1939';

export interface LabReadings {
  rpm: number;
  speed: number;
  coolant: number;
}

export interface LabFrame {
  id: number;
  extended: boolean;
  data: number[];
}

function integer(n: number, min: number, max: number, label: string) {
  if (!Number.isInteger(n) || n < min || n > max)
    throw new RangeError(`${label} must be an integer from ${min} to ${max}`);
}
function readings({ rpm, speed, coolant }: LabReadings) {
  integer(rpm, 0, 8000, 'Engine speed');
  integer(speed, 0, 250, 'Vehicle speed');
  integer(coolant, -40, 210, 'Coolant temperature');
}
function standard(id: number, data: number[]): LabFrame {
  return { id, extended: false, data: [...data, ...Array(8 - data.length).fill(0)] };
}

/** Send three simulated broadcasts plus a DM1 status. The threshold is a classroom example. */
export function j1939Sample(sample: LabReadings): LabFrame[] {
  readings(sample);
  const packet = (pgn: number, data: number[], priority = 6) => ({
    id: buildJ1939Id({ priority, pgn, sa: 0 }),
    extended: true,
    data,
  });
  return [
    packet(0xf004, encodeEEC1(sample.rpm), 3),
    packet(0xfef1, encodeCCVS1(sample.speed)),
    packet(0xfeee, encodeET1(sample.coolant)),
    packet(0xfeca, sample.coolant >= 105 ? encodeDM1(110, 16) : [0, 255, 0, 0, 0, 0, 255, 255]),
  ];
}

/** SAE J1979 service 01 teaching exchange on conventional 11-bit IDs. */
export function obdExchange(sample: LabReadings, pid: 0x0c | 0x0d | 0x05): [LabFrame, LabFrame] {
  readings(sample);
  const raw = sample.rpm * 4;
  const payload =
    pid === 12
      ? [raw >> 8, raw & 255]
      : pid === 13
        ? [sample.speed]
        : pid === 5
          ? [sample.coolant + 40]
          : null;
  if (!payload) throw new RangeError('Choose PID 0C, 0D or 05');
  return [
    standard(0x7df, [2, 1, pid]),
    standard(0x7e8, [payload.length + 2, 0x41, pid, ...payload]),
  ];
}

/** Decode only supported, well-formed service 01 positive single-frame replies. */
export function decodeObdReply(frame: LabFrame) {
  const { data: d, id, extended } = frame;
  if (
    extended ||
    !Number.isInteger(id) ||
    id < 0x7e8 ||
    id > 0x7ef ||
    d.length > 8 ||
    d.length < 4 ||
    Array.from(d).some((b) => !Number.isInteger(b) || b < 0 || b > 255) ||
    d[1] !== 0x41 ||
    d.length <= d[0]
  )
    return null;
  if (d[2] === 12 && d[0] === 4) return { pid: 12, value: (d[3] * 256 + d[4]) / 4, unit: 'rpm' };
  if (d[2] === 13 && d[0] === 3) return { pid: 13, value: d[3], unit: 'km/h' };
  if (d[2] === 5 && d[0] === 3) return { pid: 5, value: d[3] - 40, unit: '°C' };
  return null;
}

/** Two simultaneous standard data frames, arbitration field only. Bit zero is the LSB. */
export function arbitrateCan(a: number, b: number) {
  integer(a, 0, 2047, 'ID A');
  integer(b, 0, 2047, 'ID B');
  const diff = a ^ b;
  return diff === 0
    ? { winner: null, decidingBit: null }
    : { winner: Math.min(a, b), decidingBit: 31 - Math.clz32(diff) };
}

/** LIN 2.x unconditional frame. Its data semantics are defined by this lab. */
export function linFrame(id: number, data: number[], enhanced = true) {
  integer(id, 0, 59, 'LIN unconditional ID');
  integer(data.length, 1, 8, 'LIN size');
  const bit = (n: number) => (id >> n) & 1;
  const p0 = bit(0) ^ bit(1) ^ bit(2) ^ bit(4);
  const p1 = 1 ^ bit(1) ^ bit(3) ^ bit(4) ^ bit(5);
  const pid = id | (p0 << 6) | (p1 << 7);
  let sum = enhanced ? pid : 0;
  for (const byte of data) {
    integer(byte, 0, 255, 'LIN data byte');
    sum += byte;
    if (sum >= 256) sum -= 255;
  }
  return { id, pid, p0, p1, data: [...data], checksum: 255 - sum };
}

/** Fixed UDS ReadDataByIdentifier example, normal addressing, one clear-to-send flow-control frame. */
export function vinExchange(vin = 'TEST1234567890123'): LabFrame[] {
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))
    throw new RangeError('Use 17 VIN characters (uppercase letters except I, O, Q and digits)');
  const payload = [0x62, 0xf1, 0x90, ...Array.from(vin, (c) => c.charCodeAt(0))];
  return [
    standard(0x7e0, [3, 0x22, 0xf1, 0x90]),
    standard(0x7e8, [0x10, payload.length, ...payload.slice(0, 6)]),
    standard(0x7e0, [0x30, 0, 0]),
    standard(0x7e8, [0x21, ...payload.slice(6, 13)]),
    standard(0x7e8, [0x22, ...payload.slice(13)]),
  ];
}
