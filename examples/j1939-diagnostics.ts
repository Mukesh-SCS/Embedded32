/**
 * J1939 Diagnostics Example
 *
 * Demonstrates:
 * - Processing DM1 messages (active diagnostic trouble codes)
 * - Extracting lamp status and DTCs
 * - Filtering by SPN/FMI
 * - Generating diagnostic reports
 */

import { DiagnosticsManager } from '@embedded32/j1939';

async function diagnosticsExample(): Promise<void> {
  console.log('╔════════════════════════════════════════╗');
  console.log('║  J1939 Diagnostics Example             ║');
  console.log('╚════════════════════════════════════════╝\n');

  const dm = new DiagnosticsManager();

  // ========== 1. Simulate DM1 Message ==========
  console.log('1. Processing DM1 Messages (Active DTCs)');
  console.log('─'.repeat(40));

  // Two lamp bytes, one modern DTC, then two padding bytes.
  // MIL on. Engine speed (SPN 190), abnormal update rate (FMI 9), one occurrence.
  const dm1Data1 = [64, 255, 190, 0, 9, 1, 255, 255];
  const msg1 = dm.processDM1(0x01, dm1Data1);

  if (msg1) {
    console.log(`Device SA=0x${msg1.sourceAddress.toString(16).toUpperCase().padStart(2, '0')}`);
    console.log(`  MIL Status: ${msg1.lamps.mil ? 'ON' : 'OFF'}`);
    console.log(`  Flash: ${msg1.lamps.flash ? 'ON' : 'OFF'}`);
    console.log(`  Amber: ${msg1.lamps.amber ? 'ON' : 'OFF'}`);
    console.log(`  Protect: ${msg1.lamps.protect ? 'ON' : 'OFF'}`);
    console.log(`  Active DTCs: ${msg1.activeDTCs.length}`);

    for (const dtc of msg1.activeDTCs) {
      console.log(`    - SPN ${dtc.spn}: ${dtc.spnDescription}`);
      console.log(`      FMI ${dtc.fmi}: ${dtc.fmiDescription}`);
      console.log(`      Occurrence: ${dtc.oc}`);
    }
  }

  // ========== 2. Multiple Devices ==========
  console.log('\n2. Processing Multiple Devices');
  console.log('─'.repeat(40));

  // Coolant temperature, below normal. Then a second ECU with two lamps on.
  dm.processDM1(2, [0, 255, 110, 0, 1, 1, 255, 255]);
  dm.processDM1(3, [5, 255, 96, 0, 0, 1, 255, 255]);

  // ========== 3. Diagnostic Summary ==========
  console.log('\n3. Diagnostic Summary');
  console.log('─'.repeat(40));

  const summary = dm.getSummary();
  console.log(`Total Active DTCs: ${summary.totalActiveDTCs}`);
  console.log(`Device Count: ${summary.deviceCount}`);
  console.log(`Lamp Status:`);
  console.log(`  MIL: ${summary.lampStatus.mil} devices`);
  console.log(`  Amber: ${summary.lampStatus.amber} devices`);
  console.log(`  Protect: ${summary.lampStatus.protect} devices`);
  console.log(`Critical Faults: ${summary.hasCriticalFaults ? 'YES' : 'NO'}`);

  // ========== 4. Get All Active DTCs ==========
  console.log('\n4. All Active DTCs');
  console.log('─'.repeat(40));

  const allDTCs = dm.getActiveDTCs();
  console.log(`Total: ${allDTCs.length} codes\n`);

  for (const dtc of allDTCs) {
    console.log(dm.formatDTC(dtc));
  }

  // ========== 5. Filter by Device ==========
  console.log('\n5. Device-Specific DTCs');
  console.log('─'.repeat(40));

  const device1DTCs = dm.getActiveDTCs(0x01);
  console.log(`Device 0x01: ${device1DTCs.length} active DTC(s)`);
  for (const dtc of device1DTCs) {
    console.log(`  ${dm.formatDTC(dtc)}`);
  }

  // ========== 6. DM2 Message (Previously Active) ==========
  console.log('\n6. Processing DM2 Messages (Previously Active DTCs)');
  console.log('─'.repeat(40));

  // Simulate DM2: Historical fault that's no longer active
  const dm2Msg = dm.processDM2(1, [0, 255, 110, 0, 2, 1, 255, 255]);

  if (dm2Msg) {
    console.log(`Device SA=0x${dm2Msg.sourceAddress.toString(16).toUpperCase().padStart(2, '0')}`);
    console.log(`Previously Active DTCs: ${dm2Msg.previouslyActiveDTCs.length}`);
  }

  console.log('\n✅ Diagnostics example completed');
}

// Run example
diagnosticsExample().catch(console.error);
