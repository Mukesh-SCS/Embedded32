import { capture, newFile, options } from './Traffic.js';
import { parseJ1939Id, getPGNInfo } from '@embedded32/j1939';

export async function runLogCommand(args: string[]) {
  if (!args.length || args.includes('--help') || args.includes('-h')) {
    console.log(
      'embedded32-tools log <sim | vehicle/basic-car | SocketCAN interface> [--duration seconds] [--out capture.jsonl]'
    );
    return;
  }
  const source = args[0];
  const { duration, out = 'can-log.jsonl' } = options(args.slice(1));
  let file: ReturnType<typeof newFile> | undefined;
  let count = 0;
  try {
    await capture(source, duration, (frame) => {
      if (!file) {
        file = newFile(out);
        file.write(
          JSON.stringify({
            type: 'header',
            interface: source,
            startTime: new Date().toISOString(),
          }) + '\n'
        );
      }
      const id = frame.extended ? parseJ1939Id(frame.id) : undefined;
      file.write(
        JSON.stringify({
          ...frame,
          type: 'frame',
          pgn: id?.pgn,
          sa: id?.sa,
          pgnName: id ? getPGNInfo(id.pgn)?.name : undefined,
        }) + '\n'
      );
      count++;
    });
  } finally {
    file?.close();
  }
  if (count) console.log('Saved %d frames to %s', count, out);
  else console.log('No traffic received. No file created.');
}
