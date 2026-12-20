#!/usr/bin/env node

/**
 * Embedded32 CLI - Phase 2
 *
 * Main entry point for all Embedded32 commands.
 */

// MUST be first import - suppresses non-critical warnings from dependencies
import './suppress-warnings.js';

// Phase 2 command imports
import { setupVirtualCAN, printManualSetupInstructions } from './commands/CANSetupCommand.js';
import { runSimulateCommand } from './commands/SimulateCommand.js';
import { runMonitorCommand } from './commands/MonitorCommand.js';
import { runLogCommand } from './commands/LogCommand.js';

// Legacy command imports (Phase 1 compatibility)
import { J1939MonitorCommand } from './commands/J1939MonitorCommand.js';
import { CANMonitorCommand } from './commands/CANMonitorCommand.js';
import { J1939SendCommand } from './commands/J1939SendCommand.js';
import { J1939DumpCommand } from './commands/J1939DumpCommand.js';
import { ECUSimulateCommand } from './commands/ECUSimulateCommand.js';
import DashboardBridgeCommand from './commands/DashboardBridgeCommand.js';
import type { BaseCommand } from './commands/BaseCommand.js';

import { copyFileSync, constants, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;

function printMainHelp() {
  console.log(`EMBEDDED32 PLATFORM v${VERSION}  |  Vehicle network lab

  embedded32-tools lab [file.html]    Save the interactive offline lab
  embedded32-tools simulate [vehicle/basic-truck | vehicle/basic-car | vehicle/overheat]
                           [--duration 5] [--out trace.json]
  embedded32-tools monitor sim --duration 3
  embedded32-tools log sim --duration 3 --out capture.jsonl

Use sim to start an in-process truck. Linux users can replace sim with an
existing SocketCAN interface to observe it. Ctrl+C stops continuous runs.
Also available: can up, can monitor, j1939 monitor/send/dump, ecu simulate,
dashboard bridge. Use --help after a command to see its options.
https://github.com/Mukesh-SCS/Embedded32`);
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === 'help' || args[0] === '--help' || args[0] === '-h') {
    printMainHelp();
    return;
  }

  if (args[0] === '--version' || args[0] === '-v') {
    console.log(`Embedded32 CLI v${VERSION}`);
    return;
  }

  const command = args[0];
  const subcommand = args[1];
  const cmdArgs = args.slice(1); // For Primary commands
  const legacyArgs = args.slice(2); // For legacy commands

  // ════════════════════════════════════════════════════════════════
  //               COMMANDS (Primary)
  // ════════════════════════════════════════════════════════════════

  try {
    if (command === 'lab') {
      if (cmdArgs.includes('--help') || cmdArgs.includes('-h')) {
        console.log('embedded32-tools lab [file.html]');
        return;
      }
      const file = resolve(cmdArgs[0] ?? 'Embedded32-Lab.html');
      if (cmdArgs.length > 1 || !file.toLowerCase().endsWith('.html'))
        throw new Error('Choose a new .html filename');
      copyFileSync(new URL('./vehicle-lab.html', import.meta.url), file, constants.COPYFILE_EXCL);
      console.log('Open this file in a browser: %s', file);
      return;
    }
    // simulate vehicle/basic-truck
    if (command === 'simulate') {
      await runSimulateCommand(cmdArgs);
      return;
    }

    // monitor vcan0
    if (command === 'monitor') {
      await runMonitorCommand(cmdArgs);
      return;
    }

    // log vcan0 --out file.jsonl
    if (command === 'log') {
      await runLogCommand(cmdArgs);
      return;
    }

    // can up vcan0
    if (command === 'can' && subcommand === 'up') {
      const ifname = args[2] || 'vcan0';
      console.log('');
      console.log('╔════════════════════════════════════════════════════════════╗');
      console.log('║              EMBEDDED32 VIRTUAL CAN SETUP                  ║');
      console.log('╚════════════════════════════════════════════════════════════╝');
      console.log('');

      const result = await setupVirtualCAN(ifname);

      if (result.success) {
        console.log('');
        console.log(`  ✓ ${result.message}`);
        console.log('');
        console.log('  You can now run:');
        console.log(`    embedded32-tools monitor sim    (independent simulated bus)`);
        console.log(`    embedded32-tools monitor ${ifname}`);
        console.log('');
      } else {
        console.log('');
        console.log(`  ❌ ${result.message}`);
        console.log('');
        printManualSetupInstructions(ifname);
      }
      return;
    }

    // ════════════════════════════════════════════════════════════════
    // LEGACY COMMANDS (Phase 1 compatibility)
    // ════════════════════════════════════════════════════════════════

    let cmd: BaseCommand | null = null;

    if (command === 'can' && subcommand === 'monitor') {
      cmd = new CANMonitorCommand();
    } else if (command === 'j1939' && subcommand === 'monitor') {
      cmd = new J1939MonitorCommand();
    } else if (command === 'j1939' && subcommand === 'send') {
      cmd = new J1939SendCommand();
    } else if (command === 'j1939' && subcommand === 'dump') {
      cmd = new J1939DumpCommand();
    } else if (command === 'ecu' && subcommand === 'simulate') {
      cmd = new ECUSimulateCommand();
    } else if (command === 'dashboard' && subcommand === 'bridge') {
      const bridgeArgs = ['node', 'script', ...legacyArgs];
      await DashboardBridgeCommand.parseAsync(bridgeArgs);
      return;
    } else {
      console.error(`\n  ❌ Unknown command: ${command}${subcommand ? ' ' + subcommand : ''}`);
      console.error("\n  Use 'embedded32-tools help' for usage information.\n");
      process.exit(1);
    }

    if (cmd) {
      if (legacyArgs.includes('--help') || legacyArgs.includes('-h')) {
        console.log(cmd.getHelp());
        return;
      }

      cmd.setArgs(legacyArgs);
      await cmd.execute();
    }
  } catch (err: any) {
    console.error(`\n  ❌ Error: ${err.message || err}\n`);
    process.exit(1);
  }
}

// A downstream reader such as head may finish before a continuous capture.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});
main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
