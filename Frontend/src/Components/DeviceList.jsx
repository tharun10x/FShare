function normalizeIp(raw) {
  if (!raw) return '';
  const ip = String(raw);
  const ipv4Match = ip.match(/\d+\.\d+\.\d+\.\d+/);
  if (ipv4Match) return ipv4Match[0];
  const pct = ip.indexOf('%');
  if (pct !== -1) return ip.substring(0, pct);
  return ip;
}

export default function DeviceList({
  devices,
  connectedPeers,
  connectionStatus,
  selectedId,
  onSelect,
  onConnect
 })
{
  const failed = /fail|error/i.test(connectionStatus);

  return (
    <section aria-labelledby="devices-head">
      <div className="region__head">
        <h2 id="devices-head">Available devices</h2>
        <span className="region__meta" role="status" data-tone={failed ? 'error' : undefined}>
          {connectionStatus}
        </span>
      </div>

      {devices.length === 0 ? (
        <div className="empty">
          <p>No other devices connected.</p>
          <p>Open FShare on another device on the same network.</p>
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Device</th>
              {/* <th scope="col">Address</th> */}
              <th scope="col">State</th>
              <th scope="col"><span className="visually-hidden">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => {
              const connected = connectedPeers.has(d.id);
              const selected = d.id === selectedId;
              return (
                <tr key={d.id} aria-current={selected ? 'true' : undefined}>
                  <td className="device__name">{d.name}</td>
                  {/* <td className="device__addr mono">{normalizeIp(d.ip)}</td> */}
                  <td>
                    <span className="state" data-state={connected ? 'connected' : 'available'}>
                      {connected ? 'Connected' : 'Available'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        onSelect(d);
                        onConnect(d);
                      }}
                    >
                      {selected ? 'Ask again' : 'Send here'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
