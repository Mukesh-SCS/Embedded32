import { Command } from 'commander';
import { startDashboard } from '../dashboard.js';

export default new Command('dashboard bridge')
  .description('Local simulated engine and diagnostics for the Embedded32 dashboard')
  .option('--port <port>', 'Local WebSocket port', '9001')
  .option('--iface <iface>', 'Supported source: sim', 'sim')
  .action(async (opts: { port: string; iface: string }) => {
    if (opts.iface !== 'sim')
      throw new Error('The dashboard bridge supports local simulation only. Use --iface sim');
    const server = await startDashboard(Number(opts.port));
    console.log('Simulated dashboard at ws://127.0.0.1:' + server.port);
    const stop = () => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      void server.close();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
