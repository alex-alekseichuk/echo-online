const crypto = require('node:crypto');
const utils = require('./common/utils');

function Controller(wsServer, channel) {
    const clients = {};
    const ctrl = {
        listen: () => {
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

            const line = `${utils.datetimeStr()} ${client.name}: ${message}\n`;
            channel.append(line);
            for (const _client of Object.values(clients)) {
                wsServer.sendTo(_client.ws, line);
            }
        }
    };
    wsServer.ctrl = ctrl;
    return ctrl;
}

module.exports = Controller;
