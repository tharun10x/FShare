# FShare

Peer-to-peer file sharing between devices on the same network, in the browser. File data goes directly between devices over a WebRTC data channel. The server only helps devices find each other and set up the connection.

## What works today

- **Device discovery:** each browser that opens the app connects to the signaling server, gets a random ID (`Device-XXXXXXX`), and sees a live list of the other connected devices with their IPs.
- **Connection request / accept:** clicking a device sends it a connection request. The other device sees an Accept / Reject prompt.
- **WebRTC setup:** on accept, the devices exchange the offer, answer and ICE candidates through the server, then open a data channel (STUN: Google public servers).
- **Sending a file:** pick one file and send it. It's sent in 16 KB chunks, after a metadata message (name, size, MIME type), with a progress bar on the sender's side.

## Not done yet

- **Receiving side UI:** the receiver puts the chunks back together into a `Blob`, but `onFileReceived` isn't hooked up in the UI. Nothing shows the received file and there's no download or save button yet.
- **Reject:** only closes the prompt locally. The requesting device isn't told.
- **Large files:** there's no flow control (`bufferedAmount`) on the data channel, so very large files may stall or fail.
- **Single file only:** no drag-and-drop, even though `react-dropzone` is installed.
- **Server:** keeps everything in memory and has no authentication. `express` is installed but not used.

## Tech stack

| Part | Technologies |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 3, Framer Motion, browser WebRTC API (`RTCPeerConnection`, `RTCDataChannel`) |
| Backend | Node.js, `ws` (WebSocket signaling server), nodemon (dev) |

## Project layout

```
Backend/
  Server.js               WebSocket server, assigns IDs, keepalive pings
  signaling.js            relays connection-request / offer / answer / ice-candidate
  broadcastDeviceList.js  pushes the device list to every client
  client.js               in-memory map of connected clients
Frontend/src/
  services/WebRTCService.js  signaling client, peer connections, file chunking
  App.jsx                    app state, connection request prompt
  Components/DeviceList.jsx  device list screen
  Components/FileSender.jsx  file picker, send button, progress bar
```

## Running it

```bash
# Backend: WebSocket server on port 8081 (or $PORT)
cd Backend
npm install
npm run dev      # with auto-reload; or: npm start

# Frontend: Vite dev server, available on the LAN
cd Frontend
npm install
npm run dev
```

Open the frontend URL that Vite prints (the network address) on two devices on the same network. By default the frontend connects to `ws://<page host>:8081`. To use a different signaling server, set `VITE_SIGNALING_URL` in `Frontend/.env` (see `.env.example`).
