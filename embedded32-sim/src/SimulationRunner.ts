/**
 * Vehicle Simulation Runner - Phase 2
 *
 * Main entry point for running vehicle simulations from profiles.
 */

import * as fs from 'fs';
import { fileURLToPath } from 'node:url';
import { decodeSPNValue, PGN_DM1, decodeDiagnosticPayload } from '@embedded32/j1939';
import { VehicleProfile, IECUSimulator } from './interfaces/SimPort.js';
import { DeterministicScheduler } from './scheduler/DeterministicScheduler.js';
import { EngineECU } from './ecus/EngineECU.js';
import { TransmissionECU } from './ecus/TransmissionECU.js';
import { DiagnosticToolECU } from './ecus/DiagnosticToolECU.js';
import { VirtualCANPort } from '@embedded32/can';
import { J1939PortImpl, parseJ1939Id, getPGNInfo } from '@embedded32/j1939';
import { PGN } from '@embedded32/j1939';
import { EventEmitter } from 'events';

/**
 * Simulation runner events
 */
export interface SimulationRunnerEvents {
  started: (profile: VehicleProfile) => void;
  stopped: () => void;
  ecuStarted: (name: string, address: number) => void;
  frame: (frameInfo: FrameInfo) => void;
  error: (error: Error) => void;
}

function validateProfile(profile: VehicleProfile) {
  const validMs = (n: number) => Number.isInteger(n) && n >= 1 && n <= 2147483647;
  if (
    !profile ||
    typeof profile.name !== 'string' ||
    !profile.name.trim() ||
    typeof profile.bus?.interface !== 'string' ||
    !profile.bus.interface.trim() ||
    !Number.isInteger(profile.bus.bitrate) ||
    profile.bus.bitrate <= 0 ||
    !Array.isArray(profile.ecus)
  )
    throw new Error('Invalid vehicle profile. Check name, bus and ecus.');
  const { tickMs = 10, durationMs = 0 } = profile.simulation ?? {};
  if (!validMs(tickMs) || (durationMs !== 0 && !validMs(durationMs)))
    throw new Error('Invalid simulation timing');
  const names = new Set<string>(),
    addresses = new Set<number>();
  for (const ecu of profile.ecus) {
    if (
      !ecu ||
      typeof ecu !== 'object' ||
      (ecu.enabled !== undefined && typeof ecu.enabled !== 'boolean')
    )
      throw new Error('Invalid ECU configuration');
    if (ecu.enabled === false) continue;
    if (
      !['engine', 'transmission', 'diag_tool'].includes(ecu.name) ||
      !validMs(ecu.rateMs) ||
      !Number.isInteger(ecu.address) ||
      ecu.address < 0 ||
      ecu.address > 253
    )
      throw new Error('Invalid ECU name, address or rateMs');
    if (names.has(ecu.name) || addresses.has(ecu.address))
      throw new Error('Duplicate ECU name or source address');
    names.add(ecu.name);
    addresses.add(ecu.address);
  }
  if (!names.size) throw new Error('Enable at least one ECU');
  for (const [key, on] of Object.entries(profile.faults ?? {})) {
    if (typeof on !== 'boolean' || (on && (key !== 'engine_overheat' || !names.has('engine'))))
      throw new Error('Unsupported profile fault. Use engine_overheat with an enabled engine.');
  }
}

export interface FrameInfo {
  id: number;
  idHex: string;
  pgn: number;
  pgnHex: string;
  pgnName: string;
  sa: number;
  data: number[];
  dataHex: string;
  decoded?: Record<string, any>;
  timestamp: number;
}

/**
 * Vehicle Simulation Runner
 */
export class SimulationRunner extends EventEmitter {
  private profile: VehicleProfile | null = null;
  private scheduler: DeterministicScheduler | null = null;
  private canPort: VirtualCANPort | null = null;
  private ecus: Map<string, IECUSimulator> = new Map();
  private j1939Ports: Map<string, J1939PortImpl> = new Map();
  private running: boolean = false;
  private frameCount: number = 0;

  private deadline?: ReturnType<typeof setTimeout>;
  constructor(private readonly options: { quiet?: boolean } = {}) {
    super();
  }

  /**
   * Load profile from file
   */
  loadProfile(profilePath: string): VehicleProfile {
    if (this.running) throw new Error('Stop the simulation before changing profiles');
    const content = fs.readFileSync(profilePath, 'utf-8');
    const profile = JSON.parse(content) as VehicleProfile;
    validateProfile(profile);
    this.profile = profile;
    return this.profile;
  }

