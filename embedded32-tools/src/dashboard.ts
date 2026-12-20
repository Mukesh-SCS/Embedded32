import { WebSocket, WebSocketServer } from 'ws';
import {
  encodeEEC1,
  encodeET1,
  buildJ1939Id,
  encodeDM1,
  describeFMI,
  getSPNInfo,
} from '@embedded32/j1939';

/** Local teaching server. All connected dashboards share one synthetic engine. */
export async function startDashboard(port = 9001) {
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new RangeError('Invalid dashboard port');
  const server = new WebSocketServer({
    host: '127.0.0.1',
    port,
    maxPayload: 4096,
    verifyClient: ({ origin }: { origin: string }) => {
      if (!origin) return true;
      try {
        return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname);
      } catch {
        return false;
      }
    },
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.once('listening', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing dashboard port');
  let running = false,
    rpm = 0;
  const faults = new Map<
    number,
    { spn: number; fmi: number; description: string; occurrence: number; count: number }
  >();
  const send = (msg: object) => {
    const json = JSON.stringify(msg);
    for (const client of server.clients)
      if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 65536) client.send(json);
  };
  const sync = () => send({ type: 'dm1', faults: Array.from(faults.values()), running, rpm });
  server.on('connection', (client) => {
    client.on('error', () => client.terminate());
    sync();
    client.on('message', (raw) => {
      try {
        const cmd = JSON.parse(raw.toString());
        if (
          cmd?.type === 'command' &&
          cmd.target === 'engine' &&
          ['start', 'stop'].includes(cmd.action)
        ) {
          running = cmd.action === 'start';
          rpm = running ? 800 : 0;
        } else if (
          cmd?.type === 'engine.rpm.adjust' &&
          running &&
          Number.isInteger(cmd.targetRpm) &&
          cmd.targetRpm >= 0 &&
          cmd.targetRpm <= 3000
        ) {
          rpm = cmd.targetRpm;
        } else if (cmd?.type === 'j1939.dm1.inject') {
          const { spn, fmi } = cmd;
          if (!Number.isInteger(spn) || !Number.isInteger(fmi) || fmi < 0 || fmi > 31) return;
          const info = getSPNInfo(spn);
          if (!info) return;
          faults.set(spn, {
            spn,
            fmi,
            description: info.name + ' · ' + describeFMI(fmi),
            count: 1,
            occurrence: 1,
          });
        } else if (cmd?.type === 'j1939.dm1.clear') {
          if (cmd.spn === undefined) faults.clear();
          else faults.delete(cmd.spn);
        } else return;
        sync();
      } catch {
        client.send(JSON.stringify({ type: 'error', message: 'Invalid dashboard command' }));
      }
    });
  });
  let count = 0,
    last = Date.now();
  const timer = setInterval(() => {
    const timestamp = Date.now();
    if (!server.clients.size) {
      count = 0;
      last = timestamp;
      return;
    }
    const coolant = faults.get(110)?.fmi === 16 ? 112 : running ? 85 : 25;
    const publish = (
      pgn: number,
      name: string,
      priority: number,
      data: number[],
      spnValues: Record<string, number>
    ) => {
      send({ type: 'can', timestamp, id: buildJ1939Id({ pgn, sa: 0, priority }), data });
      send({
        type: 'j1939',
        timestamp,
        pgn: '0x' + pgn.toString(16).toUpperCase(),
        sa: '0x00',
        parameters: { name, priority, spnValues },
      });
      count++;
    };
    publish(0xf004, 'EEC1', 3, encodeEEC1(rpm), { engineSpeed: rpm });
    publish(0xfeee, 'ET1', 6, encodeET1(coolant), { coolantTemp: coolant });
    const elapsed = timestamp - last;
    if (elapsed >= 1000) {
      // Only a single active DTC fits our single-frame exercise.
      if (faults.size === 1) {
        const { spn, fmi } = Array.from(faults.values())[0];
        publish(0xfeca, 'DM1', 6, encodeDM1(spn, fmi), { spn, fmi });
      }
      const fps = Math.round((count * 1000) / elapsed);
      send({ type: 'stats', fps, load: ((fps * 131) / 250000) * 100 });
      count = 0;
      last = timestamp;
    }
  }, 100);
  return {
    port: address.port,
    close: async () => {
      clearInterval(timer);
      for (const client of server.clients) client.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
