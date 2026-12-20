/**
 * Tools CLI packaging tests
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.join(__dirname, '..', 'dist', 'cli.js');

function runCli(args: string[]) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8',
    timeout: 5000,
  });
}

describe('Tools CLI packaging', () => {
  beforeAll(() => {
    expect(fs.existsSync(CLI_PATH)).toBe(true);
    const content = fs.readFileSync(CLI_PATH, 'utf8');
    expect(content.startsWith('#!/usr/bin/env node')).toBe(true);
  });

  it('shows help for --help', () => {
    const result = runCli(['--help']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('EMBEDDED32 PLATFORM');
  });

  it('prints version for --version', () => {
    const result = runCli(['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Embedded32 CLI');
  });

  it('returns non-zero for unknown commands', () => {
    const result = runCli(['not-a-real-command']);
    expect(result.status).not.toBe(0);
  });
});

describe('hardware-free CLI exercises', () => {
  it('dumps a bounded, valid array with a source address of zero', () => {
    const result = runCli([
      'j1939',
      'dump',
      '--iface',
      'vehicle/overheat',
      '--pgn',
      'FECA',
      '--sa',
      '00',
      '--max-msgs',
      '1',
      '--duration',
      '0.8',
    ]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([
      expect.objectContaining({ pgn: 0xfeca, sa: 0, decoded: 'SPN 110 FMI 16 OC 1' }),
    ]);
  });
  it('observes CAN by ID and supports CSV', () => {
    const result = runCli([
      'can',
      'monitor',
      '--id',
      '18F00400',
      '--format',
      'csv',
      '--duration',
      '0.6',
      '--max-msgs',
      '2',
    ]);
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split('\n')).toHaveLength(3);
    expect(result.stdout.match(/18F00400/g)).toHaveLength(2);
  });
  it('monitors J1939 with exact PGN and SA filtering', () => {
    const result = runCli([
      'j1939',
      'monitor',
      '--pgn',
      'F004',
      '--sa',
      '00',
      '--max-msgs',
      '1',
      '--format',
      'json',
      '--duration',
      '0.6',
      '--no-spn',
    ]);
    expect(result.status).toBe(0);
    const row = JSON.parse(result.stdout);
    expect(row.pgn).toBe(0xf004);
    expect(row.decoded).toBeUndefined();
  });
  it('validates filters and rejects unimplemented formats', () => {
    for (const args of [
      ['j1939', 'dump', '--format', 'pcap'],
      ['can', 'monitor', '--id', '123xyz'],
      ['j1939', 'monitor', '--sa', '100'],
    ]) {
      expect(runCli(args).status).toBe(1);
    }
  });
  it('keeps send on an isolated loopback bus and decodes the result', () => {
    const args = [
      'j1939',
      'send',
      '--sa',
      '00',
      '--pgn',
      'F004',
      '--data',
      'FF FF FF E0 2E FF FF FF',
    ];
    expect(runCli(args).stdout).toContain('EngineSpeed=1500rpm');
    expect(runCli([...args, '--iface', 'can0']).status).toBe(1);
  });
  it('runs the selected ECU instead of displaying instructions', () => {
    const result = runCli(['ecu', 'simulate', '--engine', '--rpm', '1500', '--duration', '0.4']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('EngineSpeed=');
    expect(result.stdout).not.toContain('OutputSpeed=');
  });
});
