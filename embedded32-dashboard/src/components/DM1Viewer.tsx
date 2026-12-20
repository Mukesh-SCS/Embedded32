import React from 'react';
import { useDashboard } from '../hooks/useDashboardState';

const DM1Viewer: React.FC = () => {
  const { state } = useDashboard();
  const faults = state.dm1Faults || [];

  return (
    <div className="card">
      <div className="card-header">
        <span>DM1 Fault Codes</span>
        {faults.length > 0 && <span className="status-pill danger">{faults.length} Active</span>}
      </div>
      <div className="card-body">
        {faults.length === 0 ? (
          <div className="empty-state">No active faults – system healthy</div>
        ) : (
          <div className="pgn-table-wrapper">
            <table className="pgn-table">
              <thead>
                <tr>
                  <th>SPN</th>
                  <th>FMI</th>
                  <th>Occurrences</th>
                  <th>Fault description</th>
                </tr>
              </thead>
              <tbody>
                {faults.map((fault, idx) => (
                  <tr key={idx}>
                    <td>
                      <strong>{fault.spn}</strong>
                    </td>
                    <td>{fault.fmi}</td>
                    <td>{fault.occurrence ?? fault.count}</td>
                    <td style={{ fontSize: 12 }}>{fault.description || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DM1Viewer;
