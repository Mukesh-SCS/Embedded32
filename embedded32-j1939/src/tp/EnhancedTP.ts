/**
 * J1939 Transport Protocol - Enhanced Features
 *
 * This module extends the basic J1939TransportProtocol with:
 * - Event-driven callbacks (onMessageComplete, onError)
 * - Automatic timeout handling
 * - Session state tracking
 * - Real-world robustness features
 */

import {
  J1939TransportProtocol,
  parseBAM,
  parseCTS,
  parseRTS,
  parseEndOfMessage,
  PGN_TP_BAM,
  PGN_TP_CM,
} from './TransportProtocol.js';

/**
 * Reassembled multi-packet message
 */
export interface ReassembledMessage {
  pgn: number;
  sourceAddress: number;
  destinationAddress?: number; // For RTS/CTS (point-to-point)
  data: number[];
  timestamp: number;
  totalFrames: number;
  assemblyTimeMs: number;
  isBroadcast: boolean; // true = BAM, false = RTS/CTS
}

/**
 * TP session event callbacks
 */
export interface TPEventCallbacks {
  onBAMStart?: (pgn: number, totalBytes: number) => void;
  onMessageComplete?: (msg: ReassembledMessage) => void;
  onRTSReceived?: (pgn: number, sa: number) => void;
  onCTSSent?: (pgn: number, sa: number) => void;
  onError?: (error: TPError) => void;
  onSessionTimeout?: (pgn: number, sa: number) => void;
}

/**
 * Transport Protocol errors
 */
export interface TPError {
  code: 'BAM_TIMEOUT' | 'RTS_TIMEOUT' | 'CTS_TIMEOUT' | 'ASSEMBLY_FAILED' | 'INVALID_PACKET';
  pgn: number;
  sourceAddress: number;
  message: string;
}

/**
 * Enhanced Transport Protocol Manager with event handling
 */
export class EnhancedJ1939TP {
  private callbacks: TPEventCallbacks = {};
  private readonly sessions = new Map<
    number,
    {
      tp: J1939TransportProtocol;
      pgn: number;
      da: number;
      start: number;
      last: number;
      total: number;
      packets: number;
    }
  >();
  private readonly timer = setInterval(() => this.expire(), 1000);
  constructor() {
    this.timer.unref?.();
  }
  private expire() {
    for (const [sa, session] of this.sessions) {
      if (Date.now() - session.last > 5000) {
        this.sessions.delete(sa);
        this.callbacks.onSessionTimeout?.(session.pgn, sa);
      }
    }
  }

  /**
   * Register event callbacks
   */
  on(event: keyof TPEventCallbacks, callback: any): void {
    (this.callbacks as any)[event] = callback;
  }

  /**
   * Process incoming TP control message (BAM or RTS/CTS)
   */
  processControlMessage(
    _canId: number,
    data: number[],
    sourceAddress: number,
    destinationAddress: number
  ): void {
    if (data.length < 8) {
      this.triggerError({
        code: 'INVALID_PACKET',
        pgn: 0,
        sourceAddress,
        message: 'Invalid TP control message length',
      });
      return;
    }

    this.expire();
    try {
      if (
        data.length !== 8 ||
        Array.from(data).some((v) => !Number.isInteger(v) || v < 0 || v > 255)
      )
        throw new Error('Invalid control frame');
      if (data[0] === 32 || data[0] === 16) {
        const bam = data[0] === 32;
        const {
          pgn,
          messageLength: total,
          numberOfPackets: packets,
        } = bam ? parseBAM(data) : parseRTS(data, destinationAddress);
        if (
          total < 9 ||
          total > 1785 ||
          packets !== Math.ceil(total / 7) ||
          pgn > 0x3ffff ||
          bam !== (destinationAddress === 255)
        )
          throw new Error('Invalid transport announcement');
        const tp = new J1939TransportProtocol();
        if (bam) tp.startBAM(pgn, total, packets);
        else tp.startRTS(pgn, total, packets, destinationAddress);
        const now = Date.now();
        this.sessions.set(sourceAddress, {
          tp,
          pgn,
          da: destinationAddress,
          start: now,
          last: now,
          total,
          packets,
        });
        if (bam) this.callbacks.onBAMStart?.(pgn, total);
        else this.callbacks.onRTSReceived?.(pgn, sourceAddress);
      } else if (data[0] === 17) {
        const cts = parseCTS(data);
        const s = this.sessions.get(destinationAddress);
        if (!s || s.da !== sourceAddress || s.pgn !== cts.pgn) throw new Error('Unmatched CTS');
        s.tp.processCTS(s.pgn, s.da, cts);
        s.last = Date.now();
        this.callbacks.onCTSSent?.(cts.pgn, sourceAddress);
      } else if (data[0] === 19) {
        // An acknowledgement contains no payload and must never manufacture one.
        parseEndOfMessage(data, destinationAddress);
      } else if (data[0] === 255) {
        for (const [sender, session] of this.sessions) {
          if (
            (sender === sourceAddress && session.da === destinationAddress) ||
            (sender === destinationAddress && session.da === sourceAddress)
          )
            this.sessions.delete(sender);
        }
      } else throw new Error('Unknown control byte');
    } catch (error) {
      this.triggerError({ code: 'INVALID_PACKET', pgn: 0, sourceAddress, message: String(error) });
    }
  }

  /** Observe one transfer per sender. Emit only the bytes actually received. */
  processDataFrame(pgn: number, packetNumber: number, data: number[], sourceAddress: number): void {
    this.expire();
    const s = this.sessions.get(sourceAddress);
    if (!s || s.pgn !== pgn || data.length !== 7) {
      this.triggerError({
        code: 'INVALID_PACKET',
        pgn,
        sourceAddress,
        message: 'No matching transfer or invalid frame length',
      });
      return;
    }
    const isBroadcast = s.da === 255;
    const session = isBroadcast
      ? s.tp.addBAMPacket(pgn, packetNumber, data)
      : s.tp.addRTSPacket(pgn, s.da, packetNumber, data);
    if (!session) {
      this.triggerError({
        code: 'INVALID_PACKET',
        pgn,
        sourceAddress,
        message: 'Invalid sequence or bytes',
      });
      return;
    }
    s.last = Date.now();
    if (session.complete) {
      this.sessions.delete(sourceAddress);
      this.callbacks.onMessageComplete?.({
        pgn,
        sourceAddress,
        destinationAddress: s.da,
        data: session.assembledData,
        timestamp: s.last,
        totalFrames: s.packets,
        assemblyTimeMs: s.last - s.start,
        isBroadcast,
      });
    }
  }

  destroy() {
    clearInterval(this.timer);
    this.sessions.clear();
  }
  getStatus() {
    const activeBamSessions = Array.from(this.sessions.values()).filter((s) => s.da === 255).length;
    return { activeBamSessions, activeRtsSessions: this.sessions.size - activeBamSessions };
  }
  private triggerError(error: TPError) {
    this.callbacks.onError?.(error);
  }
}

/**
 * Helper: Check if a PGN is a TP control message
 */
export function isTPControlMessage(pgn: number): boolean {
  return pgn === PGN_TP_BAM || pgn === PGN_TP_CM;
}

/**
 * Helper: Extract data frame sequence number from CAN data
 * Data frames have format: [SequenceNumber, Data(7 bytes)]
 */
export function extractTPSequenceNumber(data: number[]): number {
  return data[0];
}

/**
 * Helper: Extract data portion from TP data frame
 */
export function extractTPData(data: number[]): number[] {
  return data.slice(1, 8);
}
