import type { LampStatus, DiagnosticTroubleCode } from './DM1.js';
function parseLampStatus(status: number, flash: number): LampStatus {
  const on = (shift: number) => ((status >> shift) & 3) === 1;
  return {
    mil: on(6),
    redStop: on(4),
    amber: on(2),
    protect: on(0),
    flash: [0, 2, 4, 6].some((shift) => on(shift) && ((flash >> shift) & 3) < 2),
    reserved: 0,
  };
}

/** Accept an eight-byte frame or a complete, unpadded reassembled payload.
 * CM=1 records use older layouts. Keep the raw field but do not assign a modern SPN name. */
export function readDiagnosticPayload(data: number[]) {
  if (
    (data.length !== 8 && (data.length < 6 || (data.length - 2) % 4 !== 0)) ||
    data.length > 1785 ||
    Array.from(data).some((b) => !Number.isInteger(b) || b < 0 || b > 255)
  )
    return null;
  const dtcs: DiagnosticTroubleCode[] = [];
  for (let i = 2; i + 3 < data.length; i += 4) {
    const bytes = data.slice(i, i + 4);
    if (bytes.every((b) => b === 0) || bytes.every((b) => b === 255)) continue;
    const [lo, hi, field, count] = bytes;
    const spn = lo | (hi << 8) | ((field & 0xe0) << 11);
    const fmi = field & 31;
    const cm = count >> 7;
    dtcs.push({ spn, fmi, cm, oc: count & 127 });
  }
  return { lamps: parseLampStatus(data[0], data[1]), dtcs };
}
