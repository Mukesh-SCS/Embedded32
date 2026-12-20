import { J1939TransportProtocol, parseBAM } from '../src/index.js';

describe('Transport protocol edge cases', () => {
  let tp: J1939TransportProtocol;

  beforeEach(() => {
    tp = new J1939TransportProtocol();
  });

  it('leaves BAM incomplete when packets are missing', () => {
    const pgn = 0xfef1;
    const session = tp.startBAM(pgn, 14, 2);
    tp.addBAMPacket(pgn, 1, [1, 2, 3, 4, 5, 6, 7]);

    expect(session.complete).toBe(false);
    expect(session.assembledData).toHaveLength(0);
  });

  it('assembles out-of-order BAM packets', () => {
    const pgn = 0xfef1;
    const session = tp.startBAM(pgn, 14, 2);
    tp.addBAMPacket(pgn, 2, [8, 9, 10, 11, 12, 13, 14]);
    tp.addBAMPacket(pgn, 1, [1, 2, 3, 4, 5, 6, 7]);

    expect(session.complete).toBe(true);
    expect(session.assembledData[0]).toBe(1);
    expect(session.assembledData[13]).toBe(14);
  });

  it('rejects duplicate packet index until all slots filled', () => {
    const pgn = 0xfef1;
    const session = tp.startBAM(pgn, 14, 2);
    tp.addBAMPacket(pgn, 1, [1, 2, 3, 4, 5, 6, 7]);
    expect(session.complete).toBe(false);
    tp.addBAMPacket(pgn, 1, [9, 9, 9, 9, 9, 9, 9]);
    tp.addBAMPacket(pgn, 2, [8, 9, 10, 11, 12, 13, 14]);

    expect(session.complete).toBe(true);
    expect(session.assembledData[0]).toBe(9);
    expect(session.assembledData[6]).toBe(9);
  });

  it('cleans up timed-out incomplete sessions', () => {
    const pgn = 0xfef9;
    const session = tp.startBAM(pgn, 20, 3);
    session.startTime = Date.now() - 5000;

    tp.cleanup(1000);
    expect(tp.addBAMPacket(pgn, 1, [1])).toBeNull();
  });

  it('rejects incomplete and non-BAM payloads', () => {
    expect(() => parseBAM([32, 16])).toThrow();
    expect(() => parseBAM([16, 16, 0, 3, 255, 1, 240, 0])).toThrow();
  });
});
import { EnhancedJ1939TP, type ReassembledMessage } from '../src/tp/EnhancedTP.js';
it('keeps two sources separate and never decodes acknowledgement bytes as data', () => {
  const decoder = new EnhancedJ1939TP();
  const events: ReassembledMessage[] = [];
  decoder.on('onMessageComplete', (event: ReassembledMessage) => events.push(event));
  try {
    decoder.processControlMessage(0, [19, 10, 0, 2, 255, 0xca, 0xfe, 0], 0, 1);
    expect(events).toHaveLength(0);
    for (const sa of [0, 1]) {
      decoder.processControlMessage(0, [32, 10, 0, 2, 255, 0xca, 0xfe, 0], sa, 255);
      decoder.processDataFrame(0xfeca, 1, [sa, 2, 3, 4, 5, 6, 7], sa);
    }
    for (const sa of [1, 0])
      decoder.processDataFrame(0xfeca, 2, [8, 9, sa, 255, 255, 255, 255], sa);
    expect(events.map((e) => e.data)).toEqual([
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 1],
      [0, 2, 3, 4, 5, 6, 7, 8, 9, 0],
    ]);
  } finally {
    decoder.destroy();
  }
});
it('keeps a truncated data packet from completing BAM', () => {
  const t = new J1939TransportProtocol();
  const s = t.startBAM(0xfeca, 10, 2);
  expect(t.addBAMPacket(0xfeca, 1, [1])).toBeNull();
  t.addBAMPacket(0xfeca, 2, [8, 9, 10, 255, 255, 255, 255]);
  expect(s.complete).toBe(false);
});
