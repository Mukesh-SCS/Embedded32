/**
 * SPN (Suspect Parameter Number) Database and Decoder
 *
 * SPNs are standardized parameter identifiers used in J1939 diagnostics.
 * This module provides:
 * - SPN metadata (name, units, scaling)
 * - Raw byte-to-value conversion with scaling
 * - Bitfield extraction
 * - Offset and resolution handling
 *
 * This educational subset covers the signals below.
 */

/**
 * SPN Information Structure
 */
export interface SPNInfo {
  spn: number; // SPN number
  name: string; // Human-readable name
  units: string; // Measurement units
  resolution: number; // Resolution (scaling factor)
  offset: number; // Offset for raw value
  minValue: number; // Minimum valid value
  maxValue: number; // Maximum valid value
  length: number; // Byte length in CAN frame
  byteOrder: 'little-endian' | 'big-endian';
  bitPosition?: number; // Bit position (for bitfield SPNs)
  bitLength?: number; // Number of bits (for bitfield SPNs)
  faultCodes: number[]; // Valid FMI codes
}

/**
 * Decoded SPN Value
 */
export interface DecodedSPNValue {
  spn: number;
  name: string;
  value: number;
  units: string;
  isValid: boolean;
  isError: boolean; // 0xFF or 0xFFFF indicates invalid/not available
}

/**
 * SPN Database (Phase 1 - Common SPNs)
 * Full J1939-71 database with 8000+ SPNs is planned for Phase 2
 */
function metric(
  spn: number,
  name: string,
  units: string,
  length: 1 | 2,
  resolution: number,
  offset = 0
): SPNInfo {
  return {
    spn,
    name,
    units,
    length,
    resolution,
    offset,
    minValue: offset,
    maxValue: (length === 1 ? 250 : 0xfaff) * resolution + offset,
    byteOrder: 'little-endian',
    faultCodes: [],
  };
}

const SPN_DATABASE: Record<number, SPNInfo> = {
  // Engine RPM / Speed
  190: {
    spn: 190,
    name: 'Engine Speed',
    units: 'rpm',
    resolution: 0.125,
    offset: 0,
    minValue: 0,
    maxValue: 8031.875,
    length: 2,
    byteOrder: 'little-endian',
    faultCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  },

  110: metric(110, 'Engine Coolant Temperature', '°C', 1, 1, -40),
  108: metric(108, 'Barometric Pressure', 'kPa', 1, 0.5),
  84: metric(84, 'Wheel-Based Vehicle Speed', 'km/h', 2, 1 / 256),
  513: metric(513, 'Actual Engine Percent Torque', '%', 1, 1, -125),
  512: metric(512, 'Driver Demand Engine Percent Torque', '%', 1, 1, -125),
  100: metric(100, 'Engine Oil Pressure', 'kPa', 1, 4),
  92: metric(92, 'Engine Percent Load at Current Speed', '%', 1, 1),
  183: metric(183, 'Engine Fuel Rate', 'L/h', 2, 0.05),
  168: metric(168, 'Battery Potential', 'V', 2, 0.05),
  191: metric(191, 'Transmission Output Shaft Speed', 'rpm', 2, 0.125),
  523: metric(523, 'Transmission Current Gear', 'gear', 1, 1, -125),
  524: metric(524, 'Transmission Selected Gear', 'gear', 1, 1, -125),
  96: metric(96, 'Fuel Level 1', '%', 1, 0.4),
  91: metric(91, 'Accelerator Pedal Position 1', '%', 1, 0.4),
};

/**
 * Get SPN information by SPN number
 */
export function getSPNInfo(spn: number): SPNInfo | undefined {
  return SPN_DATABASE[spn];
}

/**
 * Get all registered SPNs
 */
export function getAllSPNs(): number[] {
  return Object.keys(SPN_DATABASE).map((key) => parseInt(key, 10));
}

