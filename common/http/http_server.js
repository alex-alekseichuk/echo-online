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
    constructor(http_server) {
        super();
        this.http_server = http_server;
        this.unit_ready = false;
    }

    start_unit() {
        this.http_server.listen_p().then(() => {
            this.unit_ready = true;
            this.emit('ready');
        });
    }

    stop_unit() {
        this.http_server.close(() => {
            this.unit_ready = false;
            this.emit('not_ready');
        });
    }
}

function http_server(config, log, http_app, _name = 'http_server') {
    let server;

    const httpConfig = config[_name] ?? {
        host: 'localhost',
        port: 3000,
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

    server.listen_p = function(options) {
        if (server.listening) {
            return Promise.resolve();
        }

        const host = options?.host ?? httpConfig.host;
        const port = options?.port ?? httpConfig.port;

        return new Promise((resolve, reject) => {
            server.once('error', reject);

            server.listen(port, host, () => {
                server.removeListener('error', reject);

                log.info(`${_name} started on ${host}:${port}`);
                resolve();
            });
        });    };

    server._unit = () => new Unit(server);

    return server;
}

http_server.config = (env, options) => {
    const prefix = options?.name ? `${options.name.toUpperCase()}` : 'HTTP_SERVER';

    return {
        [options?.name ?? 'http_server']: {
            port: env.get(`${prefix}_PORT`).default('3000').asInt(),
        },
    };
};

http_server.config_schema = (options) => ({
    [options?.name ?? 'http_server']: (jst) => ({
        type: 'object',
        additionalProperties: false,
        required: [
            'port',
        ],
        properties: {
            port: jst.number().min(1).max(65535).done(),
        },
    }),
});

module.exports = http_server;
