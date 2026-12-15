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
 * container.http_server.listen(3000, '0.0.0.0', );
 */
const https = require('node:https');
const http = require('node:http');

/**
 * HTTP server configuration.
 *
 * @typedef {Object} HttpServerConfig
 * @property {number} port - Port to listen on (1–65535).
 * @property {string} host - Host address to bind to (e.g. '0.0.0.0').
 * @property {boolean} secure - Whether to use HTTPS.
 * @property {string} cert - Path to the TLS certificate.
 * @property {string} key - Path to the TLS private key.
 * @property {number} timeout - Socket timeout in milliseconds (0 disables timeout).
 * @property {number} headersTimeout - Maximum time to receive complete HTTP headers, in milliseconds.
 * @property {number} keepAliveTimeout - Maximum time to wait for additional requests on a keep-alive connection, in milliseconds.
 * @property {number} maxHeadersCount - Maximum number of incoming request headers (0 disables the limit).
 * @property {number} requestTimeout - Maximum time to receive the entire request, in milliseconds.
 */

function httpServer(config, log, httpApp, _name = 'httpServer') {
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
        }, httpApp);
    } else {
        server = http.createServer(httpApp);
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

    return server;
}

httpServer.asUnit = function(config, log, httpApp, _name) {
    const server = httpServer(config, log, httpApp, _name);
    server.is_unit = true;

    server.start = () => {
        const httpConfig = {
            host: 'localhost',
            port: 3000,
            ipv6Only: false,
            ...config?.[_name],
        };

        const onError = (err) => {
            server.removeListener('listening', onListening);
            log.error(`Can't listen HTTP server ${_name}`, error);
        };

        const onListening = () => {
            server.removeListener('error', onError);
            log.info(`${_name} listening on ${httpConfig.host}:${httpConfig.port}`);
            server._serviceCtrl.onStart(server._unitRecord);
        };

        server.once('error', onError);
        server.once('listening', onListening);

        server.listen(httpConfig);
    };

    server.stop = () => {
        server.close(() => {
            console.log(`HTTP server ${_name} closed`);
            server._serviceCtrl.onStop(server._unitRecord);
        });
    };

    return server;
};
httpServer.asUnit.__name = 'httpServer';

module.exports = httpServer;
