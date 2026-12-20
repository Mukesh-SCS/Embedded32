import React, { useState } from 'react';
import { useDashboard } from '../hooks/useDashboardState';
import { sendCommand } from '../services/ws';

interface FaultType {
  spn: number;
  fmi: number;
  description: string;
}

const FAULT_TYPES: FaultType[] = [
  { spn: 110, fmi: 16, description: 'Coolant temperature above normal' },
  { spn: 190, fmi: 2, description: 'Erratic engine speed signal' },
  { spn: 100, fmi: 1, description: 'Low engine oil pressure' },
  { spn: 168, fmi: 0, description: 'High battery voltage' },
  { spn: 84, fmi: 9, description: 'Abnormal vehicle speed update rate' },
];

const ECUSimulatorControls: React.FC = () => {
  const { state } = useDashboard();
  const { engineRunning, rpm } = state;
  const [selectedFault, setSelectedFault] = useState(FAULT_TYPES[0]);
  const activeFaults = new Set(state.dm1Faults.map((f) => f.spn));
  const startEngine = () => sendCommand({ type: 'command', target: 'engine', action: 'start' });
  const stopEngine = () => sendCommand({ type: 'command', target: 'engine', action: 'stop' });
  const injectFault = () => sendCommand({ type: 'j1939.dm1.inject', ...selectedFault });
  const clearFault = (spn: number) => sendCommand({ type: 'j1939.dm1.clear', spn });
  const clearAllFaults = () => sendCommand({ type: 'j1939.dm1.clear' });
  const adjustRpm = (delta: number) =>
    sendCommand({ type: 'engine.rpm.adjust', targetRpm: Math.max(0, Math.min(3000, rpm + delta)) });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Engine Control Card */}
      <div className="card">
        <div className="card-header">
          <span>Engine ECU</span>
          <span className={`status-pill ${engineRunning ? 'ok' : 'danger'}`}>
            {engineRunning ? '🟢 Running' : '🔴 Stopped'}
          </span>
        </div>
        <div className="card-body" style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={startEngine}
            disabled={!state.connected || engineRunning}
            className="btn btn-primary"
            style={{ opacity: engineRunning ? 0.5 : 1 }}
          >
            Start
          </button>
          <button
            onClick={stopEngine}
            disabled={!engineRunning}
            className="btn btn-outline"
            style={{ opacity: !engineRunning ? 0.5 : 1 }}
          >
            Stop
          </button>
        </div>
      </div>

      {/* RPM Card */}
      <div className="card">
        <div className="card-header">
          <span>Engine RPM</span>
        </div>
        <div className="card-body rpm-card">
          <div className="rpm-value">{rpm}</div>
          <div className="rpm-controls">
            <button
              onClick={() => adjustRpm(-100)}
              disabled={!engineRunning}
              className="btn btn-outline"
              style={{ opacity: !engineRunning ? 0.5 : 1 }}
            >
              ⬇️ -100
            </button>
            <button
              onClick={() => adjustRpm(100)}
              disabled={!engineRunning}
              className="btn btn-outline"
              style={{ opacity: !engineRunning ? 0.5 : 1 }}
            >
              ⬆️ +100
            </button>
          </div>
        </div>
      </div>

      {/* Fault Injection Card */}
      <div className="card" style={{ border: '2px solid #f97316' }}>
        <div className="card-header">
          <span>Fault Injection</span>
          {activeFaults.size > 0 && (
            <span className="status-pill danger">⚠️ {activeFaults.size} Active</span>
          )}
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              value={selectedFault.spn}
              onChange={(e) => {
                const fault = FAULT_TYPES.find((f) => f.spn === parseInt(e.target.value));
                if (fault) setSelectedFault(fault);
              }}
              style={{
                flex: 1,
                padding: '4px 8px',
                border: '1px solid #f97316',
                borderRadius: 4,
                fontSize: 12,
                backgroundColor: '#fef3c7',
                color: '#333',
              }}
            >
              {FAULT_TYPES.map((fault) => (
                <option key={fault.spn} value={fault.spn}>
                  SPN {fault.spn} - {fault.description}
                </option>
              ))}
            </select>
            <button disabled={!state.connected} onClick={injectFault} className="btn btn-primary">
              Inject
            </button>
          </div>

          {/* Active Faults */}
          {activeFaults.size > 0 && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6, color: '#6b7280' }}>
                Active Faults:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {Array.from(activeFaults).map((spn) => {
                  const fault = FAULT_TYPES.find((f) => f.spn === spn);
                  return fault ? (
                    <div
                      key={spn}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 8px',
                        background: '#b45309',
                        color: fault.fmi === 2 ? '#000' : 'white',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 600,
                      }}
                    >
                      <span>SPN {spn}</span>
                      <button
                        onClick={() => clearFault(spn)}
                        style={{
                          background: 'rgba(0,0,0,0.2)',
                          border: 'none',
                          color: 'inherit',
                          cursor: 'pointer',
                          padding: '0px 4px',
                          borderRadius: 2,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : null;
                })}
              </div>
              <button
                onClick={clearAllFaults}
                className="btn btn-outline"
                style={{ width: '100%' }}
              >
                🗑️ Clear All
              </button>
            </div>
          )}

          {activeFaults.size === 0 && (
            <div
              style={{
                padding: 8,
                background: '#dcfce7',
                borderRadius: 4,
                fontSize: 11,
                color: '#166534',
                textAlign: 'center',
                fontWeight: 600,
              }}
            >
              ✅ System Healthy
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ECUSimulatorControls;
