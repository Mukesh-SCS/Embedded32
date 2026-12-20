let socket: WebSocket | undefined;
export function connectWS(
  url: string,
  onMessage: (msg: any) => void,
  status: (ready: boolean) => void
) {
  disconnectWS();
  try {
    const ws = new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      if (socket === ws) status(true);
    };
    ws.onclose = () => {
      if (socket === ws) {
        socket = undefined;
        status(false);
      }
    };
    ws.onerror = () => {
      if (socket === ws) status(false);
    };
    ws.onmessage = (event) => {
      if (socket !== ws) return;
      try {
        onMessage(JSON.parse(event.data));
      } catch {
        console.warn('Ignored malformed dashboard message');
      }
    };
  } catch {
    status(false);
  }
}
export function disconnectWS() {
  const previous = socket;
  socket = undefined;
  previous?.close();
}
export function sendCommand(cmd: unknown) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(cmd));
}
