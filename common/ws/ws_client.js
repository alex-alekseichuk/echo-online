/**
 * WebSocket client.
 * It may be used as a unit.
 * It needs to create it.
 * Then create its controller, and use ws_client as controller dependency.
 * In the controller constructor it needs to call setController, to configure it on ws_client side.
 */
const EventEmitter = require('events');
const WebSocket = require('ws');

async function delay(timeout_ms) {
    await new Promise((resolve) => setTimeout(resolve, timeout_ms));
}

class WsClient {
    constructor(log, url) {
        this.log = log;
        this.url = url;
        this.disconecting = false;
        this.ws = null;
    }

    init(controller, url) {
        this.controller = controller;
        if (url) {
            this.url = url;
        }
    }

    connect() {
        if (this.ws || !this.url) {
            return Promise.resolve();
        }

        this.ws = new WebSocket(this.url);

        return new Promise((resolve, reject) => {
            this.bindEvents();
            this.ws.once('open', () => resolve(this.ws));
        });
    }

    close() {
        if (this.ws) {
            this.disconecting = true;
            this.ws.close();
            this.ws = null;
        }
    }

    send(message) {
        if (!this.ws) {
            this.log.warn(`ws ${this.url} client is not connected.`);

            return Promise.resolve(false);
        }

        const request = JSON.stringify(message);

        this.log.debug(`ws ${this.url}:`, 'request=', request);
        try {
            this.ws.send(request);
        } catch (e) {
            this.log.error(e);
        }

        return Promise.resolve(true);
    }

    bindEvents() {
        this.ws.on('open', () => {
            this.log.info(`ws ${this.url} client connected`);
            this.controller.onConnect?.();
        });

        this.ws.on('close', async (event) => {
            this.ws = null;
            this.log.info(`ws ${this.url} client closed`, event);
            this.controller.onDisconnect?.();

            if (this.disconecting) {
                return;
            }

            await delay(3000);

            this.connect();
        });

        this.ws.on('error', (err) => {
            this.log.info(`${this.url} ws client has error`, err);
        });

        this.ws.on('unexpected-response', (data) => {
            this.close();
            this.log.warn(`${this.url} ws client has unexpected-response data: ${data.toString()} CLOSE`);
        });

        this.ws.on('message', (message) => {
            this.log.debug(`ws ${this.url}:`, 'response=', message.toString());
            this.controller.onMessage?.(message);
        });
    }
}

class Unit extends EventEmitter {
    constructor(ws_client) {
        super();
        this.ws_client = ws_client;
        this.unit_ready = false;
    }

    start_unit() {
        this.ws_client.connect().then((ws) => {
            if (!ws) {
                return;
            }

            this.unit_ready = true;
            this.emit('ready');
            ws.once('close', () => {
                this.unit_ready = false;
                this.emit('not_ready');
            });
        });
    }

    stop_unit() {
        this.ws_client.close();
    }
}

function ws_client(log, _url) {
    const instance = new WsClient(log, _url);

    instance._unit = () => new Unit(instance);

    return instance;
}

module.exports = ws_client;
