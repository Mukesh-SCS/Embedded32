# Getting started

For the fastest start, open the **vehicle lab** from the homepage or double-click `apps/site/public/vehicle-lab.html` in an extracted copy of the repository. Run a short drive, simulate overheating and export the J1939 messages. The HTML file works offline.

## Prerequisites

For programming exercises, use Node.js 22 or 24, npm 9 or newer and Git. The repository includes the TypeScript runner as a development dependency. No vehicle adapter is needed.

## 1. Clone and install

```bash
git clone https://github.com/Mukesh-SCS/Embedded32.git
cd Embedded32
npm ci
npm run build
```

When using an extracted ZIP, open the folder that contains the root `package-lock.json` and start with `npm ci`.

## 2. Install packages (monorepo)

Inside this repository, workspace packages are linked automatically. You do not need separate `npm install @embedded32/*` commands while developing from the clone.

For a standalone project after packages are published to npm:

```bash
npm install @embedded32/can @embedded32/j1939
```

## 3. Start a simulated ECU network

```sh
npx embedded32-tools simulate vehicle/basic-truck --duration 3
npx embedded32-tools simulate vehicle/overheat --duration 5 --out warning.json
```

Compare the normal and hot runs. Engine speed appears in EEC1 and coolant in ET1. The hot profile reports 112 °C and a DM1 warning for SPN 110, FMI 16. Use a fresh filename on each run. Import `warning.json` into the browser demo to replay the sequence.

Each `monitor sim` or `log sim` command creates its own in-process simulator. The `log` command writes JSON Lines for analysis. Use `simulate --out` to create a browser trace.

## 4. Send and decode one J1939 message

Run the hardware-free example:

```bash
node --import tsx examples/j1939-basic.ts
```

Expected output includes:

- Parsed priority, PGN, and source address from `0x18F00401`
- A decoded message name (for example Electronic Engine Controller 1)
- A mock CAN receive line showing PGN and source address

### What the example does

```typescript
import { MockCANDriver, CANInterface } from '@embedded32/can';
import { parseJ1939Id, decodeJ1939 } from '@embedded32/j1939';

const parsed = parseJ1939Id(0x18f00401);
const can = new CANInterface(new MockCANDriver());
can.onMessage((frame) => console.log(decodeJ1939(frame)));
can.send({ id: 0x18f00401, data: [0, 1, 2, 3, 4, 5, 6, 7], extended: true });
```

## 5. Display output in your own script

Create `my-first-j1939.mjs`:

```javascript
import { parseJ1939Id, decodeJ1939, formatJ1939Message } from '@embedded32/j1939';

const frame = {
  id: 0x18fef100,
  data: [0xff, 0, 0x48, 0xff, 0xff, 0xff, 0xff, 0xff],
  extended: true,
};

console.log(parseJ1939Id(frame.id));
console.log(formatJ1939Message(decodeJ1939(frame)));
```

Run from repo root after `npm run build`:

```bash
node my-first-j1939.mjs
```

## 6. Optional - runtime demo

```bash
npx embedded32 demo
```

Starts the supervisor-backed demo with simulators and optional local dashboard instructions. Press `Ctrl+C` to exit.

## Common troubleshooting

| Problem                                  | Likely cause                          | Fix                                       |
| ---------------------------------------- | ------------------------------------- | ----------------------------------------- |
| `Cannot find module '@embedded32/j1939'` | Build not run or not in monorepo root | `npm run build` from repository root      |
| `embedded32-tools: command not found`    | CLI not on PATH                       | Use `npx embedded32-tools` from repo root |
| `tsx` not found                          | Development dependencies missing      | `npm ci --include=dev`                    |
| Simulation shows no traffic              | Profile path wrong                    | Use `vehicle/basic-truck` exactly         |
| Type errors in examples                  | Stale `dist/`                         | `npm run build`                           |

## Optional SocketCAN (Linux / WSL)

This optional Linux exercise uses the kernel virtual interface and requires the optional `socketcan` module. The monitor will wait until a separate SocketCAN producer supplies traffic. Use `npx embedded32-tools monitor sim --duration 3` to generate your own traffic in memory.

```bash
sudo modprobe vcan
sudo ip link add dev vcan0 type vcan
sudo ip link set up vcan0
```

Then:

```bash
npx embedded32-tools monitor vcan0
```

## Next step - first lab

Continue to [labs/README.md](../labs/README.md) for the four classroom labs.

## Related docs

- [Package selection guide](./package-guide.md)
- [J1939 concepts](./concepts/j1939.md)
- [Architecture](./architecture.md)
