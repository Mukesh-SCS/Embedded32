import { parseArgs } from 'node:util';
import { parseJ1939Id } from '@embedded32/j1939';
import { capture, newFile, options } from './Traffic.js';
import { decodeFrame } from './MonitorCommand.js';

export function hexField(value: string, label: string, max: number) {
  if (!/^(?:0x)?[0-9a-f]+$/i.test(value) || Number.parseInt(value, 16) > max)
    throw new Error('Invalid hex value for ' + label);
  return Number.parseInt(value, 16);
}

export function positive(value: string, label: string, max: number) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max)
    throw new Error(label + ' must be an integer from 1 to ' + max);
  return n;
}

const hex = (value: number, length: number) =>
  value.toString(16).toUpperCase().padStart(length, '0');
const csv = (fields: (string | number)[]) =>
  fields.map((v) => '"' + String(v).split('"').join('""') + '"').join(',');

/** Both monitor commands and the dump writer consume the same frames. */
export async function observe(mode: 'can' | 'j1939' | 'dump', args: string[]) {
  const str = { type: 'string' } as const,
    bool = { type: 'boolean' } as const;
  const { values: v } = parseArgs({
    args,
    options: {
      iface: str,
      format: str,
      duration: str,
      'max-msgs': str,
      rate: bool,
      id: str,
      'no-extended': bool,
      pgn: str,
      sa: str,
      'no-spn': bool,
      output: str,
    },
  });
  const raw = mode === 'can';
  const dump = mode === 'dump';
  const source = v.iface ?? 'sim';
  const format = v.format ?? (raw ? 'candump' : dump ? 'json' : 'pretty');
  if (!['json', 'csv', ...(dump ? [] : [raw ? 'candump' : 'pretty'])].includes(format))
    throw new Error('Unsupported format. See --help');
  if (!dump && v.output !== undefined) throw new Error('Use j1939 dump to save a file');
  if (
    raw
      ? v.pgn !== undefined || v.sa !== undefined || v['no-spn']
      : v.id !== undefined || v['no-extended']
  )
    throw new Error('Invalid filters for this command. See --help');
  const id = v.id === undefined ? undefined : hexField(v.id, 'id', 0x1fffffff);
  const pgn = v.pgn === undefined ? undefined : hexField(v.pgn, 'pgn', 0x3ffff);
  const sa = v.sa === undefined ? undefined : hexField(v.sa, 'sa', 255);
  const max =
    v['max-msgs'] === undefined ? Infinity : positive(v['max-msgs'], 'max-msgs', 10000000);
  const { duration } = options(v.duration === undefined ? [] : ['--duration', v.duration]);
  const file = v.output === undefined ? undefined : newFile(v.output);
  const write = (s: string) => (file ? file.write(s) : process.stdout.write(s));
  const array = dump && format === 'json';
  let count = 0;
  const started = Date.now();
  try {
    if (array) write('[\n');
    if (format === 'csv')
      write('timestamp,id,extended,dlc,data' + (raw ? '' : ',pgn,sa,priority,name,decoded') + '\n');
    await capture(source, duration, (frame, stop) => {
      if (id !== undefined && frame.id !== id) return;
      if (raw ? v['no-extended'] && frame.extended : !frame.extended) return;
      const parsed = raw ? undefined : parseJ1939Id(frame.id);
      if (pgn !== undefined && parsed?.pgn !== pgn) return;
      if (sa !== undefined && parsed?.sa !== sa) return;
      const timestamp = frame.timestamp ?? Date.now();
      const address = hex(frame.id, frame.extended ? 8 : 3);
      const data = frame.data.map((b) => hex(b, 2)).join(' ');
      const info = parsed ? decodeFrame(frame.id, frame.data) : undefined;
      const decoded = v['no-spn'] ? undefined : info?.decoded;
      const fields = parsed
        ? {
            pgn: parsed.pgn,
            sa: parsed.sa,
            priority: parsed.priority,
            name: info?.pgnName,
            decoded,
          }
        : undefined;
      if (format === 'json') {
        write(
          (array && count ? ',' : '') +
            JSON.stringify({
              timestamp,
              id: frame.id,
              extended: !!frame.extended,
              data: frame.data,
              ...fields,
            }) +
            '\n'
        );
      } else if (format === 'csv') {
        write(
          csv([
            timestamp,
            '0x' + address,
            Number(!!frame.extended),
            frame.data.length,
            data,
            ...(fields
              ? [
                  '0x' + hex(fields.pgn, 5),
                  '0x' + hex(fields.sa, 2),
                  fields.priority,
                  fields.name ?? '',
                  decoded ?? '',
                ]
              : []),
          ]) + '\n'
        );
      } else {
        const suffix = fields
          ? '  PGN=' +
            hex(fields.pgn, 5) +
            ' SA=' +
            hex(fields.sa, 2) +
            ' ' +
            fields.name +
            ' ' +
            (decoded ?? '')
          : '';
        write(source + '  ' + address + '  [' + frame.data.length + ']  ' + data + suffix + '\n');
      }
      if (++count >= max) stop();
    });
    if (array) write(']\n');
  } finally {
    file?.close();
  }
  if (v.rate)
    console.error(
      '%d frames, %s frames/s',
      count,
      ((count * 1000) / Math.max(1, Date.now() - started)).toFixed(2)
    );
}
