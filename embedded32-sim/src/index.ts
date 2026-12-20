/**
 * Vehicle Simulation Runtime
 *
 * Coordinates all ECU simulators and broadcasts realistic J1939 messages
 */

import { EngineSimulator, EngineScenario } from './EngineSimulator.js';
import { TransmissionSimulator, GearPosition } from './TransmissionSimulator.js';
import { AftertreatmentSimulator } from './AftertreatmentSimulator.js';
import { BrakeSimulator } from './BrakeSimulator.js';

export interface SimulationConfig {
  enabled: {
    engine: boolean;
    transmission: boolean;
    aftertreatment: boolean;
    brakes: boolean;
  };
  scenario?: EngineScenario;
  broadcastInterval?: number; // ms between J1939 broadcasts
}

/**
 * Full vehicle simulation engine
 */
export class VehicleSimulator {
  private engine: EngineSimulator;
  private transmission: TransmissionSimulator;
  private aftertreatment: AftertreatmentSimulator;
  private brakes: BrakeSimulator;
  private config: SimulationConfig;
  private tickInterval: NodeJS.Timeout | null = null;
  private broadcastInterval: NodeJS.Timeout | null = null;
  private listeners: Map<string, Function[]> = new Map();
  private vehicleSpeed: number = 0; // km/h

  constructor(config: SimulationConfig) {
    this.config = {
      ...config,
      broadcastInterval: config.broadcastInterval || 100,
    };

    this.engine = new EngineSimulator();
    this.transmission = new TransmissionSimulator();
    this.aftertreatment = new AftertreatmentSimulator();
    this.brakes = new BrakeSimulator();

    // Load scenario if provided
    if (config.scenario) {
      this.engine.loadScenario(config.scenario);
    }
  }

  /**
   * Start simulation
   */
  start() {
    if (this.tickInterval) return;
    if (this.config.enabled.engine) {
      this.engine.start();
    }

    if (this.config.enabled.brakes) {
      this.brakes.releaseParkingBrake();
    }

    // Update engine state every 100ms
    this.tickInterval = setInterval(() => {
      this.tick();
    }, 100);

    // Broadcast J1939 messages
    this.broadcastInterval = setInterval(() => {
      this.broadcast();
    }, this.config.broadcastInterval);
  }

  /**
   * Stop simulation
   */
  stop() {
    if (this.tickInterval) clearInterval(this.tickInterval);
    if (this.broadcastInterval) clearInterval(this.broadcastInterval);
    this.tickInterval = null;
    this.broadcastInterval = null;

    if (this.config.enabled.engine) {
      this.engine.stop();
    }
  }

  /**
   * Update simulation state
   */
  private tick() {
    const engineState = this.engine.tick();

    if (this.config.enabled.transmission) {
      this.transmission.tick(engineState.rpm, engineState.load);
    }

    if (this.config.enabled.aftertreatment) {
      this.aftertreatment.tick(engineState.rpm, engineState.fuelRate, engineState.load);
    }

    // Calculate vehicle speed based on transmission output
    if (this.config.enabled.transmission) {
      const transState = this.transmission.getState();
      // Simplified: output shaft RPM to vehicle speed (assuming wheel/diff ratio)
      const wheelRatio = 3.73; // Typical differential ratio
      const wheelCircumference = 2.8; // meters (typical truck tire)
      this.vehicleSpeed = (transState.outputShaftSpeed / wheelRatio) * wheelCircumference * 0.06; // km/h
    }

    if (this.config.enabled.brakes) {
      this.brakes.tick(this.vehicleSpeed, engineState.load);
    }

    // Set transmission to Drive if engine running
    if (engineState.running && this.transmission.getGearPosition() === GearPosition.Park) {
      this.transmission.setGearPosition(GearPosition.Drive);
    }

    this.emit('tick', {
      engine: engineState,
      vehicleSpeed: this.vehicleSpeed,
    });
  }

