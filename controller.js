const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const utils = require('./common/core/utils');
const {createClient} = require("./client");
const {TextProtocol} = require("./text_protocol");

function Controller(container, config, log) {
    const channel = container.inject(require('./file_thread'), {filename: config['log-file']});

    const clients = new Map();
    const ctrl = {
        async onConnect(conn) {
            conn.id = crypto.randomUUID();
            const client = createClient(conn);
            clients.set(conn.id, client);
            log.info('Client connected');

            try {
                for await (const message of client.protocol) {
                    await this.onMessage(client, message);
                }
            } catch (err) {
                log.error(err);
            } finally {
                clients.delete(conn.id);
                client.protocol.end();
                conn.close();
            }
        },

        onDisconnect(conn) {
            if (!clients.has(conn.id)) return;
            clients.get(conn.id).protocol.end();
            clients.delete(conn.id);
            log.info('Client disconnected');
        },

        async onMessage(client, message) {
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
                log.info(`Client offset [${client.offset}]: ${message}`);
                await pipeline(
                    channel.streamFrom(client.offset),
                    client.protocol.outgoing,
                    { end: false },
                );
                return;
            }

            const line = `${utils.datetimeStr()} ${client.name}: ${message}\n`;

            channel.append(line);

            for (const _client of clients.values()) {
                await _client.protocol.send(line);
            }
        }
    };
    return ctrl;
}

module.exports = Controller;
