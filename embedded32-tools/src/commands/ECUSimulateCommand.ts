import { BaseCommand } from './BaseCommand.js';
import { parseArgs } from 'node:util';
import { VehicleSimulator } from '@embedded32/sim';
import { buildJ1939Id } from '@embedded32/j1939';
import { formatMonitorLine } from './MonitorCommand.js';
import { options } from './Traffic.js';

export class ECUSimulateCommand extends BaseCommand {
  constructor() {
    super('ecu-simulate');
  }
  getHelp() {
    return `embedded32-tools ecu simulate --engine --transmission --scenario accel --duration 5
Select one or more of --engine --transmission --brakes --aftertreatment.
Use --scenario idle | accel | cruise | decel or --rpm 1500. Simulation only.
For a coolant warning run embedded32-tools simulate vehicle/overheat.`;
  }
  async execute() {
    const str = { type: 'string' } as const,
      bool = { type: 'boolean' } as const;
    const { values: v } = parseArgs({
      args: this.args,
      options: {
        iface: str,
        engine: bool,
        transmission: bool,
        brakes: bool,
        aftertreatment: bool,
        scenario: str,
        rpm: str,
        duration: str,
      },
    });
    if ((v.iface ?? 'sim') !== 'sim') throw new Error('Use --iface sim for local ECU simulation');
    const enabled = {
      engine: !!v.engine,
      transmission: !!v.transmission,
      brakes: !!v.brakes,
      aftertreatment: !!v.aftertreatment,
    };
    if (!Object.values(enabled).some(Boolean))
      throw new Error('Select at least one ECU, e.g. --engine');
    const scenario = v.scenario ?? 'idle';
    if (!['idle', 'accel', 'decel', 'cruise'].includes(scenario))
      throw new Error('Unknown scenario. Use idle, accel, decel or cruise');
    if ((v.scenario !== undefined || v.rpm !== undefined) && !enabled.engine)
      throw new Error('Include --engine for --rpm or --scenario');
    if (v.scenario !== undefined && v.rpm !== undefined)
      throw new Error('Choose --scenario or --rpm');
    const { duration } = options(v.duration === undefined ? [] : ['--duration', v.duration]);
    const vehicle = new VehicleSimulator({
      enabled,
      scenario: VehicleSimulator.getScenario(scenario),
    });
    if (v.rpm !== undefined) vehicle.setTargetRpm(Number(v.rpm));
    vehicle.on('message', (frames: { pgn: number; sa: number; data: number[] }[]) => {
      for (const { pgn, sa, data } of frames)
        console.log('SIM', formatMonitorLine(buildJ1939Id({ pgn, sa }), data));
    });
    let finish!: () => void;
    const done = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const timer = duration ? setTimeout(finish, duration * 1000) : undefined;
    process.once('SIGINT', finish);
    process.once('SIGTERM', finish);
    try {
      vehicle.start();
      await done;
    } finally {
      clearTimeout(timer);
      vehicle.stop();
      process.off('SIGINT', finish);
      process.off('SIGTERM', finish);
    }
  }
}
