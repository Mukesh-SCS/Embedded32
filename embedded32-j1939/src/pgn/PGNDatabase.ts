/**
 * J1939 Parameter Group Number (PGN) Database
 *
 * This is a minimal starting database for common engine/vehicle parameters.
 * Extended database with 500+ PGNs can be added as needed.
 *
 * NOTE: Some PGNs in this database are minimal or proprietary for simulation
 * purposes. Always refer to SAE J1939 documentation for authoritative definitions.
 *
 * Format: PGN (hex) => { name, length in bytes }
 */

export interface PGNInfo {
  name: string;
  length: number;
  description?: string;
}

export const PGN_DATABASE: Record<number, PGNInfo> = {
  // Engine Parameters
  0x00f004: {
    name: 'Electronic Engine Controller 1 (EEC1)',
    length: 8,
    description: 'Engine speed and torque',
  },

  0x00f003: { name: 'Electronic Engine Controller 2 (EEC2)', length: 8 },
  0x00f000: { name: 'Electronic Transmission Controller 1 (ETC1)', length: 8 },
  0x00f005: { name: 'Electronic Transmission Controller 2 (ETC2)', length: 8 },

  // Engine Control Command (Proprietary A - 0xEF00 / 61184)
  // SDK can send this to control engine target RPM
  0x00ef00: {
    name: 'Engine Control Command (Proprietary A)',
    length: 8,
    description:
      'Target RPM command. Bytes 0-1: Target RPM (uint16), Byte 2: Enable (0=ignore, 1=apply)',
  },

  0x00fee9: { name: 'Fuel Consumption (LFC)', length: 8 },
  0x00fef2: {
    name: 'Fuel Economy (FE)',
    length: 8,
    description: 'Fuel rate, instantaneous fuel economy',
  },

  0x00fef1: {
    name: 'Cruise Control/Vehicle Speed (CCVS)',
    length: 8,
    description: 'Vehicle speed, cruise control status',
  },

  0x00fef5: { name: 'Ambient Conditions (AMB)', length: 8 },
  0x00fefc: { name: 'Dash Display (DD)', length: 8 },
  0x00feee: { name: 'Engine Temperature 1 (ET1)', length: 8 },
  0x00f001: { name: 'Electronic Brake Controller 1 (EBC1)', length: 8 },
  0x00fee5: { name: 'Engine Hours, Revolutions', length: 8 },
  0x00feef: { name: 'Engine Fluid Level/Pressure 1', length: 8 },
  0x00fe6c: { name: 'Tachograph (TCO1)', length: 8 },

  // Diagnostics
  0x00feca: {
    name: 'Active Diagnostic Trouble Code (DTC)',
    length: 8,
    description: 'Current fault codes',
  },

  0x00fecb: {
    name: 'Previously Active Diagnostic Trouble Code',
    length: 8,
    description: 'Historical fault codes',
  },

  0x00ff00: { name: 'Proprietary B', length: 8 },

  // Address Management
  0x00ee00: {
    name: 'Address Claimed',
    length: 8,
    description: 'Device claims a source address',
  },

  0x00ea00: {
    name: 'Request',
    length: 3,
    description: 'Request a specific PGN from one or all devices',
  },

  // Multi-packet Messaging
  0x00ec00: { name: 'Transport Protocol - Connection Management (TP.CM)', length: 8 },
  0x00eb00: { name: 'Transport Protocol - Data Transfer (TP.DT)', length: 8 },
};

/**
 * Get PGN info by number
 */
export function getPGNInfo(pgn: number): PGNInfo | undefined {
  return PGN_DATABASE[pgn];
}

/**
 * Get all known PGNs
 */
export function getAllPGNs(): number[] {
  return Object.keys(PGN_DATABASE).map((k) => parseInt(k, 10));
}

/**
 * Format a PGN as a hex string with leading zeros
 */
export function formatPGN(pgn: number): string {
  return `0x${pgn.toString(16).toUpperCase().padStart(5, '0')}`;
}
