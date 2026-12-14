const utils = require('./common/core/utils');
const {createClient} = require("./client");

function Controller(container, config, log, server) {
    const channel = container.inject(require('./file_tread'), {filename: config['log-file']});

    const clients = new Map();
    const ctrl = {
        listen: (options) => {
            server.listen(options);
        },
        onConnect: (conn) => {
            const client = createClient(conn);
            clients.set(conn.id, client);
            log.info('Client connected');
        },

        onClose: (conn) => {
            clients.delete(conn.id);
            log.info('Client disconnected');
        },

        onChunk: (conn, chunk) => {
            if (!conn.id) {
                log.warn('Chunk from unknown client.');
                return;
            }
            const client = clients.get(conn.id);
            if (!client) {
                log.warn('Chunk from unknown client.');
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
            log.info(`Received [${size}]: ${message}`);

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
                            server.sendTo(client.ws, chunk, err => {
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
                server.sendTo(_client.ws, line);
            }
        }
    };
    server.setController(ctrl);
    return ctrl;
}

module.exports = Controller;
