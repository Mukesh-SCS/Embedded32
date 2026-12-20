import { BaseCommand } from './BaseCommand.js';
import { observe } from './Observe.js';

export class J1939MonitorCommand extends BaseCommand {
  constructor() {
    super('j1939');
  }
  getHelp() {
    return `embedded32-tools j1939 monitor --pgn F004 --sa 00 --duration 3
  --iface sim | vehicle/overheat | existing SocketCAN interface (default sim)
  --pgn HEX  --sa HEX  --no-spn  --duration SECONDS  --max-msgs N  --rate
  --format pretty | json | csv`;
  }
  async execute() {
    await observe('j1939', this.args);
  }
}
