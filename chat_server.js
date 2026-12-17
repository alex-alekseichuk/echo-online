/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */

/**
 * Example of simple HTTP server driven by Service Controller.
 *   - Docker/Kubernetes-ready solution
 *   - Configurable via ENV
 *   - Graceful shutdown on SIGTERM, SIGINT and error
 *   - /ping 200 route for liveness  checks
 *   - /ready 200 route for readiness checks
 */

const { parseArgs } = require('node:util');
const {
    createContainer,
    withBeforeAfter,
    serviceCtrl,
} = require('#core');
const http = require("#http");
const {consoleLog} = require('#logger');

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

(async function main() {
    const container = withBeforeAfter(createContainer());
    container
        .addDirectly('config', config)
        .registerAs(consoleLog, 'log')
        .register(serviceCtrl)
        .afterRegister(container.serviceCtrl.checkUnit)

        .registerAs(require('./components/controller'), 'ctrl')

        .register(http.httpServer.asUnit, {
            httpApp: (req, res) => {
                if (req.url.startsWith('/ping')) {
                    http.pingHttpHandler(req, res);
                } else if (req.url.startsWith('/ready') && container.serviceCtrl?.isReady()) {
                    http.pingHttpHandler(req, res);
                } else if (req.url.startsWith('/metrics') && container.prometheusMetricsHttpHandler) {
                    container.prometheusMetricsHttpHandler(req, res);
                } else {
                    http.notFoundHttpHandler(req, res);
                }
            },
        });
    await container
        .register(require('#http').jwtAuthHttpReq);
    container
        .register(require('#ws').wsServer.asUnit)

        // .registerAs(require('./file_tread'), {filename: container.config['log-file']}, 'channel')

        .serviceCtrl.start();

})();
