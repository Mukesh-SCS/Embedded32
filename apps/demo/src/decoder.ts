import { parseJ1939Id } from '../../../embedded32-j1939/src/id/J1939Id';
import { readDiagnosticPayload as decodeDiagnosticPayload } from '../../../embedded32-j1939/src/dm/wire';
import { decodeSPNValue, describeFMI } from '../../../embedded32-j1939/src/spn/SPNDecoder';
import { processBamFrame, createBamState, type BamState } from './bam';
import type { DecodedFrame, DecodedSignal, TraceFrame } from './types';

/**
 * Browser-safe J1939 decoder - a teaching subset. NOT a complete J1939 implementation.
 */

export type ParsedId = {
  priority: number;
  pgn: number;
  pf: number;
  ps: number;
  sa: number;
  dp: number;
  destinationAddress: number;
  isBroadcast: boolean;
};

const ECU_NAMES: Record<number, string> = {
  0x00: 'Engine ECU',
  0x03: 'Transmission ECU',
  0x17: 'Dashboard ECU',
  0xf9: 'Diagnostic Tool',
  0xfa: 'Diagnostic Tool',
  0xff: 'Global / Broadcast',
};

type Context = { sessions: Map<number, BamState>; last: BamState };
function context(): Context {
  return { sessions: new Map(), last: createBamState() };
}
let shared = context();
export function resetBamState() {
  shared = context();
}
export function getBamState() {
  return shared.last;
}
export function createDecoder() {
  const local = context();
  return (frame: TraceFrame) => decode(frame, local);
}
export function parseId(id: number): ParsedId {
  const { priority, pgn, dp, pf, ps, sa } = parseJ1939Id(id);
  return {
    priority,
    pgn,
    dp,
    pf,
    ps,
    sa,
    destinationAddress: pf < 240 ? ps : 255,
    isBroadcast: pf >= 240 || ps === 255,
  };
}

function le(bytes: number[], start: number, length: number): number {
  let value = 0;
  for (let i = 0; i < length && start + i < bytes.length; i++) {
    value |= (bytes[start + i] & 0xff) << (i * 8);
  }
  return value >>> 0;
}

function signal(label: string, value: string, unit?: string): DecodedSignal {
  return { label, value, unit };
}

function reading(b: number[], label: string, spn: number, start: number, digits = 0) {
  const field = decodeSPNValue(spn, b, start);
  return [
    field.isValid ? signal(label, field.value.toFixed(digits), field.units) : signal(label, 'N/A'),
  ];
}
function diagnostics(b: number[]) {
  const message = decodeDiagnosticPayload(b);
  if (!message) return [signal('Diagnostic payload', 'Incomplete')];
  const { dtcs, lamps } = message;
  const signals = [
    signal(
      'Lamp Status',
      Object.entries(lamps)
        .filter(([k, v]) => v === true && k !== 'reserved')
        .map(([key]) => key)
        .join(', ') || 'None on'
    ),
  ];
  if (!dtcs.length) signals.push(signal('DTCs', 'None'));
  dtcs.forEach((dtc, i) => {
    const label = 'DTC ' + (i + 1) + ': ';
    signals.push(
      signal(label + 'SPN', dtc.cm ? 'Legacy CM=1' : String(dtc.spn)),
      signal(label + 'FMI', dtc.fmi + ' - ' + describeFMI(dtc.fmi)),
      signal(label + 'Occurrence Count', dtc.oc === 127 ? 'N/A' : String(dtc.oc))
    );
  });
  return signals;
}
type Decoder = {
  name: string;
  decode: (bytes: number[], parsed: ParsedId) => DecodedSignal[];
  isFault?: boolean;
  explain?: (bytes: number[], parsed: ParsedId, signals: DecodedSignal[]) => string;
};

