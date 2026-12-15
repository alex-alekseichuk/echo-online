const { parseArgs } = require('node:util');
const {
    createContainer,
    withBeforeAfter,
    serviceCtrl,
} = require('#core');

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
    .serviceCtrl.start();
