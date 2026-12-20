/** Small, browser-safe set of J1939 wire encoders. Indexes are zero-based. */
export { buildJ1939Id, parseJ1939Id } from './id/J1939Id.js';
export { decodeSPNValue } from './spn/SPNDecoder.js';

function scaled(value: number, factor: number, max: number, field: string): number {
  if (!Number.isFinite(value) || value < 0 || value * factor > max) {
    throw new RangeError(`Out of range: ${field}`);
  }
  return Math.round(value * factor);
}

export function encodeEEC1(rpm: number, torquePercent?: number): number[] {
  const raw = scaled(rpm, 8, 0xfaff, 'rpm');
  const torque = torquePercent === undefined ? 0xff : scaled(torquePercent + 125, 1, 250, 'torque');
  return [0xff, 0xff, torque, raw & 255, raw >> 8, 0xff, 0xff, 0xff];
}

export function encodeET1(celsius: number): number[] {
  return [scaled(celsius + 40, 1, 250, 'coolant'), 255, 255, 255, 255, 255, 255, 255];
}

export function encodeETC1(outputRpm: number): number[] {
  const raw = scaled(outputRpm, 8, 0xfaff, 'shaft speed');
  return [255, raw & 255, raw >> 8, 255, 255, 255, 255, 255];
}

export function encodeETC2(currentGear: number): number[] {
  if (!Number.isInteger(currentGear)) throw new RangeError('Expected integer gear');
  return [255, 255, 255, scaled(currentGear + 125, 1, 250, 'gear'), 255, 255, 255, 255];
}

export function encodeCCVS1(kmh: number): number[] {
  const raw = scaled(kmh, 256, 0xfaff, 'wheel speed');
  return [255, raw & 255, raw >> 8, 255, 255, 255, 255, 255];
}

/** Modern conversion method (CM=0). One active DTC, amber warning on. */
export function encodeDM1(spn: number, fmi: number, count = 1): number[] {
  for (const [value, max] of [
    [spn, 0x7ffff],
    [fmi, 31],
    [count, 127],
  ]) {
    if (!Number.isInteger(value) || value < 0 || value > max)
      throw new RangeError('Invalid DTC field');
  }
  return [4, 255, spn & 255, (spn >> 8) & 255, ((spn >> 11) & 0xe0) | fmi, count, 255, 255];
}
