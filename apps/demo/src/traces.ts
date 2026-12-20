// AUTO-GENERATED from examples/traces/ by apps/demo/scripts/generate-traces.mjs
// Do not edit by hand - run `node apps/demo/scripts/generate-traces.mjs` to refresh.

import type { Trace } from './types';

export const TRACES: Trace[] = [
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "normal-operation",
    "description": "Engine and transmission broadcasts at cruise-like values",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          64,
          31,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 100,
        "id": "0x18F00003",
        "extended": true,
        "data": [
          255,
          0,
          25,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 200,
        "id": "0x18FEEE00",
        "extended": true,
        "data": [
          125,
          255,
          255,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 300,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          65,
          31,
          255,
          255,
          255
        ]
      }
    ]
  },
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "engine-overheat",
    "description": "Coolant temperature elevated followed by DM1 active fault from engine ECU",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18FEEE00",
        "extended": true,
        "data": [
          150,
          255,
          255,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 100,
        "id": "0x18FECA00",
        "extended": true,
        "data": [
          4,
          255,
          110,
          0,
          16,
          1,
          255,
          255
        ]
      },
      {
        "timestampMs": 200,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          100,
          50,
          20,
          255,
          255,
          255
        ]
      }
    ]
  },
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "sensor-failure",
    "description": "Barometric pressure is unavailable with a sensor fault",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18FEF500",
        "extended": true,
        "data": [
          255,
          255,
          255,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 100,
        "id": "0x18FECA00",
        "extended": true,
        "data": [
          4,
          255,
          108,
          0,
          2,
          1,
          255,
          255
        ]
      }
    ]
  },
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "high-bus-load",
    "description": "Rapid alternating EEC1 and ETC1 frames for bus load discussion",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          40,
          20,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 10,
        "id": "0x18F00003",
        "extended": true,
        "data": [
          255,
          0,
          25,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 20,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          41,
          20,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 30,
        "id": "0x18F00003",
        "extended": true,
        "data": [
          255,
          0,
          25,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 40,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          42,
          20,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 50,
        "id": "0x18F00003",
        "extended": true,
        "data": [
          255,
          0,
          25,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 60,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          43,
          20,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 70,
        "id": "0x18F00003",
        "extended": true,
        "data": [
          255,
          0,
          25,
          255,
          255,
          255,
          255,
          255
        ]
      }
    ]
  },
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "address-claim-conflict",
    "description": "Two ECUs send Address Claimed (PGN 60928) for source address 0x00 with different NAME values",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18EEFF00",
        "extended": true,
        "data": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1
        ]
      },
      {
        "timestampMs": 50,
        "id": "0x18EEFF00",
        "extended": true,
        "data": [
          255,
          255,
          255,
          255,
          255,
          255,
          255,
          255
        ]
      },
      {
        "timestampMs": 100,
        "id": "0x18F00400",
        "extended": true,
        "data": [
          255,
          255,
          125,
          40,
          25,
          255,
          255,
          255
        ]
      }
    ]
  },
  {
    "format": "embedded32-trace-v1",
    "source": "synthetic",
    "scenario": "multi-packet-message",
    "description": "Simplified TP.BAM announce and data frames for teaching (not full transport validation)",
    "frames": [
      {
        "timestampMs": 0,
        "id": "0x18ECFF00",
        "extended": true,
        "data": [
          32,
          18,
          0,
          3,
          255,
          202,
          254,
          0
        ]
      },
      {
        "timestampMs": 50,
        "id": "0x18EBFF00",
        "extended": true,
        "data": [
          1,
          4,
          255,
          110,
          0,
          16,
          1,
          190
        ]
      },
      {
        "timestampMs": 100,
        "id": "0x18EBFF00",
        "extended": true,
        "data": [
          2,
          0,
          9,
          1,
          108,
          0,
          2,
          1
        ]
      },
      {
        "timestampMs": 150,
        "id": "0x18EBFF00",
        "extended": true,
        "data": [
          3,
          84,
          0,
          2,
          1,
          255,
          255,
          255
        ]
      }
    ]
  }
];

export function getTrace(scenario: string): Trace | undefined {
  return TRACES.find((t) => t.scenario === scenario);
}
