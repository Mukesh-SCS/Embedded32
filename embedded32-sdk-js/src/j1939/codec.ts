/**
 * Embedded32 SDK - J1939 Codec
 *
 * Encoding and decoding logic for J1939 messages.
 * Reuses definitions from @embedded32/j1939 where possible.
 */

import type { CANFrame, J1939Message, PGNData } from '../types.js';
import { PGN } from '../types.js';

import {
  parseJ1939Id as parse,
  buildJ1939Id as build,
  getPGNInfo,
  decodeDiagnosticPayload,
  decodeSPNValue,
  encodeEEC1,
  encodeET1,
} from '@embedded32/j1939';

/**
 * Parse a J1939 extended CAN ID
 */
export function parseJ1939Id(canId: number): {
  priority: number;
  pgn: number;
  sourceAddress: number;
  destinationAddress: number;
  pdu1: boolean;
} {
  const { priority, pgn, sa, pf, ps } = parse(canId);
  return {
    priority,
    pgn,
    sourceAddress: sa,
    destinationAddress: pf < 240 ? ps : 255,
    pdu1: pf < 240,
  };
}

/**
 * Build a J1939 extended CAN ID
 */
export function buildJ1939Id(
  pgn: number,
  sourceAddress: number,
  priority: number = 6,
  destinationAddress: number = 0xff
): number {
  return build({ priority, pgn, sa: sourceAddress, da: destinationAddress });
}

/**
 * Get PGN name from database
 */
export function getPGNName(pgn: number): string {
  const entry = getPGNInfo(pgn);
  return entry?.name || `Unknown (0x${pgn.toString(16).toUpperCase()})`;
}

/**
 * Decode SPNs from raw data based on PGN
 */
export function decodeSPNs(
  pgn: number,
  data: Uint8Array
): Record<string, number | string | boolean> {
  const spns: Record<string, number | string | boolean> = {};

  const read = (key: string, spn: number, i: number) => {
    const v = decodeSPNValue(spn, Array.from(data), i);
    if (v.isValid) spns[key] = v.value;
  };
  switch (pgn) {
    case PGN.EEC1:
      read('engineSpeed', 190, 3);
      read('torque', 513, 2);
      break;
    case PGN.ET1:
      read('coolantTemp', 110, 0);
      break;
    case PGN.ETC1:
      read('outputShaftSpeed', 191, 1);
      break;
    case PGN.ETC2:
      read('gear', 523, 3);
      break;
    case PGN.CCVS1:
      read('vehicleSpeed', 84, 1);
      break;

    case PGN.REQUEST: // 0xEA00 - Request
      if (data.length >= 3) {
        const requestedPGN = data[0] | (data[1] << 8) | (data[2] << 16);
        spns.requestedPGN = `0x${requestedPGN.toString(16).toUpperCase()}`;
      }
      break;

    case PGN.ENGINE_CONTROL_CMD: // 0xEF00 - Engine Control Command
      if (data.length >= 3) {
        spns.targetRpm = data[0] | (data[1] << 8);
        spns.enable = data[2] === 1;
        if (data.length >= 4 && data[3] !== 0xff) {
          spns.faultFlags = data[3];
          spns.overheat = (data[3] & 0x01) === 1;
        }
      }
      break;

    case PGN.DM1:
    case PGN.DM2: {
      const message = decodeDiagnosticPayload(Array.from(data));
      if (message) {
        spns.lampStatus = data[0];
        const first = message.dtcs[0];
        if (first && !first.cm)
          Object.assign(spns, { spn: first.spn, fmi: first.fmi, occurrence: first.oc });
      }
      break;
    }
  }

  return spns;
}

/**
 * Encode PGN data to raw bytes
 */
export function encodePGNData(pgn: number, data: PGNData): Uint8Array {
  const bytes = new Uint8Array(8).fill(0xff); // Default to 0xFF (not available)

  switch (pgn) {
    case PGN.REQUEST: // 0xEA00 - Request
      // Only 3 bytes needed
      const reqPgn = (data.requestedPGN as number) || 0;
      bytes[0] = reqPgn & 0xff;
      bytes[1] = (reqPgn >> 8) & 0xff;
      bytes[2] = (reqPgn >> 16) & 0xff;
      return bytes.slice(0, 3);

    case PGN.ENGINE_CONTROL_CMD: // 0xEF00 - Engine Control Command
      const targetRpm = data.targetRpm || 0;
      bytes[0] = targetRpm & 0xff;
      bytes[1] = (targetRpm >> 8) & 0xff;
      bytes[2] = data.enable ? 1 : 0;
      bytes[3] = (data.faultFlags as number) || 0; // Fault injection flags
      bytes[4] = 0xff; // Reserved
      bytes[5] = 0xff;
      bytes[6] = 0xff;
      bytes[7] = 0xff;
      break;

    case PGN.EEC1:
      return Uint8Array.from(encodeEEC1(data.engineSpeed ?? 0, data.torque as number | undefined));
    case PGN.ET1:
      return Uint8Array.from(encodeET1((data.coolantTemp as number) ?? 0));
  }

  return bytes;
}

/**
 * Decode a CAN frame to a J1939 message
 */
export function decodeFrame(frame: CANFrame): J1939Message {
  const parsed = parseJ1939Id(frame.id);
  const data = frame.data instanceof Uint8Array ? frame.data : new Uint8Array(frame.data);

  return {
    pgn: parsed.pgn,
    pgnName: getPGNName(parsed.pgn),
    sourceAddress: parsed.sourceAddress,
    destinationAddress: parsed.destinationAddress,
    priority: parsed.priority,
    spns: decodeSPNs(parsed.pgn, data),
    raw: data,
    timestamp: frame.timestamp ?? Date.now(),
  };
}

/**
 * Encode a J1939 message to a CAN frame
 */
export function encodeFrame(
  pgn: number,
  data: PGNData,
  sourceAddress: number,
  priority: number = 6,
  destinationAddress: number = 0xff
): CANFrame {
  const canId = buildJ1939Id(pgn, sourceAddress, priority, destinationAddress);
  const encoded = encodePGNData(pgn, data);

  return {
    id: canId,
    data: encoded,
    isExtended: true,
    timestamp: Date.now(),
  };
}
