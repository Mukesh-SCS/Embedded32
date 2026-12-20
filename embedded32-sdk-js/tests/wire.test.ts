import {
  encodeFrame,
  decodeFrame,
  buildJ1939Id,
  parseJ1939Id,
  decodeSPNs,
} from '../src/j1939/codec.js';
import { J1939MessageBuilder } from '../src/j1939-api.js';

it('uses the same wire layout in the SDK and simulated ECUs', () => {
  const f = encodeFrame(0xf004, { engineSpeed: 1500, torque: 30 }, 0, 3);
  expect(Array.from(f.data)).toEqual([255, 255, 155, 224, 46, 255, 255, 255]);
  expect(decodeFrame(f).spns).toEqual({ engineSpeed: 1500, torque: 30 });
  expect(decodeSPNs(0xf004, new Uint8Array(8).fill(255))).toEqual({});
  expect(
    decodeSPNs(0xfeca, Uint8Array.from(J1939MessageBuilder.createDM1Fault(110, 16, 66).data))
  ).toMatchObject({ spn: 110, fmi: 16, occurrence: 66 });
  expect(parseJ1939Id(buildJ1939Id(0x1f004, 0))).toMatchObject({ pgn: 0x1f004, sourceAddress: 0 });
});
