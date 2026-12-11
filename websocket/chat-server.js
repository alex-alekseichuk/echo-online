/**
 * WS -- Controller -- Channel -- Storage
 *          |
 *          |--* Clients
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const WebSocket = require('ws');

const { values } = parseArgs({
    options: {
        port: { type: 'string', default: '8080' },
        'log-file': { type: 'string', default: './channel.log' },
    },
});

const Controller = (wsServer, channel) => {
    const clients = {};
    const ctrl = {
        connect: () => {
            wsServer.listen();
        },
        onConnect: (ws) => {
            const client = {
                id: crypto.randomUUID(),
                ws,
            }
            ws.id = client.id;
            clients[client.id] = client;
            console.log('Client connected');
        },
        onClose: (ws) => {
            delete clients[ws.id];
            console.log('Client disconnected');
        },
        onChunk: (ws, chunk) => {
            if (!ws.id) {
                console.log('Chunk from unknown client.');
                return;
            }
            const client = clients[ws.id];
            if (!client) {
                console.log('Chunk from unknown client.');
                return;
            }

            const messages = chunk.toString().split('\n');
            const prefix = client.prefix;
            client.prefix = null;
            messages.forEach((message, i) => {
                if (i === 0 && prefix) message += prefix;
                if (message === '') return;
                if (i === messages.length - 1) {
                    client.prefix = message;
                    return;
                }
                ctrl.onMessage(client, message);
            });
        },
        onMessage: (client, message) => {
            const size = Buffer.byteLength(message);
            console.log(`Received [${size}]: ${message}`);

            if (client.version === undefined) {
                client.version = message;
                return;
            }
            if (client.name === undefined) {
                client.name = message;
                return;
            }
            if (client.offset === undefined) {
                client.offset = Number(message);
                channel.readFrom(
                    client.offset,
                    () => client.ws.readyState === client.ws.OPEN,
                    (chunk, err) => {
                        return new Promise((resolve) => {
                            if (err) {
                                return resolve();
                            }
                            if (!chunk) {
                                return resolve();
                            }
                            wsServer.sendTo(client.ws, chunk, err => {
                                if (err) {
                                    return resolve(false);
                                }

                                return resolve(true);
                            });
                    });
                });
                return;
            }

            const line = `${datetimeStr()} ${client.name}: ${message}\n`;
            channel.append(line);
            for (const _client of Object.values(clients)) {
                wsServer.sendTo(_client.ws, line);
            }
        }
    };
    wsServer.ctrl = ctrl;
    return ctrl;
};


const WsServer = ({port}) => ({
    listen() {
        this.server = new WebSocket.Server({ host: '0.0.0.0', port });
        this.server.on('connection', (ws) => {
            this.ctrl.onConnect(ws);
            ws.on('message', (chunk) => {
                ctrl.onChunk(ws, chunk);
            });
            ws.on('close', () => {
                this.ctrl.onClose(ws);
            });
        });
        console.log(`WebSocket server running on ws://0.0.0.0:${port}`);
    },
    sendTo(ws, message, cb) {
        ws.send(message, { binary: true }, cb);
    }
});

const FileChannel = (filename) => {
    const output = fs.createWriteStream(filename, {
        flags: 'a'
    });
    return {
        readFrom(offset, ready_cb, process_cb) {
            const input = fs.createReadStream(filename, {
                start: offset
            });

            input.on('data', chunk => {
                if (chunk.length <= 0) return;

                if (!ready_cb()) {
                    input.destroy();
                    return;
                }

                input.pause();

                process_cb(chunk).then(result => {
                    if (result) {
                        input.resume();
                    } else {
                        input.destroy();
                    }
                }).catch(err => input.destroy());
            });

            input.on('end', () => {
                process_cb(null).catch(err => console.error('Transfer complete error:', err));
            });

            input.on('error', err => {
                process_cb(null, err).catch(err => console.error('Read error:', err));
            });
        },
        append(message) {
            output.write(message);
        },
    };
};

const channel = FileChannel(values['log-file']);
const wsServer = WsServer({port: Number(values.port)});
const ctrl = Controller(wsServer, channel);
ctrl.connect();

function datetimeStr(d) {
    d = d ?? new Date();
    return `${d.getFullYear()}-${('00' + (d.getMonth() + 1)).slice(-2)}-${('00' + d.getDate()).slice(-2)} ${('00' + d.getHours()).slice(-2)}:${('00' + d.getMinutes()).slice(-2)}:${('00' + d.getSeconds()).slice(-2)}`;
}