const PGN_DECODERS: Record<number, Decoder> = {
  0xf004: {
    name: 'EEC1 - Electronic Engine Controller 1',
    decode: (b) => reading(b, 'Engine Speed', 190, 3, 1),
    explain: () => 'SPN 190 uses bytes 4 and 5, low byte first. Multiply by 0.125 to get rpm.',
  },
  0xfeee: {
    name: 'ET1 - Engine Temperature 1',
    decode: (b) => reading(b, 'Coolant Temperature', 110, 0),
    explain: () => 'SPN 110 uses byte 1. Subtract 40 for degrees Celsius.',
  },
  0xfef5: {
    name: 'AMB - Ambient Conditions',
    decode: (b) => reading(b, 'Barometric Pressure', 108, 0, 1),
  },
  0xf000: {
    name: 'ETC1 - Electronic Transmission Controller 1',
    decode: (b) => reading(b, 'Output Shaft Speed', 191, 1, 1),
  },
  0xf005: {
    name: 'ETC2 - Electronic Transmission Controller 2',
    decode: (b) => reading(b, 'Current Gear', 523, 3),
  },
  0xfef1: {
    name: 'CCVS1 - Cruise Control/Vehicle Speed',
    decode: (b) => reading(b, 'Vehicle Speed', 84, 1, 2),
  },
  0xea00: {
    name: 'Request',
    decode: (b) => [
      signal(
        'Requested PGN',
        b.length >= 3 ? '0x' + le(b, 0, 3).toString(16).toUpperCase() : 'Incomplete'
      ),
    ],
  },
  0xfeca: {
    name: 'DM1 - Active Diagnostic Trouble Codes',
    decode: diagnostics,
    explain: (_, __, signals) =>
      signals.some((s) => s.label.includes('SPN'))
        ? 'The ECU reports one or more active faults.'
        : 'No complete active fault code in this frame.',
  },
  0xfecb: { name: 'DM2 - Previously Active Diagnostic Trouble Codes', decode: diagnostics },
  0xee00: {
    name: 'Address Claimed (PGN 60928)',
    decode: (b) => {
      const name = b.map((x) => x.toString(16).padStart(2, '0')).join(' ');
      const identity = le(b, 0, 4);
      return [
        signal('NAME (8 bytes)', name),
        signal('Identity Number', String(identity & 0x1fffff)),
        signal('Manufacturer Code', String((identity >>> 21) & 0x7ff)),
      ];
    },
    explain: () =>
      'Address Claimed announces a device NAME on the bus. Two devices claiming the same source address must arbitrate by NAME priority.',
  },
  0xec00: {
    name: 'TP.CM - Connection Management',
    decode: (b) => {
      const ctrl = b[0] ?? 0;
      if (ctrl === 32) {
        return [
          signal('Control', 'BAM (32)'),
          signal('Total Bytes', String(b[1] | (b[2] << 8))),
          signal('Packet Count', String(b[3] ?? 0)),
          signal('Transported PGN', `0x${le(b, 5, 3).toString(16).toUpperCase()}`),
        ];
      }
      return [signal('Control', String(ctrl))];
    },
    explain: () => 'Transport Protocol Connection Management announces a multi-packet transfer.',
  },
  0xeb00: {
    name: 'TP.DT - Data Transfer',
    decode: (b) => [
      signal('Sequence', String(b[0] ?? 0)),
      signal(
        'Data',
        b
          .slice(1)
          .map((x) => x.toString(16).padStart(2, '0'))
          .join(' ')
      ),
    ],
    explain: () =>
      'Transport Protocol Data Transfer carries one sequence of a multi-packet message.',
  },
};

const PGN_NAMES: Record<number, string> = {
  0xf004: 'EEC1',
  0xfeee: 'ET1',
  0xfef5: 'AMB',
  0xf000: 'ETC1',
  0xfef1: 'CCVS1',
  0xfeca: 'DM1',
  0xee00: 'Address Claimed',
  0xec00: 'TP.CM',
  0xeb00: 'TP.DT',
};

