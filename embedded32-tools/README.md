# @embedded32/tools

A free offline vehicle lab and command-line simulator. Learn how a reading becomes a CAN frame, decode an engine warning, and save the traffic for replay.

## First run

Use Node.js 22 or 24. Install the tools locally, then copy the self-contained vehicle lab to the current directory.

```sh
npm install @embedded32/tools@2
npx embedded32-tools lab
```

Open `Embedded32-Lab.html` in a browser. Set the engine to 1,500 rpm. Compare the highlighted bytes on J1939 and OBD-II. Select **Simulate overheat** to see a diagnostic warning. The other lessons cover arbitration, a UDS VIN request over ISO-TP, and LIN fan signals.

## Save and inspect traffic

```sh
npx embedded32-tools simulate vehicle/overheat --duration 5 --out drive.json
npx embedded32-tools monitor sim --duration 3
npx embedded32-tools log sim --duration 3 --out frames.jsonl
npx embedded32-tools can monitor --id 18F00400 --max-msgs 3
npx embedded32-tools j1939 monitor --pgn F004 --sa 00 --duration 2 --format json
npx embedded32-tools j1939 dump --iface vehicle/overheat --pgn FECA --duration 3 --format csv --output faults.csv
npx embedded32-tools ecu simulate --engine --transmission --scenario accel --duration 5
```

Each command starts an independent in-memory simulation. The profile `vehicle/basic-truck` produces normal readings. `vehicle/basic-car` uses the same teaching signals. `vehicle/overheat` adds 112 °C coolant and a periodic DM1 warning. To stop a continuous run, press Ctrl+C.

| Output                        | Usage                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `simulate --out drive.json`   | Import in the [trace player](https://mukesh-scs.github.io/Embedded32/demo/). Use a duration of 0.2 to 90 seconds, up to 5,000 frames. |
| `log sim --out frames.jsonl`  | Header plus one JSON record per frame for scripts                                                                                     |
| `j1939 dump`                  | JSON array or CSV for filtered analysis. Use `--output` for a new file.                                                               |
| `j1939 monitor --format json` | One object per matching frame on standard output                                                                                      |

Use new filenames. Existing captures are protected from overwrite. PGNs, CAN IDs and source filters use hexadecimal. `--max-msgs` counts matching frames. Give a duration when a filter might match nothing.

## Live dashboard

Run `npx embedded32-tools dashboard bridge` to start a local teaching server. The [dashboard UI](https://github.com/Mukesh-SCS/Embedded32/tree/main/embedded32-dashboard) runs separately from the repository. Choose **Connect** to use `ws://127.0.0.1:9001`.

## Practice encoding

```sh
npx embedded32-tools j1939 send --pgn F004 --sa 00 --data "FF FF FF E0 2E FF FF FF"
```

This exercise decodes 1,500 rpm on an isolated loopback bus. It cannot transmit to a vehicle. For the monitoring and logging commands, a named Linux SocketCAN interface requires a configured interface, a compatible kernel and the optional `socketcan` module. An in-memory simulation cannot supply a separate process listening to Linux `vcan0`.

## Development

From the [repository root](https://github.com/Mukesh-SCS/Embedded32), run `npm ci` and `npm run build`. For command options, run `npx embedded32-tools --help` or `npx embedded32-tools j1939 dump --help`. The offline file is bundled with the tools. Node.js 20.9 is the minimum declared by this package.

## License

MIT © Mukesh Mani Tripathi
