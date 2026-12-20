import { readDiagnosticPayload } from './wire.js';
import { getSPNInfo, describeFMI } from '../spn/SPNDecoder.js';

export const PGN_DM1 = 0xfeca;
export const PGN_DM2 = 0xfecb;

/**
 * Diagnostic Trouble Code (DTC) representation
 */
export interface DiagnosticTroubleCode {
  spn: number; // Suspect Parameter Number (19 bits)
  fmi: number; // Failure Mode Indicator (5 bits)
  cm: number; // Conversion Method (1 bit, legacy if set)
  oc: number; // Occurrence count (7 bits)
  spnDescription?: string; // Human-readable SPN name
  fmiDescription?: string; // Human-readable FMI name
}

/**
 * DM1 Message structure
 */
export interface DM1Message {
  pgn: number; // Should be 0xFECA
  sourceAddress: number; // Device that sent this
  timestamp?: number; // When message was received
  lamps: LampStatus; // Lamp status flags
  activeDTCs: DiagnosticTroubleCode[]; // Active fault codes
}

/**
 * DM2 Message structure (same as DM1 but for previously active codes)
 */
export interface DM2Message {
  pgn: number;
  sourceAddress: number;
  timestamp?: number;
  lamps: LampStatus;
  previouslyActiveDTCs: DiagnosticTroubleCode[];
}

/**
 * Lamp status flags (from byte 0 of DM message)
 */
export interface LampStatus {
  mil: boolean; // Malfunction Indicator Lamp
  flash: boolean; // Flash lamp at specified rate
  amber: boolean; // Amber warning lamp
  protect: boolean; // Protect lamp / Red indicator
  redStop?: boolean;
  reserved: number; // Retained for compatibility
}

export function decodeDiagnosticPayload(data: number[]) {
  const decoded = readDiagnosticPayload(data);
  if (!decoded) return null;
  for (const dtc of decoded.dtcs) {
    dtc.spnDescription = dtc.cm
      ? 'Legacy CM=1 (raw field)'
      : (getSPNInfo(dtc.spn)?.name ?? `Unknown SPN ${dtc.spn}`);
    dtc.fmiDescription = describeFMI(dtc.fmi);
  }
  return decoded;
}

/**
 * Diagnostics Manager
 *
 * Handles DM1 and DM2 message parsing, tracking active/previously active DTCs
 */
export class DiagnosticsManager {
  private activeDTCs: Map<string, DM1Message> = new Map();
  private previousDTCs: Map<string, DM2Message> = new Map();
  private allMessages: (DM1Message | DM2Message)[] = [];

  /**
   * Process incoming DM1 message (active DTCs)
   */
  processDM1(sourceAddress: number, data: number[]): DM1Message | null {
    const decoded = decodeDiagnosticPayload(data);
    if (!decoded) return null;
    const { lamps, dtcs: activeDTCs } = decoded;

    const message: DM1Message = {
      pgn: PGN_DM1,
      sourceAddress,
      timestamp: Date.now(),
      lamps,
      activeDTCs,
    };

    const key = `dm1_${sourceAddress}`;
    this.activeDTCs.set(key, message);
    this.allMessages.push(message);

    return message;
  }

  /**
   * Process incoming DM2 message (previously active DTCs)
   */
  processDM2(sourceAddress: number, data: number[]): DM2Message | null {
    const decoded = decodeDiagnosticPayload(data);
    if (!decoded) return null;
    const { lamps, dtcs: previouslyActiveDTCs } = decoded;

    const message: DM2Message = {
      pgn: PGN_DM2,
      sourceAddress,
      timestamp: Date.now(),
      lamps,
      previouslyActiveDTCs,
    };

    const key = `dm2_${sourceAddress}`;
    this.previousDTCs.set(key, message);
    this.allMessages.push(message);

    return message;
  }

  /**
   * Get all active DTCs from specific device
   */
  getActiveDTCs(sourceAddress?: number): DiagnosticTroubleCode[] {
    const dtcs: DiagnosticTroubleCode[] = [];

    for (const message of this.activeDTCs.values()) {
      if (sourceAddress === undefined || message.sourceAddress === sourceAddress) {
        dtcs.push(...message.activeDTCs);
      }
    }

    return dtcs;
  }

  /**
   * Get diagnostic summary for all devices
   */
  getSummary(): DiagnosticsSummary {
    const allActiveDTCs = this.getActiveDTCs();
    const devices = new Set<number>();
    const lampStates: Record<string, number> = {
      redStop: 0,
      mil: 0,
      flash: 0,
      amber: 0,
      protect: 0,
    };

    for (const [, message] of this.activeDTCs.entries()) {
      devices.add(message.sourceAddress);
      if (message.lamps.redStop) lampStates.redStop++;
      if (message.lamps.mil) lampStates.mil++;
      if (message.lamps.flash) lampStates.flash++;
      if (message.lamps.amber) lampStates.amber++;
      if (message.lamps.protect) lampStates.protect++;
    }

    return {
      totalActiveDTCs: allActiveDTCs.length,
      deviceCount: devices.size,
      lampStatus: lampStates,
      hasCriticalFaults: lampStates.redStop > 0 || lampStates.mil > 0 || lampStates.protect > 0,
    };
  }

  /**
   * Format DTC for display
   */
  formatDTC(dtc: DiagnosticTroubleCode): string {
    return `SPN ${dtc.spn} (${dtc.spnDescription}) / FMI ${dtc.fmi} (${dtc.fmiDescription})`;
  }

  /**
   * Clear all stored messages (for testing/reset)
   */
  clearAll(): void {
    this.activeDTCs.clear();
    this.previousDTCs.clear();
    this.allMessages = [];
  }
}

interface DiagnosticsSummary {
  totalActiveDTCs: number;
  deviceCount: number;
  lampStatus: Record<string, number>;
  hasCriticalFaults: boolean;
}
