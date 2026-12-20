import {
  arbitrateCan,
  decodeObdReply,
  j1939Sample,
  linFrame,
  obdExchange,
  vinExchange,
  type LabReadings,
  type LabFrame,
} from '../../embedded32-sim/src/lab';
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const text = (id: string, value: string | number) => {
  const node = el(id);
  if (node.textContent !== String(value)) node.textContent = String(value);
};
const hex = (n: number, len = 2) => n.toString(16).toUpperCase().padStart(len, '0');
const binary = (n: number) => n.toString(2).padStart(11, '0');
function button(parent: string, label: string, action: () => void) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = action;
  el(parent).append(b);
  return b;
}
const titles = ['J1939', 'CAN arbitration', 'OBD-II', 'UDS / ISO-TP', 'LIN'];
const lessons = [
  [
    'Truck broadcasts',
    'An electronic control unit (ECU) broadcasts readings using a 29-bit CAN ID. Pick a message to decode its highlighted bytes.',
  ],
  [
    'Which message goes first?',
    'Two nodes start sending 11-bit CAN data frames together. Change either identifier to see where one node loses arbitration.',
  ],
  [
    'Ask for a reading',
    'Unlike a periodic broadcast, this exchange starts with a scan tool request. Pick a parameter ID (PID) to see both messages.',
  ],
  [
    'Read a virtual VIN',
    'A vehicle identification number needs more than one Classical CAN frame. Follow the five messages in order.',
  ],
  [
    'Cabin fan on a LIN bus',
    'A controller schedules a response from a cabin fan. Change its setting and compare the two checksum methods.',
  ],
];
const questions: [string, string[], number, string][] = [
  [
    'Which J1939 signal reports engine speed?',
    ['SPN 110', 'SPN 190', 'SPN 84'],
    1,
    'SPN 190 is crankshaft speed. SPN 110 is coolant and SPN 84 is wheel-based speed.',
  ],
  [
    'Which 11-bit ID wins if both start together?',
    ['0x320', '0x120', 'Both'],
    1,
    'A dominant zero beats a recessive one at the first different bit.',
  ],
  [
    'What RPM do OBD-II data bytes 17 70 represent?',
    ['600', '6,000', '1,500'],
    2,
    'Hex 1770 equals 6,000. Divide by four to get 1,500 rpm.',
  ],
  [
    'What follows the first frame in this VIN exchange?',
    ['Flow control', 'Another request', 'VIN complete'],
    0,
    'The receiver grants permission to continue with a flow control frame.',
  ],
  [
    'What does the enhanced checksum also cover?',
    ['Break', 'Protected ID', 'Sync byte'],
    1,
    'The enhanced method includes the protected identifier before the data.',
  ],
];
let mode = 0,
  selected = 0,
  pid: 5 | 12 | 13 = 12,
  seconds = 0;
