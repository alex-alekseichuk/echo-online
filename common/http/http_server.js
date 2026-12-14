/**
 * HTTP/HTTPS сервер.
 * It uses (depends on) express-like http application or pure handler function.
 * It may be used for WebSocket server, as well.
 * It possible to have several HTTP servers with their own configurations.
 * Those are distinguished by the name.
 *
 * container
 *   .register(http_server, {http_app: (req, res) => {
 *       console.log(`Запрос: ${req.method} ${req.base_url}`);
 *       res.writeHead(200, { 'Content-Type': 'text/plain' });
 *       res.end('Привет, мир!\n');
 *   }})
 * ...
 * await container.http_server.listen_p();
 */
const https = require('node:https');
const http = require('node:http');
const EventEmitter = require('node:events');

class Unit extends EventEmitter {
    constructor(http_server, log) {
        super();
        this.httpServer = http_server;
        this.log = log;
        this.unit_ready = false;
    }

    start_unit() {
        this.http_server.listen_p().then(() => {
            this.unit_ready = true;
            this.emit('ready');
        }).catch((error) => {
            this.log.error(`unit start failed: ${error.message}`);
            this.emit('error', error);
        });
    }

    stop_unit() {
        this.http_server.close(() => {
            this.unit_ready = false;
            this.emit('not_ready');
        });
    }
}

function httpServer(config, log, http_app, _name = 'http_server') {
    let server;

    const httpConfig = {
        host: 'localhost',
        port: 3000,
        ...config?.[_name],
    };

    if (httpConfig.secure) {
        server = https.createServer({
            cert: httpConfig.cert,
            key: httpConfig.key,
        }, http_app);
    } else {
        server = http.createServer(http_app);
    }

    server.setTimeout(httpConfig.timeout ?? 10000); // 10s
    server.headersTimeout = httpConfig.headersTimeout ?? 20000;// 20s
    server.keepAliveTimeout = httpConfig.keepAliveTimeout ?? 3000; // 3s
    server.maxHeadersCount = httpConfig.maxHeadersCount ?? 100;
    server.requestTimeout = httpConfig.requestTimeout ?? 30000;

    // server.on('connection', (socket) => {
    //     socket.setTimeout(15000); // Absolute socket timeout
    //     socket.on('timeout', () => {
    //         log.warn(`${_name} socket timed out`);
    //         socket.destroy();
    //     });
    // });

    // Without this, an unhandled 'error' event after startup
    // crashes the process.
    server.on('error', (error) => {
        log.error(`${_name} error: ${error.message}`);
    });

    server.listen_p = function(options) {
        if (server.listening) {
            return Promise.resolve();
        }

        // A listen already in flight: reuse the pending promise
        // instead of calling server.listen twice.
        if (server._listen_p) {
            return server._listen_p;
        }

        const host = options?.host ?? httpConfig.host;
        const port = options?.port ?? httpConfig.port;

        server._listen_p = new Promise((resolve, reject) => {
            const onError = (error) => {
                // Allow a retry after a failed start.
                server._listen_p = null;
                reject(error);
            };

            server.once('error', onError);

            server.listen(port, host, () => {
                server.removeListener('error', onError);
                server._listen_p = null;

                log.info(`${_name} started on ${host}:${port}`);
                resolve();
            });
        });

        return server._listen_p;
    };

    server._unit = () => new Unit(server, log);

    return server;
}

// [httpServer]: {
//     port: jst.number().min(1).max(65535).done(),
//     host: jst.string().done(),
//     secure: jst.boolean().done(),
//     cert: jst.string().done(),
//     key: jst.string().done(),
//     timeout: jst.number().min(0).done(),
//     headersTimeout: jst.number().min(0).done(),
//     keepAliveTimeout: jst.number().min(0).done(),
//     maxHeadersCount: jst.number().min(1).done(),
//     requestTimeout: jst.number().min(0).done(),
// },

module.exports = httpServer;
