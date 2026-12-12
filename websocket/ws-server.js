const WebSocket = require('ws');

function WsServer(port) {
    return {
        listen(__port) {
            const _port = Number(__port ?? port ?? 8080);
            this.server = new WebSocket.Server({host: '0.0.0.0', port: _port});
            this.server.on('connection', (ws) => {
                this.ctrl.onConnect(ws);
                ws.on('message', (chunk) => {
                    this.ctrl.onChunk(ws, chunk);
                });
                ws.on('close', () => {
                    this.ctrl.onClose(ws);
                });
            });
            console.log(`WebSocket server running on ws://0.0.0.0:${_port}`);
        },
        sendTo(ws, message, cb) {
            ws.send(message, {binary: true}, cb);
        }
    };
}

module.exports = WsServer;
