import { BaseCommand } from './BaseCommand.js';
import { observe } from './Observe.js';

export class J1939DumpCommand extends BaseCommand {
  constructor() {
    super('dump');
  }
  getHelp() {
    return `embedded32-tools j1939 dump --pgn F004 --output engine.json --duration 3
  --iface sim | vehicle/overheat | existing SocketCAN interface (default sim)
  --pgn HEX  --sa HEX  --no-spn  --duration SECONDS  --max-msgs N  --rate
  --format json | csv   --output NEW_FILE (default stdout)`;
  }
  async execute() {
    await observe('dump', this.args);
  }
}