/**
 * Decode raw bytes to SPN value with scaling
 *
 * @param spn - SPN number
 * @param bytes - Raw byte array from CAN frame
 * @param startByte - Starting byte index (default 0)
 * @returns Decoded value with units
 */
export function decodeSPNValue(
  spn: number,
  bytes: number[],
  startByte: number = 0
): DecodedSPNValue {
  const info = getSPNInfo(spn);

  if (!info) {
    return {
      spn,
      name: `Unknown SPN ${spn}`,
      value: 0,
      units: 'unknown',
      isValid: false,
      isError: true,
    };
  }

  // Extract raw value based on byte length
  let rawValue = 0;
  const endByte = Math.min(startByte + info.length, bytes.length);

  if (info.byteOrder === 'little-endian') {
    for (let i = startByte; i < endByte; i++) {
      rawValue |= (bytes[i] & 0xff) << ((i - startByte) * 8);
    }
  } else {
    for (let i = startByte; i < endByte; i++) {
      rawValue = (rawValue << 8) | (bytes[i] & 0xff);
    }
  }

  const scaledValue = rawValue * info.resolution + info.offset;
  const isValid =
    Number.isInteger(startByte) &&
    startByte >= 0 &&
    endByte === startByte + info.length &&
    Array.from(bytes.slice(startByte, endByte)).every(
      (b) => Number.isInteger(b) && b >= 0 && b <= 255
    ) &&
    scaledValue >= info.minValue &&
    scaledValue <= info.maxValue;
  const isError = !isValid;

  return {
    spn,
    name: info.name,
    value: isValid ? scaledValue : NaN,
    units: info.units,
    isValid,
    isError,
  };
}

/**
 * Decode multiple SPNs from a CAN frame
 *
 * @param frame - CAN frame data
 * @param spnList - Array of {spn, startByte} to decode
 * @returns Array of decoded values
 */
export function decodeSPNsFromFrame(
  frame: number[],
  spnList: Array<{ spn: number; startByte: number }>
): DecodedSPNValue[] {
  return spnList.map(({ spn, startByte }) => decodeSPNValue(spn, frame, startByte));
}

/**
 * Validate SPN value is within expected range
 */
export function validateSPNValue(spn: number, value: number): boolean {
  const info = getSPNInfo(spn);
  if (!info) return false;

  return value >= info.minValue && value <= info.maxValue;
}

/**
 * Format SPN value for display
 */
export function formatSPNValue(decoded: DecodedSPNValue): string {
  if (!decoded.isValid) {
    return `${decoded.name}: [ERROR/NOT AVAILABLE]`;
  }

  return `${decoded.name}: ${decoded.value.toFixed(2)} ${decoded.units}`;
}

/**
 * Convert FMI code to human-readable description for an SPN
 *
 * Note: Some SPNs have custom FMI interpretations.
 * This provides generic mappings.
 */
export function describeFMI(fmi: number): string {
  const fmiDescriptions: Record<number, string> = {
    0: 'Data Valid But Above Normal Operating Range',
    1: 'Data Valid But Below Normal Operating Range',
    2: 'Erratic or intermittent data',
    3: 'Voltage above normal',
    4: 'Voltage below normal',
    5: 'Current below normal',
    6: 'Current above normal',
    7: 'Mechanical system not responding',
    8: 'Abnormal frequency or pulse width',
    9: 'Abnormal update rate',
    10: 'Abnormal rate of change',
    11: 'Root cause unknown',
    12: 'Faulty device or component',
    13: 'Out of calibration',
    14: 'Special instructions',
    15: 'Above normal, least severe',
    16: 'Above normal, moderate',
    17: 'Below normal, least severe',
    18: 'Below normal, moderate',
    19: 'Network data error',
    20: 'Data drifted high',
    21: 'Data drifted low',
    31: 'Condition exists',
  };

  return fmiDescriptions[fmi] || `Reserved FMI ${fmi}`;
}
