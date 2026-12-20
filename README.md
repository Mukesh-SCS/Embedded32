# Embedded32

Learn how vehicles share data by changing engine speed, watching CAN frames and decoding a fault. Embedded32 is free, MIT licensed and works without a vehicle, CAN adapter or account.

**[Open the vehicle lab](https://mukesh-scs.github.io/Embedded32/vehicle-lab.html)** · [Replay a trace](https://mukesh-scs.github.io/Embedded32/demo/) · [Four classroom labs](labs/README.md) · [Upgrade to v2](UPDATE.md)

The online lab requires the updated GitHub Pages deployment. To start offline, download the repository ZIP, extract it and double-click `apps/site/public/vehicle-lab.html`. The file contains everything it needs. You can copy it to a classroom computer or share it with a student.

[![Compare the J1939 and OBD-II bytes for 1,500 rpm](docs/engine-speed.svg)](https://mukesh-scs.github.io/Embedded32/vehicle-lab.html)

## Try this first

1. At **1,500 rpm**, select J1939 engine speed. Bytes 4 and 5 are `E0 2E`. Read the low byte first to get `0x2EE0`, or 12,000. Multiply by 0.125 to get 1,500 rpm.
2. Switch to **OBD-II**. The same speed is `17 70`. Here the high byte comes first, so `0x1770` gives 6,000. Divide by four. Move the RPM slider and try the calculation again.
3. Select **Run drive**, then **Simulate overheat**. Find the coolant temperature and the active diagnostic message. In this exercise 112 °C triggers SPN 110, FMI 16.
4. Select **Export J1939** and import the JSON in the [trace player](https://mukesh-scs.github.io/Embedded32/demo/). Pause on the warning to inspect its bytes.

## Five interactive lessons

| Lesson          | What you can change or inspect                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| J1939           | Speed, RPM and coolant broadcasts, a DM1 warning, parameter group numbers (PGNs) and suspect parameter numbers (SPNs) |
| CAN arbitration | Two simultaneous 11-bit data frame IDs and the first bit that decides priority                                        |
| OBD-II          | Service 01 request and reply for engine speed, road speed or coolant temperature                                      |
| UDS over ISO-TP | A sample VIN read split into a first frame, flow control and consecutive frames                                       |
| LIN             | A simulated fan, protected identifier parity and classic versus enhanced checksums                                    |

Each lesson has a short question with feedback. The drive and fault thresholds are synthetic teaching examples. The lab does not connect to a vehicle. The package collection covers a subset of the protocols and should not be used for safety decisions or compliance testing.

## Run the simulator locally

Use Node.js 22 or 24 and npm 9 or newer. From the repository root, run the following commands.

```sh
npm ci
npm run build
npx embedded32-tools simulate vehicle/overheat --duration 5 --out drive.json
```

You should see engine and transmission readings and a DM1 warning. Import `drive.json` into the trace player. To run the site locally, use `npm run site` and open the demo from the homepage.

| Goal                                              | Command                                                          |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| Simulate normal operation                         | `npx embedded32-tools simulate vehicle/basic-truck --duration 5` |
| Watch an in-process simulated bus                 | `npx embedded32-tools monitor sim --duration 3`                  |
| Save individual JSON records for analysis         | `npx embedded32-tools log sim --duration 3 --out frames.jsonl`   |
| Run the four classroom solutions                  | `npm run test:labs`                                              |
| Refresh the standalone HTML after editing the lab | `npm run build:lab`                                              |

Once version 2 is on npm, you can get the standalone HTML without cloning the repository.

```sh
npx --yes --package=@embedded32/tools@2.0.0 embedded32-tools lab
```

Open `Embedded32-Lab.html` in your browser. For a walkthrough of your first Node.js program, see [Getting started](docs/getting-started.md).

## Live dashboard

For the [local dashboard](embedded32-dashboard/README.md), start `npx embedded32-tools dashboard bridge` and run `npm run dev -w @embedded32/dashboard` in a second terminal. Choose **Connect**, start the virtual engine and change RPM. Record a fault and export it to the trace player.

## Package selection

| Goal                    | Start here                                    |
| ----------------------- | --------------------------------------------- |
| Learn CAN basics        | `@embedded32/can`                             |
| Parse/decode J1939      | `@embedded32/j1939`                           |
| Simulate multiple ECUs  | `@embedded32/sim` + `@embedded32/tools`       |
| Build a small runtime   | `@embedded32/core` + `@embedded32/supervisor` |
| Bridge to MQTT/Ethernet | `@embedded32/bridge` + `@embedded32/ethernet` |
| App integration         | `@embedded32/sdk-js`                          |

See the [package guide](docs/package-guide.md).

## Architecture overview

```mermaid
flowchart TB
  subgraph apps [Applications]
    CLI["@embedded32/cli"]
    Tools["@embedded32/tools"]
    SDK["@embedded32/sdk-js"]
  end
  subgraph runtime [Runtime]
    SUP["@embedded32/supervisor"]
    CORE["@embedded32/core"]
  end
  subgraph protocol [Protocol]
    J1939["@embedded32/j1939"]
    CAN["@embedded32/can"]
  end
  subgraph connect [Connectivity]
    BR["@embedded32/bridge"]
    ETH["@embedded32/ethernet"]
  end
  SIM["@embedded32/sim"]
  CLI --> SUP
  Tools --> SIM
  SDK --> J1939
  SUP --> CORE
  SUP --> BR
  SIM --> J1939
  J1939 --> CAN
  BR --> ETH
  BR --> J1939
  CORE --> CAN
```

Read the [architecture notes](docs/architecture.md).

## Hardware-free usage

- `MockCANDriver` and `VirtualCANPort` in `@embedded32/can`
- `SimulationRunner` and vehicle profiles in `@embedded32/sim`
- `embedded32-tools simulate` for decoded traffic in the terminal
- Examples under `examples/` and package `examples/` directories
- Browser demo at `/demo` on the docs site (`apps/demo/`) with synthetic traces

## Optional hardware

Linux SocketCAN monitoring requires a compatible kernel, the optional `socketcan` module and an existing interface. The in-memory simulator works on Windows, Linux and macOS. Physical bus access is outside the scope of the browser lab. See [Getting started](docs/getting-started.md#optional-socketcan-linux--wsl).

## Educational labs

Four classroom labs ship under `labs/`.

1. CAN communication basics
2. J1939 messaging
3. Multi-ECU simulation
4. Diagnostics and fault injection

See the [lab catalog](labs/README.md).

## Documentation

| Document                                                                       | Description                                      |
| ------------------------------------------------------------------------------ | ------------------------------------------------ |
| [docs/getting-started.md](docs/getting-started.md)                             | 15-minute hardware-free quickstart               |
| [docs/package-guide.md](docs/package-guide.md)                                 | Which package to install                         |
| [docs/architecture.md](docs/architecture.md)                                   | System architecture                              |
| [docs/concepts/](docs/concepts/)                                               | CAN, J1939, simulation, diagnostics, bridge      |
| [docs/api/](docs/api/)                                                         | Generated TypeDoc reference (`npm run docs:api`) |
| [docs/maintainers/monorepo-workflow.md](docs/maintainers/monorepo-workflow.md) | Build, test, verify commands                     |

## Contributing

Contributions are welcome - documentation, labs, tests, and packaging improvements are especially helpful.

- Read [CONTRIBUTING.md](CONTRIBUTING.md)
- Run `npm run verify` before opening a pull request
- Report bugs via [GitHub Issues](https://github.com/Mukesh-SCS/Embedded32/issues)

## Project history

See [the changelog](CHANGELOG.md) for the v2 changes and [the original roadmap](ROADMAP.md) for the earlier education project.

## Citation

If you use Embedded32 in academic work, see [docs/citation.md](docs/citation.md).

Machine-readable metadata: [CITATION.cff](CITATION.cff). A Zenodo DOI badge will be added after the first archived release - see [docs/maintainers/zenodo-release.md](docs/maintainers/zenodo-release.md). **Do not cite a DOI until it appears in those files.**

## License

MIT License - see [LICENSE](LICENSE).

## Security reporting

Report vulnerabilities privately - see [SECURITY.md](SECURITY.md).  
Do not post exploit details in public issues.

## Maintainer information

- **Maintainer:** Mukesh Mani Tripathi
- **Repository:** https://github.com/Mukesh-SCS/Embedded32
- **npm scope:** `@embedded32/*` (publish controlled by maintainers)
