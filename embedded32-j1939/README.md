# @embedded32/j1939

Educational SAE J1939 helpers for Embedded32: 29-bit ID parsing, a partial PGN catalog, message decoding, diagnostics subset, and CAN gateway bindings.

> **Scope:** This is a learning-oriented subset - not a complete or certified J1939 stack.

## Installation

```bash
npm install @embedded32/j1939 @embedded32/can
```

## Decode a speed and a warning

```js
import { encodeEEC1, decodeSPNValue, encodeDM1, decodeDiagnosticPayload } from '@embedded32/j1939';

const bytes = encodeEEC1(1500);
const speed = decodeSPNValue(190, bytes, 3);
if (speed.isValid) console.log(speed.value, speed.units); // 1500 rpm
console.log(decodeDiagnosticPayload(encodeDM1(110, 16))?.dtcs[0]);
```

Offsets are zero-based. Use bytes 4 and 5 for engine speed and the first byte for ET1 coolant. A DM1 code begins after the two lamp bytes. The built-in J1939 port supports single frames and broadcast BAM. It rejects addressed multi-packet sends because they need an RTS/CTS session.

## Public API overview

| Export                              | Role                                             |
| ----------------------------------- | ------------------------------------------------ |
| `parseJ1939Id`, `buildJ1939Id`      | 29-bit identifier math                           |
| `decodeJ1939`, `formatJ1939Message` | Frame → structured message                       |
| `getPGNInfo`                        | Catalog metadata for known PGNs                  |
| `J1939TransportProtocol`            | Multi-packet subset (BAM/RTS - partial coverage) |
| `DiagnosticsManager`                | DM1/DM2-oriented helpers                         |
| `J1939CANBinding`                   | Connect CAN traffic to a runtime message bus     |
| `AddressClaimManager`               | Address-claim teaching utilities                 |

## Runtime requirements

- Node.js **18+**
- ESM imports
- `@embedded32/can` when using CAN bindings or examples with frames

## Hardware requirements

None for parse/decode examples. SocketCAN optional when using `J1939CANBinding` with real interfaces.

## Browser compatibility

Decode functions are pure TypeScript and may be bundled for browser demos. SocketCAN and Node-only bindings are not browser-compatible.

## Common errors

| Error                         | Fix                                                          |
| ----------------------------- | ------------------------------------------------------------ |
| `unknown PGN` / sparse decode | PGN not in catalog - check `getPGNInfo`                      |
| Wrong priority/SA             | Confirm hex ID (`0x18F00401`) and `extended: true` on frames |
| Import `J1939Id` namespace    | Use `parseJ1939Id` / `buildJ1939Id` functions instead        |

## Related packages

- `@embedded32/can` - frame transport
- `@embedded32/sim` - ECUs that emit J1939 traffic
- `@embedded32/tools` - `simulate` and `j1939 monitor` commands
- `@embedded32/sdk-js` - application-level J1939 client

## Version compatibility

Use `@embedded32/j1939@2.0.0` with matching `@embedded32/can@2.0.0`. Regenerate legacy synthetic traces with the corrected signal layouts before comparing decoded values.

## License

MIT © Mukesh Mani Tripathi
