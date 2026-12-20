import { mkdirSync, openSync, closeSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { SocketCANDriver, type CANFrame } from '@embedded32/can';
import { SimulationRunner } from '@embedded32/sim';
import { validateLinuxInterfaceName } from '../security/interfaceName.js';

export function options(args: string[], outputAllowed = true) {
  let duration: number | undefined;
  let out: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--duration' || flag === '-d') {
      duration = Number(args[++i]);
      if (!Number.isFinite(duration) || duration < 0.2 || duration > 86400)
        throw new Error('Duration must be 0.2 to 86400 seconds.');
    } else if (outputAllowed && (flag === '--out' || flag === '-o')) {
      out = args[++i];
      if (!out || out.startsWith('-')) throw new Error('Specify an output filename after --out');
    } else throw new Error('Unexpected option: ' + flag);
  }
  return { duration, out };
}

/** Keep one process for a virtual bus. SocketCAN sources only receive here. */
export async function capture(
  source: string,
  duration: number | undefined,
  onFrame: (frame: CANFrame, stop: () => void) => void,
  verbose = false
) {
  const simulated = source === 'sim' || source.startsWith('vehicle/');
  const runner = simulated ? new SimulationRunner({ quiet: !verbose }) : undefined;
  if (runner) runner.loadBuiltinProfile(source === 'sim' ? 'basic-truck' : source);
  const driver = simulated ? undefined : new SocketCANDriver(validateLinuxInterfaceName(source));
  let finish!: () => void;
  let fail!: (e: unknown) => void;
  const done = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  let ended = false;
  const receive = (frame: CANFrame) => {
    if (ended) return;
    try {
      onFrame(frame, () => {
        ended = true;
        finish();
      });
    } catch (e) {
      ended = true;
      fail(e);
    }
  };
  const timer = duration === undefined ? undefined : setTimeout(finish, duration * 1000);
  process.once('SIGINT', finish);
  process.once('SIGTERM', finish);
  try {
    if (runner) {
      runner.on('frame', (frame) => receive({ ...frame, extended: true }));
      runner.once('stopped', finish);
      runner.on('error', fail);
      await runner.start();
    } else driver?.onMessage(receive);
    await done;
  } finally {
    clearTimeout(timer);
    process.off('SIGINT', finish);
    process.off('SIGTERM', finish);
    runner?.stop();
    driver?.close();
  }
}

/** Do not silently overwrite an earlier lab capture. */
export function newFile(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const fd = openSync(path, 'wx');
  return { write: (line: string) => writeSync(fd, line), close: () => closeSync(fd) };
}
