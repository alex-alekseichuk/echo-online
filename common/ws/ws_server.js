/**
 * WebSocket server.
 * It depends on some http_server.
 * It's ok to run several ws_server's distinguished by the name.
 * It needs to create it.
 * Then create its controller, and use ws_server as controller dependency.
 * In the controller constructor it needs to call setController, to configure it on ws_server side.
 */
const WebSocket = require('ws');

const READY_STATES = [
    'The connection is not yet open',
    'The connection is open and ready to communicate',
    'The connection is in the process of closing',
    'The connection is closed or couldn\'t be opened',
];

class WsServer {
    constructor(config, log, http_server, _name, _ping_period) {
        this.log = log;
        this.http_server = http_server;
        this.name = _name ?? 'ws_server';
        this.ping_period = _ping_period;

        this.url = config[this.name]?.path || null;

        // id -> ws
        this.connections = new Map();

        this.init();
    }

    setController(ctrl) {
        this.ctrl = ctrl;
    }

    init() {
        this.ws_server = new WebSocket.Server({
            noServer: true,
        });

        this.http_server.on('upgrade', async (req, socket, head) => {
            if (this.url && this.url !== req.base_url) {
                this.log.debug(this.withUrl(`skips upgrading for ${req.base_url}`));

                return;
            }

            let ctx;

            if (this.ctrl.auth) {
                ctx = await this.ctrl.auth(req);

                if (!ctx) {
                    socket.destroy();
                    this.log.debug(this.withUrl('unauthorized connection'));

                    return;
                }
            } else {
                ctx = {};
            }

            if (!ctx.id) {
                ctx.id = crypto.randomUUID();
            }

            this.ws_server.handleUpgrade(req, socket, head, (ws) => {
                this.connections.set(ctx.id, ws);

                ws.on('message', async (message) => {
                    this.log.debug(this.withWs(ws, `received: ${message.toString()}`));
                    await this.ctrl.onMessage?.(ctx, message);
                });

                ws.on('open', () => {
                    this.log.info(this.withWs(ws, 'open'));
                });

                ws.on('close', (code, reason) => {
                    this.closeConnection(ctx, ws, 'On close');
                    this.log.info(this.withWs(ws, `close with code [${code}:${reason}] CLOSED`));
                });

                ws.on('unexpected-response', (data) => {
                    this.closeConnection(ctx, ws, 'On unexpected-response');
                    this.log.info(this.withWs(ws, `unexpected-response data: ${data.toString()} CLOSE`));
                });

                ws.on('error', (webSocketError = {}) => {
                    try {
                        this.closeConnection(ctx, ws, 'On error');
                    } catch (error) {
                        // Sentry.captureException(error);
                        this.log.error(this.withWs(ws, 'Error on sending error'), error);
                    }

                    this.log.info(this.withWs(ws, 'error'), webSocketError, 'CLOSE');
                });

                this.ctrl.onConnect?.(ctx);
            });
        });

        this.ws_server.on('error', (error) => {
            this.log.error(this.withUrl('error:'), error);
        });

        this.ws_server.on('close', () => {
            this.log.info(this.withUrl('closed'));

            if (this.pingInterval) {
                clearInterval(this.pingInterval);
                this.pingInterval = null;
            }

            this.connections.clear();
            this.ctrl.onClose?.();
        });

        if (this.ping_period) {
            this.pingInterval = setInterval(() => {
                for (const ws of this.connections.values()) {
                    ws.ping();
                }
            }, this.ping_period);
        }
    }

    sendTo(id, message) {
        const ws = this.connections.get(id);

        if (!ws) {
            this.log.warn(this.withUrl(`No connection found for id ${id}`));

            return Promise.resolve(false);
        }

        return this.sendToWs(ws, message);
    }

    async sendAll(message) {
        for (const ws of this.connections.values()) {
            await this.sendToWs(ws, message);
        }
    }

    sendToWs(ws, message) {
        if (ws.readyState !== WebSocket.OPEN) {
            this.log.warn(this.withWs(ws, `Connection is not open, state: ${READY_STATES[ws.readyState]}`));

            return Promise.resolve(false);
        }

        try {
            const request = JSON.stringify(message);

            this.log.debug(this.withWs(ws, `sending: ${request}`));
            ws.send(request);

            return Promise.resolve(true);
        } catch (error) {
            this.log.error(this.withWs(ws, 'Error on sending message'), error);

            return Promise.resolve(false);
        }
    }

    closeConnection(ctx, ws, message) {
        this.connections.delete(ctx.id);
        ws.close(1000, message);
        this.ctrl.onDisconnect?.(ctx);
    }

    withUrl(message) {
        return `ws ${this.url} ${message}`;
    }

    withWs(ws, message) {
        return this.withUrl(`${message}, state: ${READY_STATES[ws.readyState]}; open: ${ws.OPEN}`);
    }

    toJson(message) {
        try {
            return JSON.parse(message?.toString());
        } catch (err) {
            this.log.error(err);
        }

        return {};
    }
}

function ws_server(config, log, http_server, name, _ping_period) {
    return new WsServer(config, log, http_server, name, _ping_period);
}

module.exports = ws_server;
