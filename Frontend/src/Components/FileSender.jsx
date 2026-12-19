import { useState } from "react";
import WebRTCService from '../services/WebRTCService';

export default function FileSender({ device, onBack }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [notice, setNotice] = useState(null);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setNotice(null);
      console.log('File selected:', file.name, `(${(file.size / 1024 / 1024).toFixed(2)} MB)`);
    }
  };

  const handleSendFile = async () => {
    if (!selectedFile) {
      setNotice({ tone: 'error', text: 'Choose a file first.' });
      return;
    }

    // Check if data channel is ready
    const dataChannel = WebRTCService.dataChannels.get(device.id);
    if (!dataChannel || dataChannel.readyState !== 'open') {
      setNotice({ tone: 'error', text: 'Connection not ready yet. Please wait a moment and try again.' });
      console.warn("Data channel not ready:", dataChannel?.readyState || "not found");
      return;
    }

    setIsSending(true);
    setProgress(0);
    setNotice(null);

    try {
      console.log(`📤 Starting file transfer to ${device.id}`);

      await WebRTCService.sendFile(
        device.id,
        selectedFile,
        (progressPercentage) => {
          setProgress(progressPercentage);
        }
      );

      setNotice({ tone: 'ok', text: `Sent ${selectedFile.name}.` });
      setSelectedFile(null);
      setProgress(0);
    } catch (error) {
      console.error("❌ Error sending file:", error);
      setNotice({ tone: 'error', text: `Failed to send file: ${error.message}` });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="send-head">
      <div className="panel__head">
        <h2 id="send-head">Sending file to</h2>
        <button type="button" className="link" onClick={onBack}>
          Change device
        </button>
      </div>
      <p className="panel__target">{device.name}</p>

      <div className="panel__body">
        <label className="picker">
          <input type="file" onChange={handleFileSelect} disabled={isSending} />
          <span className="btn">Choose file</span>
        </label>

        {selectedFile ? (
          <dl className="file">
            <dt>Selected</dt>
            <dd>{selectedFile.name}</dd>
            <dt>Size</dt>
            <dd className="mono">{(selectedFile.size / 1024 / 1024).toFixed(2)}&nbsp;MB</dd>
          </dl>
        ) : (
          <p className="panel__hint">Please select a file first</p>
        )}

        {selectedFile && (
          <button
            type="button"
            onClick={handleSendFile}
            disabled={isSending}
            aria-busy={isSending}
            className="btn btn--primary btn--wide"
          >
            {isSending ? 'Sending…' : 'Send file'}
          </button>
        )}

        {progress > 0 && (
          <div>
            <div className="meter__row">
              <span className="meter__label" id="progress-label">Transfer progress</span>
              <span className="meter__figure">{progress.toFixed(1)}%</span>
            </div>
            <div
              className="meter"
              role="progressbar"
              aria-labelledby="progress-label"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <div className="meter__fill" style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          </div>
        )}

        <p className="notice" role="status" data-tone={notice?.tone}>
          {notice?.text}
        </p>
      </div>
    </section>
  );
}