  /**
   * Broadcast J1939 messages
   */
  private broadcast() {
    const messages: any[] = [];

    // Engine ECU (Source Address 0x00)
    if (this.config.enabled.engine) {
      // PGN F004 - Electronic Engine Controller 1
      messages.push({
        pgn: 0xf004,
        name: 'Electronic Engine Controller 1 (EEC1)',
        sa: 0x00,
        data: this.engine.encodeEEC1(),
      });

      // PGN FEEE - Engine Temperature 1
      messages.push({
        pgn: 0xfeee,
        name: 'Engine Temperature 1 (ET1)',
        sa: 0x00,
        data: this.engine.encodeET1(),
      });

      // PGN FEF2 - Fuel Economy
      messages.push({
        pgn: 0xfef2,
        name: 'Fuel Economy (FE)',
        sa: 0x00,
        data: this.engine.encodeFE(),
      });
    }

    // Transmission ECU (Source Address 0x03)
    if (this.config.enabled.transmission) {
      // PGN F000 - Electronic Transmission Controller 1
      messages.push({
        pgn: 0xf000,
        name: 'Electronic Transmission Controller 1 (ETC1)',
        sa: 0x03,
        data: this.transmission.encodeETC1(),
      });

      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff10,
        name: 'Transmission fluids (simulation)',
        sa: 0x03,
        data: this.transmission.encodeTF(),
      });

      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff11,
        name: 'Transmission control (simulation)',
        sa: 0x03,
        data: this.transmission.encodeTC1(),
      });
    }

    // Brake ECU (Source Address 0x0B - typical for brake controller)
    if (this.config.enabled.brakes) {
      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff12,
        name: 'ABS (simulation)',
        sa: 0x0b,
        data: this.brakes.encodeABS(),
      });

      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff13,
        name: 'Brake pressure (simulation)',
        sa: 0x0b,
        data: this.brakes.encodeBrakePressure(),
      });
    }

    // Aftertreatment ECU (Source Address 0x0F - typical for emissions controller)
    if (this.config.enabled.aftertreatment) {
      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff14,
        name: 'DEF tank (simulation)',
        sa: 0x0f,
        data: this.aftertreatment.encodeDEFLevel(),
      });

      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff15,
        name: 'NOx (simulation)',
        sa: 0x0f,
        data: this.aftertreatment.encodeNOx(),
      });

      // Proprietary B teaching payload
      messages.push({
        pgn: 0xff16,
        name: 'DPF status (simulation)',
        sa: 0x0f,
        data: this.aftertreatment.encodeDPFStatus(),
      });
    }

    this.emit('message', messages);
  }

  /**
   * Get current state of all ECUs
   */
  getState() {
    return {
      engine: this.config.enabled.engine ? this.engine.getState() : null,
      transmission: this.config.enabled.transmission ? this.transmission.getState() : null,
      aftertreatment: this.config.enabled.aftertreatment ? this.aftertreatment.getState() : null,
      brakes: this.config.enabled.brakes ? this.brakes.getState() : null,
      vehicleSpeed: this.vehicleSpeed,
    };
  }

  /**
   * Set target RPM (for manual control)
   */
  setTargetRpm(rpm: number) {
    if (this.config.scenario) {
      this.config.scenario = undefined;
    }
    if (!Number.isFinite(rpm) || rpm < 0 || rpm > 8000)
      throw new RangeError('RPM must be between 0 and 8000');
    this.engine.loadScenario({
      name: 'manual',
      duration: Infinity,
      targetRpm: () => rpm,
      targetLoad: () => 30,
    });
  }

  /**
   * Register event listener
   */
  on(event: string, callback: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(callback);
  }

  /**
   * Emit event
   */
  private emit(event: string, data: any) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((cb) => cb(data));
    }
  }

  /**
   * Get scenario by name
   */
  static getScenario(name: string): EngineScenario {
    switch (name) {
      case 'idle':
        return EngineSimulator.getIdleScenario();
      case 'accel':
        return EngineSimulator.getAccelerationScenario();
      case 'cruise':
        return EngineSimulator.getCruiseScenario();
      case 'decel':
        return EngineSimulator.getDecelerationScenario();
      default:
        return EngineSimulator.getIdleScenario();
    }
  }
}

export { EngineSimulator, TransmissionSimulator, AftertreatmentSimulator, BrakeSimulator };
export { GearPosition } from './TransmissionSimulator.js';
export { RegenerationStatus } from './AftertreatmentSimulator.js';

// Phase 2 - Locked Interfaces and Implementations
export * from './interfaces/SimPort.js';
export { DeterministicScheduler } from './scheduler/DeterministicScheduler.js';
export { EngineECU } from './ecus/EngineECU.js';
export { TransmissionECU } from './ecus/TransmissionECU.js';
export { DiagnosticToolECU } from './ecus/DiagnosticToolECU.js';
export { SimulationRunner } from './SimulationRunner.js';
export * from './lab.js';
