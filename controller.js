const crypto = require('node:crypto');
const utils = require('./common/core/utils');
const {createClient} = require("./client");

function Controller(container, config, log) {
    const thread = container.inject(require('./file_thread'), {filename: config['log-file']});

    const clients = new Map();

    const ctrl = {
        async onConnect(conn) {
            conn.id = crypto.randomUUID();
            const client = createClient(conn);
            if (!client) {
                log.info('Unsupported client');
                conn.close();
                return;
            }

            clients.set(conn.id, client);
            log.info('Client connected');

            try {
                for await (const message of client) {
                    await this.onMessage(client, message);
                }
            } catch (err) {
                log.error(err.toString());
            } finally {
                clients.delete(conn.id);
                client.end();
                conn.close();
            }
        },

        onDisconnect(conn) {
            if (!clients.has(conn.id)) return;
            clients.get(conn.id).end();
            clients.delete(conn.id);
            log.info('Client disconnected');
        },

        async onMessage(client, message) {
            const size = Buffer.byteLength(message);
            log.info(`Received [${size}]: ${message}`);

            // if (client.name === undefined) {
            //     client.name = message;
            //     return;
            // }
            if (client.offset === undefined) {
                client.offset = Number(message);
                log.info(`Client offset [${client.offset}]: ${message}`);
                await client.pipeFrom(thread.streamFrom(client.offset));
                return;
            }

            await this.cmdPostMessage(client, message);
        },
        async cmdPostMessage(client, message) {
            const line = `${utils.datetimeStr()} ${client.name}: ${message}\n`;
            thread.append(line);
            await this.sendAll(line);
        },
        async sendAll(line) {
            for (const _client of clients.values()) {
                await _client.send(line);
            }
        }
    };
    return ctrl;
}

module.exports = Controller;
