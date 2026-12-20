# @embedded32/dashboard

The local dashboard displays simulated engine speed, temperature, active faults and raw CAN frames. It is a private workspace in the repository.

## Run locally

From the repository root run `npm ci` and `npm run build`. Start the simulator in one terminal.

```sh
npx embedded32-tools dashboard bridge
```

In a second terminal in the same folder, run `npm run dev -w @embedded32/dashboard`. Open the printed URL and choose **Connect**. The simulation listens on `ws://127.0.0.1:9001`. If you are already running the CLI WebSocket plugin, it provides the same service.

Under Engine ECU, choose **Start**, change RPM, then inject the coolant fault. Each connected window sees the same simulated state. Data frames use millisecond timestamps. Load is estimated from the simulated frame count and a nominal 250 kbit/s bus.

Start recording to keep up to 5,000 recent frames even while the table is paused. Stop to freeze the recording. Download **Trace JSON** for the website demo or **CSV** for decoded readings. The active fault list can contain several faults. The raw single-frame DM1 exercise is emitted when exactly one fault is active.

## License

MIT
