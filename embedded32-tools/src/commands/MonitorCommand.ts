/**
 * Monitor Command - Phase 2
 *
 * Monitors CAN traffic with J1939 decoding.
 *
 * Usage:
 *   embedded32 monitor vcan0
 */

import { capture, options } from './Traffic.js';
import {
  decodeDiagnosticPayload,
  decodeSPNValue,
  parseJ1939Id,
  getPGNInfo,
  PGN,
} from '@embedded32/j1939';

export interface MonitorOptions {
  interface: string;
  filter?: number;
  raw?: boolean;
}

/**
 * Decode frame to readable format
 */
export function decodeFrame(
  id: number,
  data: number[]
): {
  pgn: number;
  pgnName: string;
  sa: number;
  decoded: string;
} {
  const parsed = parseJ1939Id(id);
  const pgnInfo = getPGNInfo(parsed.pgn);
  const pgnName = pgnInfo?.name || 'Unknown';

  let decoded = '';

  const value = (spn: number, i: number, unit: string) => {
    const reading = decodeSPNValue(spn, data, i);
    return reading.isValid ? reading.value + unit : 'N/A';
  };
  switch (parsed.pgn) {
    case PGN.EEC1:
      decoded = 'EngineSpeed=' + value(190, 3, 'rpm') + ' Torque=' + value(513, 2, '%');
      break;
    case PGN.ET1:
      decoded = 'CoolantTemp=' + value(110, 0, '°C');
      break;
    case PGN.ETC1:
      decoded = 'OutputSpeed=' + value(191, 1, 'rpm');
      break;
    case PGN.ETC2:
      decoded = 'Gear=' + value(523, 3, '');
      break;
    case PGN.REQUEST:
      if (data.length >= 3)
        decoded =
          'Request PGN=0x' +
          (data[0] | (data[1] << 8) | (data[2] << 16)).toString(16).toUpperCase();
      break;
    case PGN.DM1:
      {
        const codes = decodeDiagnosticPayload(data)?.dtcs;
        decoded = codes
          ? codes
              .map((dtc) =>
                dtc.cm ? 'Legacy DTC' : 'SPN ' + dtc.spn + ' FMI ' + dtc.fmi + ' OC ' + dtc.oc
              )
              .join(' | ') || 'No active codes'
          : 'Invalid DM1';
      }
      break;
  }

  return {
    pgn: parsed.pgn,
    pgnName: pgnName.substring(0, 25),
    sa: parsed.sa,
    decoded,
  };
}

/**
 * Format frame for display
 */
export function formatMonitorLine(id: number, data: number[]): string {
  const idHex = id.toString(16).toUpperCase().padStart(8, '0');
  const dataHex = data.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

  const { pgn, pgnName, sa, decoded } = decodeFrame(id, data);
  const pgnHex = pgn.toString(16).toUpperCase().padStart(5, '0');
  const saHex = sa.toString(16).toUpperCase().padStart(2, '0');

  return (
    `${idHex}  ${data.length}  ${dataHex.padEnd(26)}` +
    `PGN=${pgnHex} ${pgnName.padEnd(25)} SA=${saHex}` +
    (decoded ? `  ${decoded}` : '')
  );
}

/**
 * Run monitor command
 */
export async function runMonitorCommand(args: string[]): Promise<void> {
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(
      'embedded32-tools monitor <sim | vehicle/basic-car | SocketCAN interface> [--duration seconds]'
    );
    return;
  }
  const { duration } = options(args.slice(1), false);
  await capture(args[0], duration, (frame) => {
    console.log(
      frame.extended
        ? formatMonitorLine(frame.id, frame.data)
        : 'CAN ' +
            frame.id.toString(16).padStart(3, '0') +
            '  ' +
            frame.data.map((b) => b.toString(16).padStart(2, '0')).join(' ')
    );
  });
}
