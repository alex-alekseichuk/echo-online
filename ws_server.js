const crypto = require('node:crypto');
const WebSocket = require('ws');

function Ws_server(config, log, options) {
    return {
        setController(ctrl) {this.ctrl = ctrl;},
        listen(_options) {
            const port = Number(_options?.port ?? options?.port ?? config?.WsServer?.port ?? 8080);
            this.server = new WebSocket.Server({host: '0.0.0.0', port});
            this.server.on('connection', (ws) => {
                const conn = ws;
                conn.id = crypto.randomUUID();
                this.ctrl.onConnect(conn);
                ws.on('message', (chunk) => {
                    this.ctrl.onChunk(conn, chunk);
                });
                ws.on('close', () => {
                    this.ctrl.onClose(conn);
                });
            });
            log.info(`WebSocket server running on ws://0.0.0.0:${port}`);
        },
        sendTo(conn, message, cb) {
            const ws = conn;
            ws.send(message, {binary: true}, cb);
        },
        closeConn(conn) {
            const ws = conn;
            ws.close();
        }
    };
}

module.exports = Ws_server;
