/**
 * Embedded32 SDK - J1939 Message API
 * High-level API for creating and parsing J1939 messages
 */

import {
  encodeEEC1,
  encodeET1,
  encodeETC2,
  encodeDM1,
  decodeDiagnosticPayload,
  decodeSPNValue,
  type DecodedJ1939Message,
} from '@embedded32/j1939';

/**
 * J1939 Message Builder
 */
export class J1939MessageBuilder {
  /**
   * Create engine speed message (EEC1 - PGN 0xF004)
   */
  static createEngineSpeed(rpm: number, sa: number = 0): any {
    return {
      pgn: 0xf004,
      sa,
      priority: 3,
      data: encodeEEC1(rpm),
    };
  }

  /**
   * Create transmission gear message (ETC2 - PGN 0xF005)
   */
  static createTransmissionGear(gear: number, sa: number = 0): any {
    return {
      pgn: 0xf005,
      sa,
      priority: 3,
      data: encodeETC2(gear),
    };
  }

  /**
   * Create engine temperature message (PGN 0xFEEE)
   */
  static createEngineTemperature(celsius: number, sa: number = 0): any {
    return {
      pgn: 0xfeee,
      sa,
      priority: 3,
      data: encodeET1(celsius),
    };
  }

  /**
   * Create DM1 fault message (PGN 0xFECA)
   */
  static createDM1Fault(spn: number, fmi: number, occurrence: number = 1, sa: number = 0): any {
    return {
      pgn: 0xfeca,
      sa,
      priority: 3,
      data: encodeDM1(spn, fmi, occurrence),
    };
  }
}

/**
 * J1939 Message Parser
 */
export class J1939MessageParser {
  /**
   * Parse engine speed
   */
  static parseEngineSpeed(msg: DecodedJ1939Message): number {
    if (msg.pgn !== 0xf004) throw new Error('Not an EEC1 message');
    return decodeSPNValue(190, msg.raw, 3).value;
  }

  /**
   * Parse transmission gear
   */
  static parseTransmissionGear(msg: DecodedJ1939Message): number {
    if (msg.pgn !== 0xf005) throw new Error('Not an ETC2 message');
    return decodeSPNValue(523, msg.raw, 3).value;
  }

  /**
   * Parse engine temperature (°C)
   */
  static parseEngineTemperature(msg: DecodedJ1939Message): number {
    if (msg.pgn !== 0xfeee) throw new Error('Not an engine temperature message');
    return decodeSPNValue(110, msg.raw).value;
  }

  /**
   * Parse DM1 fault
   */
  static parseDM1Fault(msg: DecodedJ1939Message): {
    fmi: number;
    spn: number;
    occurrence: number;
  } {
    if (msg.pgn !== 0xfeca) throw new Error('Not a DM1 message');
    const dtc = decodeDiagnosticPayload(msg.raw)?.dtcs[0];
    if (!dtc || dtc.cm) throw new Error('Expected a modern DM1 fault');
    return { fmi: dtc.fmi, spn: dtc.spn, occurrence: dtc.oc };
  }
}

export default { J1939MessageBuilder, J1939MessageParser };
