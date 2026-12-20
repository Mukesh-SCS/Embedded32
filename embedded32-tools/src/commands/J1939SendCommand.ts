import { BaseCommand } from './BaseCommand.js';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { VirtualCANPort } from '@embedded32/can';
import { buildJ1939Id, isPDU1 } from '@embedded32/j1939';
import { hexField, positive } from './Observe.js';
import { formatMonitorLine } from './MonitorCommand.js';

/** Local loopback exercise. Never opens a physical interface. */
export class J1939SendCommand extends BaseCommand {
  constructor() {
    super('j1939-send');
  }
  getHelp() {
    return `embedded32-tools j1939 send --pgn F004 --data "FF FF FF E0 2E FF FF FF" --sa 00
Local virtual loopback only. Set --iface sim or omit the option.
--sa HEX --da HEX (PDU1 only) --priority 0..7 --repeat N --interval MS`;
  }
  async execute() {
    const str = { type: 'string' } as const;
    const { values: v } = parseArgs({
      args: this.args,
      options: {
        iface: str,
        sa: str,
        da: str,
        pgn: str,
        priority: str,
        data: str,
        repeat: str,
        interval: str,
      },
    });
    if ((v.iface ?? 'sim') !== 'sim')
      throw new Error('Only --iface sim is supported for this local loopback exercise.');
    if (!v.pgn || !v.data) throw new Error('Provide --pgn and --data. See --help');
    const pgn = hexField(v.pgn, 'pgn', 0x3ffff);
    if (isPDU1(pgn) ? (pgn & 255) !== 0 : v.da !== undefined)
      throw new Error('For PDU1 use a PGN ending in 00 and a separate --da. Omit --da for PDU2.');
    const sa = hexField(v.sa ?? '80', 'sa', 253),
      da = hexField(v.da ?? 'FF', 'da', 255);
    const priority = Number(v.priority ?? 3);
    if (!Number.isInteger(priority) || priority < 0 || priority > 7)
      throw new Error('Priority must be 0 to 7');
    const data = v.data
      .trim()
      .split(/\s+/)
      .map((b) => hexField(b, 'data byte', 255));
    if (data.length > 8) throw new Error('Provide 1 to 8 bytes');
    const repeat = positive(v.repeat ?? '1', 'repeat', 10000);
    const interval = positive(v.interval ?? '100', 'interval', 60000);
    const id = buildJ1939Id({ pgn, priority, sa, da });
    const bus = new VirtualCANPort('practice');
    bus.onFrame((f) => console.log('SIM LOOPBACK', formatMonitorLine(f.id, f.data)));
    try {
      for (let i = 0; i < repeat; i++) {
        if (i) await delay(interval);
        await bus.send({ id, data, extended: true });
      }
    } finally {
      bus.close();
    }
  }
}