export function decodeFrame(frame: TraceFrame): DecodedFrame {
  return decode(frame, shared);
}
function decode(frame: TraceFrame, context: Context): DecodedFrame {
  const id = parseInt(frame.id, 16) >>> 0;
  if (
    frame.extended === false ||
    (frame.extended === undefined && frame.id.replace(/^0x/i, '').length <= 3 && id <= 0x7ff)
  ) {
    return {
      timestampMs: frame.timestampMs,
      rawId: frame.id,
      frameFormat: 'standard',
      rawDataHex: frame.data.map((b) => b.toString(16).padStart(2, '0')).join(' '),
      name: 'Standard CAN',
      signals: [],
      isFault: false,
      isKnown: false,
      explanation: 'An 11-bit CAN frame has no J1939 PGN or source address.',
      ecuName: 'Unspecified',
      pgn: -1,
      pgnHex: '',
      sourceAddress: -1,
      destinationAddress: -1,
      priority: -1,
      dataPage: -1,
      pf: -1,
      ps: -1,
      isBroadcast: false,
    };
  }
  const parsed = parseId(id);
  const decoder = PGN_DECODERS[parsed.pgn];
  const name =
    decoder?.name ?? PGN_NAMES[parsed.pgn] ?? `PGN 0x${parsed.pgn.toString(16).toUpperCase()}`;
  const signals = decoder ? decoder.decode(frame.data, parsed) : [];

  if (
    parsed.ps === 255 &&
    ((parsed.pgn === 0xec00 && frame.data[0] === 32) || parsed.pgn === 0xeb00)
  ) {
    const bamState = processBamFrame(
      context.sessions.get(parsed.sa) ?? createBamState(),
      parsed.pgn,
      frame.data
    );
    context.last = bamState;
    if (bamState.status === 'announced') context.sessions.set(parsed.sa, bamState);
    else context.sessions.delete(parsed.sa);
    if (bamState.status === 'complete') {
      if ([0xfeca, 0xfecb].includes(bamState.transportedPgn))
        signals.push(...diagnostics(bamState.assembledPayload));
      signals.push(signal('BAM Status', 'Complete'));
      signals.push(signal('Assembled Bytes', String(bamState.assembledPayload.length)));
    } else if (bamState.status === 'announced') {
      signals.push(signal('BAM Progress', `${bamState.completionPercent}%`));
    } else if (bamState.status === 'error') {
      signals.push(signal('BAM Error', bamState.errors.join('; ')));
    }
  }

  const ecuName = ECU_NAMES[parsed.sa] ?? `ECU 0x${parsed.sa.toString(16).padStart(2, '0')}`;
  const explanation =
    decoder?.explain?.(frame.data, parsed, signals) ??
    (decoder
      ? `Known ${name} message from ${ecuName}.`
      : `Unknown PGN 0x${parsed.pgn.toString(16).toUpperCase()} from source address 0x${parsed.sa.toString(16).padStart(2, '0')}.`);

  return {
    timestampMs: frame.timestampMs,
    rawId: frame.id,
    priority: parsed.priority,
    dataPage: parsed.dp,
    pf: parsed.pf,
    ps: parsed.ps,
    pgn: parsed.pgn,
    pgnHex: `0x${parsed.pgn.toString(16).toUpperCase().padStart(4, '0')}`,
    sourceAddress: parsed.sa,
    destinationAddress: parsed.destinationAddress,
    isBroadcast: parsed.isBroadcast,
    frameFormat: 'extended',
    rawDataHex: frame.data.map((b) => b.toString(16).padStart(2, '0')).join(' '),
    ecuName,
    name,
    signals,
    isFault:
      (parsed.pgn === 0xfeca ||
        (parsed.pgn === 0xeb00 && context.last.transportedPgn === 0xfeca)) &&
      signals.some((s) => s.label.includes('SPN')),
    isKnown: Boolean(decoder),
    explanation,
  };
}
