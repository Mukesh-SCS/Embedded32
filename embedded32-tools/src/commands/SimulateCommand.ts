import { capture, newFile, options } from './Traffic.js';

export async function runSimulateCommand(args: string[]) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      'embedded32-tools simulate [vehicle/basic-truck | vehicle/basic-car | vehicle/overheat] [--duration seconds] [--out trace.json]\nUse Ctrl+C to stop. JSON exports work in the browser demo.'
    );
    return;
  }
  const profile = args[0] && !args[0].startsWith('-') ? args.shift()! : 'basic-truck';
  const source = 'vehicle/' + profile.replace(/^vehicle\//, '');
  const { duration, out } = options(args);
  if (out && (!duration || duration > 90))
    throw new Error(
      'For JSON export, use --duration 0.2 to 90 seconds (browser limit 5,000 frames).'
    );
  const frames: { timestampMs: number; id: string; data: number[]; extended: boolean }[] = [];
  let first: number | undefined;
  await capture(
    source,
    duration,
    (f) => {
      if (!out) return;
      const now = f.timestamp ?? Date.now();
      first ??= now;
      if (frames.length >= 5000) throw new Error('Trace too long. Use a shorter duration.');
      frames.push({
        timestampMs: Math.max(0, now - first),
        id: f.id.toString(16).toUpperCase().padStart(8, '0'),
        data: f.data,
        extended: true,
      });
    },
    true
  );
  if (out) {
    if (!frames.length) throw new Error('No frames captured');
    const file = newFile(out);
    try {
      file.write(
        JSON.stringify({
          format: 'embedded32-trace-v1',
          scenario: source,
          source: 'synthetic',
          description: 'Local vehicle simulation',
          frames,
        }) + '\n'
      );
    } finally {
      file.close();
    }
    console.log('Saved %d frames to %s', frames.length, out);
  }
}