  /**
   * Load built-in profile by name
   */
  loadBuiltinProfile(name: string): VehicleProfile {
    const key = name.replace(/^vehicle\//, '');
    if (!/^[a-z0-9-]+$/.test(key)) throw new Error('Invalid built-in profile name');
    const profilePath = fileURLToPath(
      new URL('../vehicle-profiles/' + key + '.json', import.meta.url)
    );
    if (!fs.existsSync(profilePath))
      throw new Error('Unknown vehicle profile. Choose basic-truck, basic-car or overheat.');
    return this.loadProfile(profilePath);
  }

  /**
   * Start simulation
   */
  async start(): Promise<void> {
    if (!this.profile) {
      throw new Error('No profile loaded');
    }

    if (this.running) {
      throw new Error('Simulation already running');
    }

    validateProfile(this.profile);
    this.running = true;
    try {
      this.startSession(this.profile);
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  private startSession(profile: VehicleProfile) {
    this.frameCount = 0;

    // Create CAN port
    this.canPort = new VirtualCANPort(profile.bus.interface);

    // Setup frame monitoring
    this.canPort.onFrame((frame) => {
      this.handleFrame(frame);
    });

    // Create scheduler
    const tickMs = profile.simulation?.tickMs || 10;
    this.scheduler = new DeterministicScheduler(tickMs);
    this.scheduler.on('error', (error) => this.emit('error', error));

    // Create ECUs
    for (const ecuConfig of profile.ecus) {
      if (ecuConfig.enabled === false) continue;

      // Create J1939 port for this ECU
      const j1939Port = new J1939PortImpl(this.canPort, ecuConfig.address);
      this.j1939Ports.set(ecuConfig.name, j1939Port);

      // Create ECU based on name
      let ecu: EngineECU | TransmissionECU | DiagnosticToolECU;

      switch (ecuConfig.name) {
        case 'engine':
          ecu = new EngineECU(ecuConfig, profile.faults?.engine_overheat);
          break;
        case 'transmission':
          ecu = new TransmissionECU(ecuConfig);
          break;
        case 'diag_tool':
          ecu = new DiagnosticToolECU(ecuConfig);
          break;
        default:
          console.warn(`Unknown ECU type: ${ecuConfig.name}`);
          continue;
      }

      if (ecu) {
        ecu.on('error', (error) => this.emit('error', error));
        ecu.bindJ1939Port(j1939Port);
        this.ecus.set(ecuConfig.name, ecu);
        this.scheduler.register(ecu);

        // Forward ECU events
        ecu.on('broadcast', (data) => {
          this.emit('ecuBroadcast', { ecu: ecuConfig.name, ...data });
        });
        ecu.on('request', (data) => {
          this.emit('ecuRequest', { ecu: ecuConfig.name, ...data });
        });
        ecu.on('response', (data) => {
          this.emit('ecuResponse', { ecu: ecuConfig.name, ...data });
        });
      }
    }

    // Start scheduler
    this.scheduler.start();

    const log = this.options.quiet ? () => {} : console.log;
    // Log startup
    log('');
    log('╔════════════════════════════════════════════════════════════╗');
    log('║           EMBEDDED32 VEHICLE SIMULATION                    ║');
    log('╚════════════════════════════════════════════════════════════╝');
    log('');
    log(`  Profile: ${profile.name}`);
    log(`  CAN Interface: ${profile.bus.interface}`);
    log(`  Bitrate: ${profile.bus.bitrate} bps`);
    log('');
    log('  ECUs Started:');

    for (const [name, ecu] of this.ecus) {
      const config = ecu.getConfig();
      const saHex = `0x${config.address.toString(16).toUpperCase().padStart(2, '0')}`;
      log(`    ✓ ${name}: configured SA=${saHex}`);
      this.emit('ecuStarted', name, config.address);
    }

    log('');
    log('  J1939 Traffic:');
    log('  ─────────────────────────────────────────────────────────');

    this.emit('started', profile);
    if (!this.running) return;

    // Handle duration
    if (profile.simulation?.durationMs && profile.simulation.durationMs > 0) {
      this.deadline = setTimeout(() => {
        this.stop();
      }, profile.simulation.durationMs);
    }
  }

  /**
   * Handle incoming CAN frame
   */
  private handleFrame(frame: any): void {
    if (!frame.extended) return;
    this.frameCount++;

    const parsed = parseJ1939Id(frame.id);
    const pgnInfo = getPGNInfo(parsed.pgn);
    const pgnName = pgnInfo?.name || 'Unknown';

    // Decode specific PGNs
    let decoded: Record<string, string | number> = {};

    if (parsed.pgn === PGN.EEC1) {
      const rpm = decodeSPNValue(190, frame.data, 3);
      const torque = decodeSPNValue(513, frame.data, 2);
      decoded = {
        engineSpeed: rpm.isValid ? rpm.value + ' rpm' : 'N/A',
        torque: torque.isValid ? torque.value + '%' : 'N/A',
      };
    } else if (parsed.pgn === PGN.ET1) {
      const t = decodeSPNValue(110, frame.data);
      decoded = { coolantTemp: t.isValid ? t.value + '°C' : 'N/A' };
    } else if (parsed.pgn === PGN.ETC1) {
      const rpm = decodeSPNValue(191, frame.data, 1);
      decoded = { outputShaftSpeed: rpm.isValid ? rpm.value + ' rpm' : 'N/A' };
    } else if (parsed.pgn === PGN.ETC2) {
      const gear = decodeSPNValue(523, frame.data, 3);
      decoded = { gear: gear.isValid ? gear.value : 'N/A' };
    } else if (parsed.pgn === PGN_DM1) {
      const dtc = decodeDiagnosticPayload(frame.data)?.dtcs[0];
      if (dtc) decoded = { spn: dtc.spn, fmi: dtc.fmi, occurrences: dtc.oc };
    } else if (parsed.pgn === PGN.REQUEST) {
      const requestedPGN = frame.data[0] | (frame.data[1] << 8) | (frame.data[2] << 16);
      decoded = {
        requestedPGN: `0x${requestedPGN.toString(16).toUpperCase()}`,
      };
    }

    const frameInfo: FrameInfo = {
      id: frame.id,
      idHex: frame.id.toString(16).toUpperCase().padStart(8, '0'),
      pgn: parsed.pgn,
      pgnHex: parsed.pgn.toString(16).toUpperCase().padStart(5, '0'),
      pgnName: pgnName,
      sa: parsed.sa,
      data: frame.data,
      dataHex: frame.data
        .map((b: number) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join(' '),
      decoded,
      timestamp: frame.timestamp ?? Date.now(),
    };

    // Print to console
    if (!this.options.quiet) this.printFrame(frameInfo);

    this.emit('frame', frameInfo);
  }

  /**
   * Print frame to console
   */
  private printFrame(info: FrameInfo): void {
    const saHex = info.sa.toString(16).toUpperCase().padStart(2, '0');

    // Build decoded string
    let decodedStr = '';
    if (Object.keys(info.decoded || {}).length > 0) {
      decodedStr = Object.entries(info.decoded!)
        .map(([k, v]) => `${k}=${v}`)
        .join(' ');
    }

    console.log(
      `  ${info.idHex}  ${info.data.length}  ${info.dataHex.padEnd(26)}` +
        `PGN=${info.pgnHex} ${info.pgnName.padEnd(35)} SA=${saHex}` +
        (decodedStr ? `  ${decodedStr}` : '')
    );
  }

  /**
   * Stop simulation
   */
  stop(): void {
    if (!this.running) return;

    this.running = false;
    clearTimeout(this.deadline);

    // Stop scheduler
    if (this.scheduler) {
      this.scheduler.stop();
    }

    // Close CAN port
    if (this.canPort) {
      this.canPort.close();
    }

    const log = this.options.quiet ? () => {} : console.log;
    // Clear ECUs
    this.ecus.clear();
    this.j1939Ports.clear();

    log('');
    log('  ─────────────────────────────────────────────────────────');
    log(`  Simulation stopped. Total frames: ${this.frameCount}`);
    log('');

    this.emit('stopped');
  }

  /**
   * Get frame count
   */
  getFrameCount(): number {
    return this.frameCount;
  }

  /**
   * Check if running
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Get ECU by name
   */
  getECU(name: string): IECUSimulator | undefined {
    return this.ecus.get(name);
  }
}

// Re-export types
export type { VehicleProfile, ECUConfig, SimState } from './interfaces/SimPort.js';
export { EngineECU } from './ecus/EngineECU.js';
export { TransmissionECU } from './ecus/TransmissionECU.js';
export { DiagnosticToolECU } from './ecus/DiagnosticToolECU.js';
export { DeterministicScheduler } from './scheduler/DeterministicScheduler.js';
