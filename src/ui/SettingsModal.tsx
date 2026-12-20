import { useState } from 'react';
import { CAPS, quota, type GoogleApi } from '../google/quota';
import { getApiKey, setApiKey } from '../google/streetview';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const fromEnv = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const [key, setKey] = useState(fromEnv ? '' : getApiKey());

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <h3>Google Maps API key</h3>
        {fromEnv ? (
          <p>Using the key from <code>.env.local</code>.</p>
        ) : (
          <>
            <p>
              Paste a key with the <b>Street View Static API</b> enabled. It is stored only in this browser, never in the code. Restrict it to <code>http://localhost:5173/*</code>.
            </p>
            <input className="key-input" type="password" value={key} placeholder="AIza…" onChange={(e) => setKey(e.target.value)} />
          </>
        )}
        <h3>Free tier guard</h3>
        <p>The game stops calling Google before these limits, so you stay on the free tier.</p>
        <table className="usage">
          <thead>
            <tr>
              <th>API</th>
              <th>Today</th>
              <th>This month</th>
              <th>Google free / month</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(CAPS) as GoogleApi[]).map((api) => {
              const u = quota.usage(api);
              const c = CAPS[api];
              return (
                <tr key={api}>
                  <td>{c.label}</td>
                  <td>
                    {u.day} / {c.perDay}
                  </td>
                  <td>
                    {u.month} / {c.perMonth}
                  </td>
                  <td>{c.freePerMonth === 'unlimited' ? 'unlimited' : c.freePerMonth.toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="modal-actions">
          {!fromEnv && (
            <button
              className="primary"
              onClick={() => {
                setApiKey(key);
                onClose();
              }}
            >
              Save
            </button>
          )}
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
