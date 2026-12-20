import React from 'react';
import { useDashboard } from '../hooks/useDashboardState';

const LogRecorder: React.FC = () => {
  const { state, dispatch } = useDashboard();
  const isRecording = state.recording?.active;
  const frames = state.recording?.frames ?? [...state.canFrames].reverse();
  const messages = state.recording?.messages ?? [...state.messages].reverse();
  const startRecording = () => dispatch({ type: 'START_CAPTURE' });
  const stopRecording = () => dispatch({ type: 'STOP_CAPTURE' });
  function download(data: string, type: string, extension: string) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dashboard-' + Date.now() + '.' + extension;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const downloadLog = () => {
    const rows = frames.map((f) => ({
      timestampMs: Math.max(0, Math.round(f.timestamp - frames[0].timestamp)),
      id: f.id.toString(16).toUpperCase().padStart(8, '0'),
      data: f.data,
      extended: true,
    }));
    download(
      JSON.stringify({
        format: 'embedded32-trace-v1',
        source: 'synthetic',
        scenario: 'dashboard',
        description: 'Embedded32 dashboard simulation',
        frames: rows,
      }),
      'application/json',
      'json'
    );
  };
  const exportCSV = () => {
    const quote = (v: unknown) => {
      const s = String(v ?? '');
      return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"';
    };
    const lines = messages.map((msg) =>
      [
        new Date(msg.timestamp).toISOString(),
        msg.pgn,
        msg.sa,
        msg.parameters.priority,
        msg.parameters.name,
        JSON.stringify(msg.parameters.spnValues),
      ]
        .map(quote)
        .join(',')
    );
    download('Timestamp,PGN,SA,Priority,Name,SPN Values\n' + lines.join('\n'), 'text/csv', 'csv');
  };
  return (
    <section className="row">
      <div className="recording-card card">
        <div className="card-header">
          <span>Recording Controls</span>
          {isRecording && <span className="status-pill warning">⏺ Recording</span>}
        </div>
        <div
          className="card-body"
          style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
        >
          {!isRecording ? (
            <button
              disabled={!state.connected}
              onClick={startRecording}
              className="btn btn-primary"
            >
              ⏺ Start
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="btn"
              style={{
                background: '#f97316',
                color: 'white',
                animation: 'pulse 2s infinite',
              }}
            >
              ⏹ Stop
            </button>
          )}

          <div style={{ borderLeft: '1px solid #e5e7eb', height: 20 }} />

          <button
            onClick={downloadLog}
            disabled={frames.length === 0}
            className="btn btn-outline"
            style={{ opacity: messages.length === 0 ? 0.5 : 1 }}
          >
            Trace JSON
          </button>

          <button
            onClick={exportCSV}
            disabled={messages.length === 0}
            className="btn btn-outline"
            style={{ opacity: messages.length === 0 ? 0.5 : 1 }}
          >
            📊 CSV
          </button>

          <div style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7280' }}>
            {messages.length} messages · latest 5,000 per recording
          </div>
        </div>
      </div>
    </section>
  );
};

export default LogRecorder;
