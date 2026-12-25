import { useState, useEffect } from "react";
import DeviceList from "./Components/DeviceList";
import FileSender from "./Components/FileSender";
import WebRTCService from "./services/WebRTCService";

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)}\u00a0MB`;
}

export default function App() {
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [devices, setDevices] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  const [connectedPeers, setConnectedPeers] = useState(new Set());
  const [myDeviceName, setMyDeviceName] = useState(null);
  const [myId, setMyId] = useState(null);
  const [connectionRequest, setConnectionRequest] = useState(null);
  const [receivedFiles, setReceivedFiles] = useState([]);
  const [mode, setMode] = useState(() => document.documentElement.dataset.mode || 'dark');

useEffect(()=>{
  WebRTCService.connect()
  .then(id=>{
    setMyId(id);
    setMyDeviceName(`Device-${id}`);
    setConnectionStatus('Connected');
    console.log("Connected!!");
    console.log('App.jsx: Connected! My ID:', id);
  })
  .catch(error=>{
    setConnectionStatus("Connection Failed");
    console.log("Failed to connect", error);
  });

  WebRTCService.onDeviceListUpdate = (deviceList)=>{
    console.log("Device List updated", deviceList);
    setDevices(deviceList);
    setConnectionStatus(`Connected ${deviceList.length} Devices(s)`)
  };

  WebRTCService.onConnectionRequest = (peerId, peerName)=>{
        console.log('Connection request from:', peerName);
      setConnectionRequest({ peerId, peerName });
  };

  WebRTCService.onPeerConnected = (peerId)=>{
    console.log('Peer connected:', peerId);
      setConnectedPeers(prev => new Set([...prev, peerId]));
      setConnectionStatus('Peer Connected!');
  };

  WebRTCService.onPeerDisconnected = (peerId)=>{
    console.log("Peer disconnect", peerId);
    setConnectedPeers(prev => {
        const newSet = new Set(prev);
        newSet.delete(peerId);
        return newSet;
      });
  };

  WebRTCService.onError = (errorMsg) =>{
    console.error('Error:', errorMsg);
    setConnectionStatus(`Error: ${errorMsg}`);
  };

  WebRTCService.onFileReceived = (metadata, blob) => {
    setReceivedFiles(prev => [
      { id: `${Date.now()}-${metadata.name}`, name: metadata.name, size: metadata.size, url: URL.createObjectURL(blob) },
      ...prev,
    ]);
  };

  window.WebRTCService = WebRTCService;
  return ()=>{
    WebRTCService.disconnect();
  };
},[])


  const handleConnect = (device) => {
    console.log('Requesting connection with:', device.id);
    WebRTCService.requestConnection(device.id);
    setConnectionStatus('Connecting to peer...');
  };

  const handleAcceptConnection = () => {
    if (connectionRequest) {
      console.log('Accepting connection from:', connectionRequest.peerId);
      WebRTCService.acceptConnection(connectionRequest.peerId);
      setConnectionRequest(null);
    }
  };

  const handleRejectConnection = () => {
    console.log('Rejecting connection');
    setConnectionRequest(null);
  };

  const handleRemoveFile = (id) => {
    const file = receivedFiles.find(f => f.id === id);
    if (file) URL.revokeObjectURL(file.url); // free the file's memory
    setReceivedFiles(prev => prev.filter(f => f.id !== id));
  };

  const toggleMode = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.mode = next;
    try { localStorage.setItem('fshare-mode', next); } catch { /* storage blocked: the mode lasts this visit */ }
    setMode(next);
  };

  return (
    <>
      <header className="bar">
        <div className="container bar__inner">
          <h1 className="visually-hidden">FShare</h1>
          <p className="wordmark" aria-hidden="true"><span className="wordmark__f">F</span>Share</p>
          <p className="whoami">
            You are <code>{myDeviceName ?? 'N/A'}</code>
          </p>
          <button
            type="button"
            className="btn"
            onClick={toggleMode}
            aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {mode === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </header>

      <main className="container">
        {connectionRequest && (
          <div className="request" role="alert">
            <p>
              <strong>{connectionRequest.peerName}</strong> wants to connect and share files.
            </p>
            <div className="request__actions">
              <button type="button" className="btn btn--primary" onClick={handleAcceptConnection}>
                Accept
              </button>
              <button type="button" className="btn" onClick={handleRejectConnection}>
                Reject
              </button>
            </div>
          </div>
        )}

        <div className="workspace">
          <DeviceList
            devices={devices}
            connectedPeers={connectedPeers}
            connectionStatus={connectionStatus}
            myDeviceName={myDeviceName}
            selectedId={selectedDevice?.id}
            onSelect={setSelectedDevice}
            onConnect={handleConnect}
          />

          <aside className="workspace__send">
            {selectedDevice ? (
              <FileSender
                device={selectedDevice}
                myDeviceName={myDeviceName}
                onBack={() => setSelectedDevice(null)}
              />
            ) : (
              <section className="panel" aria-labelledby="send-head">
                <h2 id="send-head">Send a file</h2>
                <p className="panel__hint">
                  Pick a device from the list to send to.
                </p>
              </section>
            )}
          </aside>
          <section aria-labelledby="received-head">
            <div className="region__head">
              <h2 id="received-head">Received</h2>
              {receivedFiles.length > 0 && (
                <span className="region__meta">{receivedFiles.length} {receivedFiles.length === 1 ? 'file' : 'files'}</span>
              )}
            </div>
            {receivedFiles.length === 0 ? (
              <div className="empty">
                <p>Files sent to this device appear here.</p>
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">File</th>
                    <th scope="col">Size</th>
                    <th scope="col"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {receivedFiles.map((f) => (
                    <tr key={f.id}>
                      <td className="device__name">{f.name}</td>
                      <td className="device__addr mono">{formatSize(f.size)}</td>
                      <td>
                        <div className="row-actions">
                          <a className="btn" href={f.url} download={f.name}>Save</a>
                          <button
                            type="button"
                            className="btn btn--danger"
                            onClick={() => handleRemoveFile(f.id)}
                            aria-label={`Remove ${f.name}`}
                          >
                            <svg className="btn__icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                              <path d="M6 2h4M2.5 4h11M12 4l-.6 8.4a1.5 1.5 0 0 1-1.5 1.4H6.1a1.5 1.5 0 0 1-1.5-1.4L4 4M6.5 7v4M9.5 7v4" />
                            </svg>
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
