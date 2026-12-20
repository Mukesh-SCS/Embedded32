import { BaseCommand } from './BaseCommand.js';
import { observe } from './Observe.js';

export class CANMonitorCommand extends BaseCommand {
  constructor() {
    super('can');
  }
  getHelp() {
    return `embedded32-tools can monitor --id 18F00400 --duration 3
  --iface sim | vehicle/overheat | existing SocketCAN interface (default sim)
  --id HEX  --no-extended  --duration SECONDS  --max-msgs N  --rate
  --format candump | json | csv`;
  }
  async execute() {
    await observe('can', this.args);
  }
}
