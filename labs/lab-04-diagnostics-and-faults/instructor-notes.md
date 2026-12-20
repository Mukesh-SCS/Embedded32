# Lab 4 instructor notes - Diagnostics and fault injection

## Teaching narrative

1. Normal operation - the engine ECU broadcasts coolant in ET1 (Lab 3 context).
2. Fault condition - coolant above range → ECU sets MIL and emits DM1.
3. Diagnostic tool listens (future: `diag_tool` in `basic-truck` profile).

## Solution payload

```typescript
[0x40, 0xff, 0x6e, 0x00, 0x00, 0x01, 0xff, 0xff];
```

- `0x40` - MIL bit set
- `0x6e` - SPN 110 LSB
- `0x00 0x01` - FMI 0, occurrence count 1

## Written answer key

- **Lamp:** Malfunction Indicator Lamp (MIL)
- **Parameter:** Engine Coolant Temperature (SPN 110)
- **FMI 0:** Data valid but above normal operating range
- **Affected ECU:** Engine at source address `0x00`

## Safety / honesty

Clarify that injecting faults in simulation is not equivalent to manipulating real vehicle emissions or safety systems.

## Verification

```bash
npm run test:labs
```

## Optional demo

Run `examples/j1939-diagnostics.ts` before students open the starter.
