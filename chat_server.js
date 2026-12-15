/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */

const { parseArgs } = require('node:util');
const {
    createContainer,
    withBeforeAfter,
    serviceCtrl,
} = require('#core');

const { values: args } = parseArgs({
    options: {
        port: { type: 'string' },
        'log-file': { type: 'string' },
    },
});
const config = {
    httpServer: {
        port: Number(args.port ?? process.env.PORT ?? 8080),
    },
    'log-file': args['log-file'] ?? './channel.log',
};

const container = withBeforeAfter(createContainer());
const http = require("#http");
container
    .addDirectly('config', config)
    .registerAs(require('#logger').consoleLog, 'log')
    .register(serviceCtrl)
    .afterRegister(container.serviceCtrl.checkUnit)
    .register(http.httpServer.asUnit, {
        httpApp: (req, res) => {
            if (req.url.startsWith('/ping')) {
                http.pingHttpHandler(req, res);
            } else if (req.url.startsWith('/ready') && container.serviceCtrl?.isReady() ) {
                http.pingHttpHandler(req, res);
            } else if (req.url.startsWith('/metrics') && container.prometheusMetricsHttpHandler) {
                container.prometheusMetricsHttpHandler(req, res);
            } else {
                http.notFoundHttpHandler(req, res);
            }
        },
    })

    // .registerAs(require('./ws_server'), 'server')

    // .registerAs(require('./file_tread'), {filename: container.config['log-file']}, 'channel')
    //     .registerAs(require('./controller'), 'ctrl')
    //     .ctrl.listen();

    .serviceCtrl.start();