let timer: number | undefined;
const completed = new Set<number>();
const values = (): LabReadings => ({
  rpm: +input('rpm').value,
  speed: +input('speed').value,
  coolant: +input('coolant').value,
});
type Row = {
  id: string;
  label: string;
  value: string;
  bytes: number[];
  marks: number[];
  result: string;
  math: string;
  explain: string;
  topic: string;
};
const address = (f: LabFrame) => hex(f.id, f.extended ? 8 : 3);
function truckRows(v: LabReadings): Row[] {
  const [rpm, speed, temp, dm] = j1939Sample(v);
  const fault = dm.data[2] !== 0;
  const row = (
    frame: LabFrame,
    label: string,
    value: string,
    marks: number[],
    result: string,
    math: string,
    explain: string,
    spn: string
  ): Row => ({
    id: address(frame),
    label,
    value,
    bytes: frame.data,
    marks,
    result,
    math,
    explain,
    topic: `PGN ${(frame.id >> 8) & 0xffff} · ${spn} · SOURCE 00`,
  });
  return [
    row(
      rpm,
      'EEC1 · Engine',
      v.rpm + ' rpm',
      [3, 4],
      'Engine speed',
      `(${rpm.data[3]} + ${rpm.data[4]} × 256) × 0.125 = ${v.rpm} rpm`,
      `Bytes 4 and 5 store the low byte first. Read ${hex(rpm.data[3])} ${hex(rpm.data[4])} as 0x${hex(v.rpm * 8, 4)}. Each count adds 0.125 rpm. Compare this reading with PID 0C in OBD-II.`,
      'SPN 190'
    ),
    row(
      speed,
      'CCVS1 · Road',
      v.speed + ' km/h',
      [1, 2],
      'Wheel-based speed',
      `(${speed.data[1]} + ${speed.data[2]} × 256) ÷ 256 = ${v.speed} km/h`,
      'The first highlighted byte holds fractions of a km/h. This slider uses whole numbers, so that byte stays at zero.',
      'SPN 84'
    ),
    row(
      temp,
      'ET1 · Coolant',
      v.coolant + ' °C',
      [0],
      'Coolant temperature',
      `${temp.data[0]} − 40 = ${v.coolant} °C`,
      'The offset lets one unsigned byte represent temperatures below zero. Try 105 °C, then inspect the DM1 message.',
      'SPN 110'
    ),
    row(
      dm,
      'DM1 · Faults',
      fault ? '1 active' : 'Clear',
      [0, 2, 3, 4, 5],
      fault ? 'High coolant temperature' : 'No active codes',
      fault ? 'SPN 110  ·  FMI 16  ·  Count 1' : '00 00 00 00  →  no active DTC',
      fault
        ? 'Byte 1 turns on the amber lamp. Bytes 3 to 6 describe a trouble code. FMI 16 means moderately above normal. This lab uses 105 °C as its example threshold.'
        : 'Raise coolant to 105 °C to trigger a simulated diagnostic trouble code (DTC). The first two bytes describe lamps. The last two FF bytes are padding.',
      fault ? 'SPN 110' : 'DM1'
    ),
  ];
}
function obdRows(v: LabReadings): Row[] {
  const [q, a] = obdExchange(v, pid);
  const reply = decodeObdReply(a)!;
  const title = pid === 12 ? 'Engine speed' : pid === 13 ? 'Vehicle speed' : 'Coolant temperature';
  const value = reply.value + ' ' + reply.unit;
  const formula =
    pid === 12
      ? `(${a.data[3]} × 256 + ${a.data[4]}) ÷ 4`
      : pid === 5
        ? `${a.data[3]} − 40`
        : String(a.data[3]);
  return [
    {
      id: address(q),
      label: 'Scan tool',
      value: 'Request',
      bytes: q.data,
      marks: [1, 2],
      topic: 'FUNCTIONAL REQUEST · 11-BIT CAN',
      result: 'Request ' + title.toLowerCase(),
      math: `02 = 2 bytes   01 = current data   ${hex(pid)} = PID`,
      explain:
        'The first byte counts the service and PID. Trailing zeros pad the single frame. Select the reply below the request.',
    },
    {
      id: address(a),
      label: 'Engine ECU',
      value,
      bytes: a.data,
      marks: pid === 12 ? [3, 4] : [3],
      topic: `SERVICE 41 · PID ${hex(pid)} · 11-BIT CAN`,
      result: title,
      math: `${formula} = ${value}`,
      explain:
        pid === 12
          ? 'Here the high byte comes first. Compare this reply with J1939 EEC1 at the same engine speed. The scale and byte order both change.'
          : '41 is the positive response to service 01. The next byte echoes the PID, followed by the requested reading.',
    },
  ];
}
function canRows(): Row[] {
  const a = +input('nodeA').value,
    b = +input('nodeB').value;
  const { winner, decidingBit } = arbitrateCan(a, b);
  return [a, b].map((id, i) => ({
    id: hex(id, 3),
    label: 'Node ' + (i ? 'B' : 'A'),
    value: winner === null ? 'Tie' : winner === id ? 'Wins' : 'Waits',
    bytes: Array.from(binary(id), Number),
    marks: decidingBit === null ? [] : [10 - decidingBit],
    result: winner === null ? 'Equal identifiers' : `0x${hex(winner, 3)} wins arbitration`,
    topic: 'STANDARD CAN · IDENTIFIER BITS',
    math: `A  ${binary(a)}  (${a})\nB  ${binary(b)}  (${b})`,
    explain:
      decidingBit === null
        ? 'Identical identifiers do not decide arbitration. Differing data later in the frame can cause an error.'
        : `Bit ${decidingBit} is the first mismatch, reading from bit 10 down to 0. A zero dominates a one. The losing node stops and retries when the bus is idle.`,
  }));
}
function vinRows(): Row[] {
  const vin = 'TEST1234567890123';
  const details: [string, string, number[], string, string][] = [
    [
      'Request',
      'Read VIN',
      [1, 2, 3],
      '22 F1 90',
      'Service 22 reads a data identifier. F190 selects the simulated VIN.',
    ],
    [
      'First frame',
      '20 bytes',
      [0, 1, 2, 3, 4],
      '0x014 = 20 bytes',
      'The 20 bytes are the service response 62, identifier F190 and 17 VIN characters. Only three characters fit in this first frame.',
    ],
    [
      'Flow control',
      'Continue',
      [0, 1, 2],
      '30 00 00',
      'The tester allows the ECU to continue without another block limit or extra separation delay.',
    ],
    [
      'Consecutive 1',
      '7 bytes',
      [0],
      '21 → sequence 1',
      'Seven more VIN characters arrive. The first nibble 2 marks a consecutive frame.',
    ],
    [
      'Consecutive 2',
      '7 bytes',
      [0],
      '22 → sequence 2',
      'The last seven characters complete the 17-character sample. The VIN is synthetic.',
    ],
  ];
  return vinExchange(vin).map((frame, i) => {
    const [label, value, marks, math, explain] = details[i];
    const count = [0, 3, 3, 10, 17][i];
    return {
      id: address(frame),
      label,
      value,
      marks,
      bytes: frame.data,
      result: label,
      topic: `MESSAGE ${i + 1} / 5 · ${frame.id === 0x7e0 ? 'TESTER' : 'ECU'}`,
      math: math + '\nVIN  ' + vin.slice(0, count) + '·'.repeat(17 - count),
      explain,
    };
  });
}
function linRows(): Row[] {
  const fan = +input('fan').value;
  const enhanced = input('enhanced').checked;
  const f = linFrame(0x12, [fan, fan ? 1 : 0], enhanced);
  const sum = (enhanced ? f.pid : 0) + fan + f.data[1];
  return [
    {
      id: 'PID ' + hex(f.pid),
      label: 'Fan command',
      value: fan + '%',
      marks: [1, 4],
      bytes: [0x55, f.pid, ...f.data, f.checksum],
      result: enhanced ? 'Enhanced checksum' : 'Classic checksum',
      topic: 'SYNC · PID · DATA × 2 · CHECKSUM',
      math: `ID 12 → P0 ${f.p0}, P1 ${f.p1} → PID ${hex(f.pid)}\n255 − ${sum > 255 ? sum - 255 : sum} = ${f.checksum} (0x${hex(f.checksum)})`,
      explain: `After the break, 55 synchronizes nodes. This lab defines two data bytes for fan percentage and enable. Add ${enhanced ? 'the protected ID and ' : ''}both data bytes and subtract 255 on carry. Invert that sum for the checksum.`,
    },
  ];
}
function render() {
  const v = values();
  text('rpmDisplay', v.rpm.toLocaleString('en-US'));
  text('speedDisplay', v.speed);
  text('tempDisplay', v.coolant);
  text('r', v.rpm + ' rpm');
  text('s', v.speed + ' km/h');
  text('c', v.coolant + ' °C');
  text('health', v.coolant >= 105 ? 'Fault' : 'Normal');
  el('health').classList.toggle('warn', v.coolant >= 105);
  text('hot', v.coolant >= 105 ? 'Clear overheat' : 'Simulate overheat');
  text('elapsed', seconds.toFixed(1) + ' s');
  el('meter').style.setProperty('--percent', v.rpm / 35 + '%');
  el('road').setAttribute('stroke-dashoffset', String(-seconds * 90));
  const rows =
    mode === 0
      ? truckRows(v)
      : mode === 1
        ? canRows()
        : mode === 2
          ? obdRows(v)
          : mode === 3
            ? vinRows()
            : linRows();
  if (el('frames').children.length !== rows.length) {
    el('frames').replaceChildren();
    rows.forEach((_, i) => {
      const b = button('frames', '', () => {
        selected = i;
        render();
      });
      for (const tag of ['code', 'span', 'strong']) b.append(document.createElement(tag));
    });
  }
  rows.forEach(({ id, label, value }, i) => {
    const b = el('frames').children[i];
    b.setAttribute('aria-pressed', String(i === selected));
    [id, label, value].forEach((s, k) => {
      if (b.children[k].textContent !== s) b.children[k].textContent = s;
    });
  });
  const line = rows[selected];
  text('topic', line.topic);
  text('result', line.result);
  text('math', line.math);
  text('explain', line.explain);
  el('bytes').replaceChildren(
    ...line.bytes.map((byte, i) => {
      const b = document.createElement('div');
      b.className = 'byte' + (line.marks.includes(i) ? ' active' : '');
      const idx = document.createElement('small');
      idx.textContent = mode === 1 ? 'b' + (10 - i) : String(i + 1);
      b.append(idx, mode === 1 ? String(byte) : hex(byte));
      b.title = 'Decimal ' + byte;
      return b;
    })
  );
}
function choose(n: number) {
  mode = n;
  selected = n === 2 ? 1 : 0;
  Array.from(el('protocols').children).forEach((b, i) =>
    b.setAttribute('aria-pressed', String(i === n))
  );
  text('lesson', lessons[n][0]);
  text('guide', lessons[n][1]);
  el('choices').replaceChildren();
  el('frames').replaceChildren();
  if (mode === 1) {
    el('choices').innerHTML =
      '<label>Node A (dec)<input type="range" id="nodeA" min="0" max="2047" value="288"></label><label>Node B (dec)<input type="range" id="nodeB" min="0" max="2047" value="304"></label>';
  } else if (mode === 2) {
    for (const [id, label] of [
      [12, '0C · RPM'],
      [13, '0D · Speed'],
      [5, '05 · Coolant'],
    ] as const) {
      const b = button('choices', label, () => {
        pid = id;
        selected = 1;
        for (const other of el('choices').children)
          other.setAttribute('aria-pressed', String(other === b));
        render();
      });
      b.setAttribute('aria-pressed', String(id === pid));
    }
  } else if (mode === 4) {
    el('choices').innerHTML =
      '<label>Fan level<input type="range" id="fan" min="0" max="100" value="40"></label><label><input type="checkbox" id="enhanced" checked> Enhanced</label>';
  }
  const [q, opts, correct, why] = questions[n];
  const score = () => text('score', `QUICK CHECK   /   ${completed.size} OF 5 SOLVED`);
  text('question', q);
  score();
  text('feedback', completed.has(n) ? why : '');
  el('answers').replaceChildren();
  opts.forEach((value, index) => {
    const answer = button('answers', value, () => {
      const ok = index === correct;
      if (ok) completed.add(n);
      text('feedback', ok ? 'Correct. ' + why : 'Try again. Check the worked example above.');
      for (const b of el('answers').children)
        b.setAttribute('aria-pressed', String(ok && answer === b));
      score();
    });
  });
  render();
}
titles.forEach((t, i) => button('protocols', t, () => choose(i)));
el('choices').oninput = render;
type TraceRow = { timestampMs: number; id: string; extended: boolean; data: number[] };
const trace: TraceRow[] = [];
function record() {
  const ms = trace.length ? trace[trace.length - 1].timestampMs + 247 : 0;
  j1939Sample(values()).forEach((f, i) =>
    trace.push({ timestampMs: ms + i, id: address(f), extended: f.extended, data: f.data })
  );
  if (trace.length > 4800) trace.splice(0, 4);
}
let resume = false;
function pause(keepPosition = false) {
  resume = keepPosition;
  clearInterval(timer);
  timer = undefined;
  el('play').classList.remove('running');
  text('play', resume ? 'Resume' : 'Run drive');
  text('state', resume ? 'PAUSED' : 'MANUAL');
}
function set(r: number, s: number, c: number) {
  input('rpm').value = String(r);
  input('speed').value = String(s);
  input('coolant').value = String(c);
  record();
  render();
}
for (const id of ['rpm', 'speed', 'coolant'])
  input(id).oninput = () => {
    pause();
    record();
    render();
  };
