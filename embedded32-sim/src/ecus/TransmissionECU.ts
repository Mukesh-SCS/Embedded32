/**
 * Transmission ECU Simulator - Phase 2
 *
 * Broadcasts:
 * - PGN 61440 (0xF000) - Electronic Transmission Controller 1 (ETC1)
 */

import { IECUSimulator, ECUConfig, SimState } from '../interfaces/SimPort.js';
import { IJ1939Port, PGN } from '@embedded32/j1939';
import { encodeETC1, encodeETC2, decodeSPNValue } from '@embedded32/j1939';
import { EventEmitter } from 'events';

/**
 * Transmission state
 */
export interface TransmissionECUState {
  gear: number; // Current gear (-1=R, 0=N, 1-12=forward)
  outputShaftSpeed: number; // RPM
  inputShaftSpeed: number; // RPM
  clutchSlip: number; // 0-100%
  oilTemp: number; // °C
  shiftInProgress: boolean;
}

/**
 * Transmission ECU Simulator
 */
export class TransmissionECU extends EventEmitter implements IECUSimulator {
  private config: ECUConfig;
  private state: SimState = SimState.STOPPED;
  private j1939Port: IJ1939Port | null = null;
  private lastBroadcastMs: number = 0;

  private ecuState: TransmissionECUState = {
    gear: 3,
    outputShaftSpeed: 1200,
    inputShaftSpeed: 1500,
    clutchSlip: 0,
    oilTemp: 80,
    shiftInProgress: false,
  };

  // Gear ratios (simplified)
  private gearRatios = [0, 4.0, 2.5, 1.8, 1.4, 1.1, 0.9, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5];
  private pendingShift?: { gear: number; remaining: number };

  constructor(config: ECUConfig) {
    super();
    this.config = {
      ...config,
      rateMs: config.rateMs || 100,
    };
  }

  /**
   * Bind J1939 port
   */
  bindJ1939Port(port: IJ1939Port): void {
    this.j1939Port = port;
    this.j1939Port.setSourceAddress(this.config.address);

    port.onPGN(PGN.EEC1, (msg) => {
      const speed = decodeSPNValue(190, msg.data, 3);
      if (speed.isValid) this.ecuState.inputShaftSpeed = speed.value;
    });

    // Listen for requests
    this.j1939Port.on('request', (pgn: number, requesterSA: number) => {
      this.handleRequest(pgn, requesterSA);
    });
  }

  /**
   * Handle PGN request
   */
  private async handleRequest(pgn: number, requesterSA: number): Promise<void> {
    if (!this.j1939Port) return;

    if (pgn === PGN.ETC1 || pgn === PGN.ETC2) {
      const data = pgn === PGN.ETC1 ? this.buildETC1Data() : encodeETC2(this.ecuState.gear);
      await this.j1939Port.sendPGN(pgn, data, requesterSA);
      this.emit('responded', { pgn, requesterSA });
    }
  }

  async start(): Promise<void> {
    this.state = SimState.RUNNING;
    this.emit('started');
  }

  async stop(): Promise<void> {
    this.pendingShift = undefined;
    this.ecuState.shiftInProgress = false;
    this.state = SimState.STOPPED;
    this.emit('stopped');
  }

  tick(nowMs: number, deltaMs: number): void {
    if (this.state !== SimState.RUNNING) return;

    // Update transmission state
    this.updateState(deltaMs);

    // Broadcast if time
    if (nowMs - this.lastBroadcastMs >= this.config.rateMs) {
      this.broadcast();
      this.lastBroadcastMs = nowMs;
    }
  }

  private updateState(deltaMs: number): void {
    if (this.pendingShift && (this.pendingShift.remaining -= deltaMs) <= 0) {
      this.ecuState.gear = this.pendingShift.gear;
      this.pendingShift = undefined;
      this.ecuState.shiftInProgress = false;
      this.emit('gearChanged', this.ecuState.gear);
    }
    // Calculate output speed based on gear ratio
    if (this.ecuState.gear > 0 && this.ecuState.gear < this.gearRatios.length) {
      const ratio = this.gearRatios[this.ecuState.gear];
      this.ecuState.outputShaftSpeed = this.ecuState.inputShaftSpeed / ratio;
    } else
      this.ecuState.outputShaftSpeed =
        this.ecuState.gear === -1 ? this.ecuState.inputShaftSpeed / 4 : 0;

    // Oil temp slowly rises
    if (this.ecuState.oilTemp < 90) {
      this.ecuState.oilTemp = Math.min(90, this.ecuState.oilTemp + deltaMs * 0.0005);
    }
  }

  private async broadcast(): Promise<void> {
    if (!this.j1939Port) return;

    try {
      const data = this.buildETC1Data();
      await this.j1939Port.sendPGN(PGN.ETC1, data);
      if (this.state !== SimState.RUNNING) return;
      await this.j1939Port.sendPGN(PGN.ETC2, encodeETC2(this.ecuState.gear));

      this.emit('broadcast', {
        pgn: PGN.ETC1,
        gear: this.ecuState.gear,
      });
    } catch (err) {
      this.emit('error', err);
    }
  }

  private buildETC1Data() {
    return encodeETC1(this.ecuState.outputShaftSpeed);
  }

  getState(): SimState {
    return this.state;
  }

  getName(): string {
    return this.config.name;
  }

  getConfig(): ECUConfig {
    return this.config;
  }

  getECUState(): TransmissionECUState {
    return { ...this.ecuState };
  }

  /**
   * Shift to specified gear
   */
  shiftTo(gear: number): void {
    if (!Number.isInteger(gear) || gear < -1 || gear > 12)
      throw new RangeError('Gear must be -1 to 12');
    this.pendingShift = { gear, remaining: 200 };
    this.ecuState.shiftInProgress = true;
  }

  /**
   * Set input shaft speed (from engine)
   */
  setInputSpeed(rpm: number): void {
    this.ecuState.inputShaftSpeed = rpm;
  }
}
