/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */

const { parseArgs } = require('node:util');
const { values: args } = parseArgs({
    options: {
        port: { type: 'string', default: '8080' },
        'log-file': { type: 'string', default: './channel.log' },
    },
});
const config = {
    WsServer: {
        port: Number(args.port ?? process.environment),
    },
    'log-file': args['log-file'],
};

const container = require("#core").createContainer();
const http = require("#http");
container
    .addDirectly('config', config)
    .registerAs(require('#logger').console_logger, 'log')

    .register(http.http_server, {
        http_app: (req, res) => {
            if (req.url.startsWith('/ping')) {
                http.ping_http_handler(res);
            } else if (req.url.startsWith('/ready') /* && container.service_controller?.all_ready */) {
                http.ping_http_handler(res);
            } else if (req.url.startsWith('/metrics') && container.prometheus_metrics_http_handler) {
                container.prometheus_metrics_http_handler(req, res);
            } else {
                http.not_found_http_handler(res);
            }
        },
    })
    .registerAs(require('./ws_server'), 'server')

// .registerAs(require('./file_tread'), {filename: container.config['log-file']}, 'channel')
    .registerAs(require('./controller'), 'ctrl')
    .ctrl.listen();