el('reset').onclick = () => {
  pause();
  seconds = 0;
  trace.length = 0;
  pid = 12;
  set(1500, 72, 90);
  choose(0);
  text('notice', '');
};
el('play').onclick = () => {
  if (timer !== undefined) {
    pause(true);
    return;
  }
  if (!resume) {
    seconds = 0;
    trace.length = 0;
    set(750, 0, 78);
  }
  resume = false;
  el('play').classList.add('running');
  text('play', 'Pause');
  text('state', 'DRIVING');
  timer = window.setInterval(() => {
    seconds += 0.25;
    const load = Math.min(1, seconds / 7, Math.max(0, (20 - seconds) / 6));
    set(
      Math.round((750 + load * 1500) / 25) * 25,
      Math.round(load * 90),
      Math.round(78 + seconds * 0.8)
    );
    if (seconds >= 20) {
      pause();
      text('state', 'FINISHED');
    }
  }, 250);
};
el('hot').onclick = () => {
  pause();
  const v = values();
  set(v.rpm, v.speed, v.coolant >= 105 ? 90 : 112);
  choose(0);
  selected = 3;
  render();
};
el('save').title = 'Download J1939 samples in the Embedded32 trace format';
el('save').onclick = () => {
  const frames = trace.map((f) => ({ ...f, timestampMs: f.timestampMs - trace[0].timestampMs }));
  const data = {
    format: 'embedded32-trace-v1',
    source: 'synthetic',
    scenario: 'vehicle-lab',
    description: 'J1939 snapshots on a synthetic 250 ms timeline',
    frames,
  };
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.href = url;
  a.download = 'Embedded32-J1939.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  text(
    'notice',
    `Exported ${frames.length} J1939 frames for the Embedded32 trace player. Only the latest 1,200 snapshots are kept.`
  );
};
choose(0);
record();
