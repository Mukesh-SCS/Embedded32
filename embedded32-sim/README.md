# @embedded32/sim

Multi-ECU J1939 vehicle simulation for Embedded32 - engine, transmission, brakes, aftertreatment, and profile-based `SimulationRunner` for classroom labs.

## Installation

```bash
npm install @embedded32/sim @embedded32/can @embedded32/j1939 @embedded32/core
```

## Minimum runnable example

**CLI (no code):** from monorepo root after `npm run build`:

```bash
npx embedded32-tools simulate vehicle/basic-truck
```

The following example works from any directory with the package installed. Save it as `hot.mjs` and run `node hot.mjs`.

```js
import { SimulationRunner, j1939Sample, obdExchange, decodeObdReply } from '@embedded32/sim';

const sample = { rpm: 1500, speed: 72, coolant: 90 };
console.log(j1939Sample(sample)[0].data.slice(3, 5)); // [224, 46]
console.log(decodeObdReply(obdExchange(sample, 0x0c)[1])); // 1500 rpm

const runner = new SimulationRunner();
runner.loadBuiltinProfile('overheat');
await runner.start();
setTimeout(() => runner.stop(), 3000);
```

Use `loadBuiltinProfile` for `basic-truck`, `basic-car` or `overheat`. The car and truck share an educational J1939 profile. Use `loadProfile(path)` for a JSON file. The runner validates active ECU names, unique source addresses and timer settings. `engine_overheat` is the supported profile fault. Unsupported enabled faults raise an error.

The pure lesson helpers also include `arbitrateCan` for two 11-bit IDs, `linFrame` for parity and checksum exercises and `vinExchange` for a fixed UDS read over ISO-TP. They return sample data without connecting to a bus.

## Public API overview

| Export                                              | Role                                   |
| --------------------------------------------------- | -------------------------------------- |
| `SimulationRunner`                                  | Load profile, start/stop multi-ECU sim |
| `VehicleSimulator`                                  | Higher-level vehicle with scenarios    |
| `EngineSimulator`, `TransmissionSimulator`, …       | Individual ECU actors                  |
| `EngineECU`, `TransmissionECU`, `DiagnosticToolECU` | Profile-oriented ECU classes           |
| `DeterministicScheduler`                            | Repeatable tick timing for tests       |

## Runtime requirements

- Node.js **18+**
- Built dependencies: `@embedded32/can`, `@embedded32/j1939`, `@embedded32/core`

## Hardware requirements

**None** - simulation uses virtual/mock CAN. Optional SocketCAN only if you bridge sim output to `vcan0`.

## Browser compatibility

**Node.js only** in this release. The offline HTML lab bundles the lesson helpers separately. The site demo replays imported or bundled traces.

## Common errors

| Error             | Fix                                                |
| ----------------- | -------------------------------------------------- |
| Profile not found | Use `vehicle/basic-truck` exactly                  |
| No traffic        | Ensure `runner.start()` and wait for tick interval |
| Import errors     | `npm run build` at monorepo root                   |

## Related packages

- `@embedded32/tools` - `embedded32-tools simulate` command
- `@embedded32/j1939` - decode simulated PGNs
- `@embedded32/can` - virtual bus attachment

## Version compatibility

Keep `@embedded32/sim@2.0.0` aligned with `j1939` and `can` **2.0.0**.

## License

MIT © Mukesh Mani Tripathi
