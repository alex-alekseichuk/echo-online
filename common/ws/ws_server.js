/**
 * WebSocket server.
 * It depends on some httpServer.
 * It's ok to run several wsServer's distinguished by the name.
 * It needs to create it.
 * Then create its controller, and use wsServer as controller dependency.
 * In the controller constructor it needs to call setController, to configure it on wsServer side.
 */
const WebSocket = require('ws');

const READY_STATES = [
    'The connection is not yet open',
    'The connection is open and ready to communicate',
    'The connection is in the process of closing',
    'The connection is closed or couldn\'t be opened',
];

function wsServer(config, log, httpServer, ctrl, _authHttpReq, _name, _ping_period) {
    const name = _name ?? 'wsServer';
    let serverClosed = false;

    const url = config[name]?.path || null;

    function withUrl(message) {
        return `ws ${url} ${message}`;
    }

    function withWs(ws, message) {
        return withUrl(`${message}, state: ${READY_STATES[ws.readyState]}; open: ${ws.OPEN}`);
    }

    const wss = new WebSocket.Server({
        noServer: true,
    });

    function closeConn(conn) {
        conn.stream?.end();
        conn.ws.close(1000, 'On close');
        ctrl.onDisconnect?.(conn);
        setTimeout(() => {
            conn.ws.terminate();
        }, 4000);
    }

    httpServer.on('upgrade', async (req, socket, head) => {
        if (serverClosed) {
            this.log.debug(`ws server is closed: skips upgrading ws connection`);
            return;
        }

        if (url && url !== req.base_url) {
            this.log.debug(`skips upgrading ws connection for ${req.base_url}`);
            return;
        }

        const conn = {
            close() {
                closeConn(this);
            },
            send(chunk, cb) {
                if (this.ws.readyState !== WebSocket.OPEN) {
                    log.warn(withWs(this.ws, `Connection is not open`));
                    return false;
                }

                try {
                    // log.debug(withWs(this,ws, `sending: ${request}`));
                    this.ws.send(chunk, {binary: true}, cb);

                    return true;
                } catch (error) {
                    log.error(withWs(this.ws, 'Error on sending message'), error);

                    return false;
                }
            },
            isReady() {
                return this.ws.readyState === conn.ws.OPEN;
            },
        };

        if (_authHttpReq) {
            const auth = await _authHttpReq(req);
            conn.auth = auth;

            if (!auth?.userId || !auth?.name) {
                socket.destroy();
                log.debug(withUrl('unauthorized connection'));
                return;
            }
        }

        wss.handleUpgrade(req, socket, head, (ws) => {
            conn.ws = ws;
            conn.stream = WebSocket.createWebSocketStream(ws);

            ws.on('close', (code, reason) => {
                log.info(`close ws connection [${code}:${reason}] CLOSED`);
                closeConn(conn);
            });

            ws.on('error', (webSocketError = {}) => {
                log.error(`close ws connection ${webSocketError} CLOSE`);
                try {
                    closeConn(conn);
                } catch (error) {
                    log.error('Error on sending error', error);
                }
            });

            ws.isAlive = true;
            ws.on('pong', () => {
                ws.isAlive = true;
            });

            ctrl.onConnect?.(conn);
        });
    });

    wss.on('error', (error) => {
        log.error(error);
    });

    wss.on('close', () => {
        log.info('ws server closed');
        _onClose();
    });

    let pingInterval = null;

    pingInterval = setInterval(() => {
        for (const ws of wss.clients) {
            if (ws.isAlive === false) {
                ws.terminate();
                continue;
            }

            ws.isAlive = false;
            ws.ping();
        }
    }, _ping_period ?? 30_000);

    function _onClose() {
        serverClosed = true;
        if (pingInterval) {
            clearInterval(pingInterval);
            pingInterval = null;
        }
    }

    const server = {
        close() {
            _onClose();

            // Close all existing WebSocket connections.
            for (const ws of wss.clients) {
                ws.close(1001, 'Server shutting down');
            }

            const timeout = setTimeout(() => {
                for (const ws of wss.clients) {
                    ws.terminate();
                }
            }, 5000);

            wss.close(() => clearTimeout(timeout));
        },
    };

    return server;
}

wsServer.asUnit = function(config, log, httpServer, ctrl, _authHttpReq, _name, _ping_period) {
    const server = wsServer(config, log, httpServer, ctrl, _authHttpReq, _name, _ping_period);
    return Object.assign(server, {
        is_unit: true,
        unitDependencies: [httpServer],
        stop: () => {
            server.close();
            server._serviceCtrl.onStop(server._unitRecord);
        }
    });
}
wsServer.asUnit.__name = 'wsServer';

module.exports = wsServer;
