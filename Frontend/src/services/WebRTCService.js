class WebRTCService {
  constructor() {
    this.serverUrl = import.meta.env.VITE_SIGNALING_URL || `ws://${location.hostname}:8081`;
    this.ws = null;
    this.myId = null;
    this.devices = [];
    this.peerConnections = new Map();
    this.dataChannels = new Map();
    
    this.onConnected = null;
    this.onDeviceListUpdate = null;
    this.onConnectionRequest = null;
    this.onPeerConnected = null;
    this.onPeerDisconnected = null;
    this.onError = null;
    this.onFileReceived = null;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.serverUrl);

      this.ws.onopen = () => {
        console.log('Connected to server');
      };

      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        this.handleServerMessage(msg);
        
        if (msg.type === 'connected') {
          resolve(msg.payload.yourId);
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        if (this.onError) this.onError('Connection failed');
        reject(error);
      };

      this.ws.onclose = () => {
        console.log('Disconnected from server');
      };
    });
  }

  sendToServer(type, payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const message = { type, payload };
      console.log(`Sending: ${type}`);
      this.ws.send(JSON.stringify(message));
    } else {
      console.error('WebSocket not connected');
    }
  }

  handleServerMessage(msg) {
    console.log(`Received: ${msg.type}`);
    
    const { type, payload } = msg;
    
    switch(type) {
      case 'connected':
        this.myId = payload.yourId;
        if (this.onConnected) this.onConnected(this.myId);
        break;
        
      case 'device-list':
        this.devices = payload.devices.filter(d => d.id !== this.myId);
        if (this.onDeviceListUpdate) {
          this.onDeviceListUpdate(this.devices);
        }
        break;
        
      case 'connection-request':
        if (this.onConnectionRequest) {
          this.onConnectionRequest(payload.senderId, payload.senderName);
        }
        break;
        
      case 'offer':
        this.handleOffer(payload.senderId, payload.offer);
        break;
        
      case 'answer':
        this.handleAnswer(payload.senderId, payload.answer);
        break;
        
      case 'ice-candidate':
        this.handleIceCandidate(payload.senderId, payload.candidate);
        break;
        
      case 'error':
        console.error(`Server error: ${payload.message}`);
        if (this.onError) this.onError(payload.message);
        break;
    }
  }

  createPeerConnection(peerId) {
    console.log(`Creating peer connection with ${peerId}`);
    
    const config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const pc = new RTCPeerConnection(config);
    this.peerConnections.set(peerId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log(`   Sending ICE candidate to ${peerId}`);
        this.sendToServer('ice-candidate', {
          targetId: peerId,
          candidate: event.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`   Connection state: ${pc.connectionState}`);
      
      if (pc.connectionState === 'connected') {
        console.log(`   Connected to ${peerId}!`);
        if (this.onPeerConnected) this.onPeerConnected(peerId);
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        console.log(`   Connection failed/disconnected`);
        if (this.onPeerDisconnected) this.onPeerDisconnected(peerId);
      }
    };

    pc.ondatachannel = (event) => {
      console.log(`   Received data channel from ${peerId}`);
      this.setupDataChannel(peerId, event.channel);
    };

    return pc;
  }

  async createOffer(peerId) {
    console.log(`Creating offer for ${peerId}`);
    
    try {
      const pc = this.createPeerConnection(peerId);
      const channel = pc.createDataChannel('fileTransfer', {
        ordered: true
      });
      this.setupDataChannel(peerId, channel);
      
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      
      console.log('Offer created');
      
      this.sendToServer('offer', {
        targetId: peerId,
        offer: pc.localDescription
      });
      
    } catch (error) {
      console.error('Error creating offer:', error);
      if (this.onError) this.onError('Failed to create offer');
    }
  }

  async handleOffer(peerId, offer) {
    console.log(`Handling offer from ${peerId}`);
    
    try {
      const pc = this.createPeerConnection(peerId);
      await pc.setRemoteDescription(offer);
      
      console.log('Remote description set');
      
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      
      console.log('Answer created');
      
      this.sendToServer('answer', {
        targetId: peerId,
        answer: pc.localDescription
      });
      
    } catch (error) {
      console.error('Error handling offer:', error);
      if (this.onError) this.onError('Failed to handle offer');
    }
  }

  async handleAnswer(peerId, answer) {
    console.log(`Handling answer from ${peerId}`);
    
    try {
      const pc = this.peerConnections.get(peerId);
      
      if (!pc) {
        console.error(`No peer connection found for ${peerId}`);
        return;
      }
      
      await pc.setRemoteDescription(answer);
      console.log('Answer processed - connection should establish soon');
      
    } catch (error) {
      console.error('Error handling answer:', error);
      if (this.onError) this.onError('Failed to handle answer');
    }
  }

  async handleIceCandidate(peerId, candidate) {
    console.log(`Handling ICE candidate from ${peerId}`);
    
    try {
      const pc = this.peerConnections.get(peerId);
      
      if (!pc) {
        console.error(`No peer connection found for ${peerId}`);
        return;
      }
      
      await pc.addIceCandidate(candidate);
      console.log('ICE candidate added');
      
    } catch (error) {
      console.error('Error handling ICE candidate:', error);
    }
  }

  setupDataChannel(peerId, channel) {
    console.log(`Setting up data channel with ${peerId}`);
    
    channel.binaryType = 'arraybuffer';
    this.dataChannels.set(peerId, channel);
    let receivedBuffers = [];  // Array to store chunks
    let receivedSize = 0;      
    let fileMetadata = null; 

    channel.onopen = () => {
      console.log(`   Data channel opened with ${peerId}`);
      if (this.onPeerConnected) this.onPeerConnected(peerId);
    };

    channel.onclose = () => {
      console.log(`   Data channel closed with ${peerId}`);
      this.dataChannels.delete(peerId);
    };

    channel.onerror = (error) => {
      console.error(`   Data channel error:`, error);
    };

    const finishFile = () => {
      const blob = new Blob(receivedBuffers, { type: fileMetadata.mimeType });
      console.log(`File received completely: ${fileMetadata.name}`);
      if (this.onFileReceived) {
        this.onFileReceived(fileMetadata, blob);
      }
      receivedBuffers = [];
      receivedSize = 0;
      fileMetadata = null;
    };

    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        console.log(`   File metadata from ${peerId}:`, event.data);
        fileMetadata = JSON.parse(event.data);
        receivedBuffers = [];
        receivedSize = 0;
        // A 0-byte file sends no chunks, so finish it now
        if (fileMetadata.size === 0) finishFile();
      } else {
        if (!fileMetadata) {
          console.error(`   Chunk from ${peerId} arrived without file metadata; dropped`);
          return;
        }
        // Binary data - file chunk (no per-chunk log: it slows large transfers)
        receivedBuffers.push(event.data);
        receivedSize += event.data.byteLength;

        if (receivedSize >= fileMetadata.size) finishFile();
      }
    };
  }

  requestConnection(targetId) {
    console.log(`Requesting connection with ${targetId}`);
    this.sendToServer('connection-request', {
      targetId: targetId,
      senderName: `Device-${this.myId}`
    });
  }

  acceptConnection(peerId) {
    console.log(`Accepting connection from ${peerId}`);
    this.createOffer(peerId);
  }

  sendMessage(peerId, message) {
    const channel = this.dataChannels.get(peerId);
    if (channel && channel.readyState === 'open') {
      channel.send(message);
      console.log(`Sent message to ${peerId}`);
      return true;
    } else {
      console.error(`Data channel not ready for ${peerId}`);
      return false;
    }
  }

  disconnect() {
    this.peerConnections.forEach(pc => pc.close());
    this.peerConnections.clear();
    this.dataChannels.clear();
    if (this.ws) this.ws.close();
  }

  // Resolves when the channel's send queue drops to bufferedAmountLowThreshold.
  // Rejects if the channel closes first, so a paused transfer can't hang forever.
  waitForDrain(channel) {
    return new Promise((resolve, reject) => {
      const onLow = () => { cleanup(); resolve(); };
      const onClose = () => { cleanup(); reject(new Error('Connection closed during transfer')); };
      const cleanup = () => {
        channel.removeEventListener('bufferedamountlow', onLow);
        channel.removeEventListener('close', onClose);
      };
      // addEventListener, not onclose=, so setupDataChannel's handler is kept
      channel.addEventListener('bufferedamountlow', onLow);
      channel.addEventListener('close', onClose);
    });
  }

  async sendFile(peerId, file, onProgress) {
    const channel = this.dataChannels.get(peerId);
    if (!channel) {
      throw new Error('No data channel found. Connection may not be established yet.');
    }
    if (channel.readyState !== 'open') {
      throw new Error(`Data channel is ${channel.readyState}. Connection not ready.`);
    }

    const CHUNK_SIZE = 16 * 1024;     // safe in every browser
    const HIGH_WATER = 1024 * 1024;   // pause when more than 1 MB is queued
    const LOW_WATER = 256 * 1024;     // resume when the queue drops to 256 KB
    channel.bufferedAmountLowThreshold = LOW_WATER;

    console.log(`Sending file: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`);
    channel.send(JSON.stringify({
      type: 'file-start',
      name: file.name,
      size: file.size,
      mimeType: file.type
    }));

    let offset = 0;
    let lastPct = -1;
    while (offset < file.size) {
      if (channel.readyState !== 'open') throw new Error('Connection closed during transfer');

      // Pacing: let the queue drain before adding more
      if (channel.bufferedAmount > HIGH_WATER) {
        await this.waitForDrain(channel);
      }

      const chunk = await file.slice(offset, offset + CHUNK_SIZE).arrayBuffer();
      channel.send(chunk);
      offset += chunk.byteLength;

      // Report only when the whole-number percentage changes
      const pct = Math.floor((offset / file.size) * 100);
      if (onProgress && pct !== lastPct) {
        lastPct = pct;
        onProgress(pct);
      }
    }

    // Wait until the last queued bytes have actually left before reporting success
    while (channel.bufferedAmount > 0) {
      if (channel.readyState !== 'open') throw new Error('Connection closed during transfer');
      await new Promise(r => setTimeout(r, 50));
    }
    if (onProgress) onProgress(100);
    console.log('File sent successfully');
  }
}

export default new WebRTCService();