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
    },
});
const config = {
    httpServer: {
        port: Number(args.port ?? process.env.PORT ?? 8080),
    },
};

const container = withBeforeAfter(createContainer());
container
    .addDirectly('config', config)
    .registerAs(consoleLog, 'log')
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
    .serviceCtrl.start();
