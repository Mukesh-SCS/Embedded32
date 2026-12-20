import { BaseModule } from './Module.js';
import { VirtualCANPort, type CANFrame } from '@embedded32/can';

/** Bridge the runtime bus to a named, process-local virtual CAN bus. */
export class CANGatewayModule extends BaseModule {
  private port?: VirtualCANPort;
  constructor(
    name = 'can-gateway',
    private readonly busName = 'vcan0'
  ) {
    super(name, '2.0.0');
  }
  private readonly send = (msg: { payload: CANFrame }) => this.port?.send(msg.payload);

  onStart() {
    if (this.port) return;
    this.port = new VirtualCANPort(this.busName);
    this.port.onFrame((frame) => {
      this.bus.publish('can.rx', frame).catch((error: unknown) => this.log(String(error), 'error'));
    });
    this.bus.subscribe('can.tx', this.send);
  }
  onStop() {
    this.bus.unsubscribe('can.tx', this.send);
    this.port?.close();
    this.port = undefined;
  }
}
