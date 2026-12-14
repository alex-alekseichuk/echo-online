/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */

const { parseArgs } = require('node:util');
const { values: args } = parseArgs({
    options: {
        port: { type: 'string' },
        'log-file': { type: 'string' },
    },
});
const config = {
    WsServer: {
        port: Number(args.port ?? process.env.port ?? 8080),
    },
    http_server: {
        port: Number(args.port ?? process.env.port ?? 8080),
    },
    'log-file': args['log-file'] ?? './channel.log',
};

const container = require("#core").createContainer();
const http = require("#http");
container
    .addDirectly('config', config)
    .registerAs(require('#logger').consoleLog, 'log')

    .register(http.httpServer, {
        http_app: (req, res) => {
            if (req.url.startsWith('/ping')) {
                http.pingHttpHandler(req, res);
            } else if (req.url.startsWith('/ready') /* && container.service_controller?.all_ready */) {
                http.pingHttpHandler(req, res);
            } else if (req.url.startsWith('/metrics') && container.prometheus_metrics_http_handler) {
                container.prometheus_metrics_http_handler(req, res);
            } else {
                http.notFoundHttpHandler(req, res);
            }
        },
    })
    // .registerAs(require('./ws_server'), 'server')

// .registerAs(require('./file_tread'), {filename: container.config['log-file']}, 'channel')
//     .registerAs(require('./controller'), 'ctrl')
//     .ctrl.listen();

    .httpServer.listen_p().catch(container.log.error);
