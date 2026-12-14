'use strict';

const http = require('../../../common/http/index.js');
const {createContainer} = require('../../../common/core/container');
const nodeHttp = require('node:http');

const noop = () => {};
const silentLog = {info: noop, warn: noop, error: noop, debug: noop};

/**
 * Build a registered http_server on the default name 'http_server'.
 * Port 0 lets the OS pick a free port.
 */
function makeServer(config, http_app) {
    const c = createContainer();
    c.addDirectly('config', config);
    c.addDirectly('log', silentLog);
    c.register(http.httpServer, {
        http_app: http_app ?? ((req, res) => {
            if (req.url === '/ping') {
                http.pingHttpHandler(req, res);
            } else {
                http.notFoundHttpHandler(req, res);
            }
        }),
    });
    return c.http_server;
}

function closeServer(server) {
    if (server.listening) {
        return new Promise((resolve) => server.close(resolve));
    }

    return Promise.resolve();
}

function httpRequest(server, path) {
    return new Promise((resolve, reject) => {
        const {port} = server.address();
        const req = nodeHttp.request({host: '127.0.0.1', port, path, method: 'GET'}, (res) => {
            let body = '';
            res.on('data', (chunk) => {body += chunk;});
            res.on('end', () => resolve({status: res.statusCode, body}));
        });
        req.on('error', reject);
        req.end();
    });
}

const started = [];

afterAll(async () => {
    await Promise.all(started.map(closeServer));
});

describe('http module', () => {
    // ---------------------------------------------------------------------------
    // P0 — critical defects
    // ---------------------------------------------------------------------------
    describe('P0 — critical defects', () => {
        it('P0: ping_http_handler works with the express-style (req, res) signature', () => {
            let status;
            let body;
            const res = {
                writeHead: (s) => {status = s;},
                end: (b) => {body = b;},
            };
            expect(() => http.pingHttpHandler({url: '/ping'}, res)).not.toThrow();
            expect(status).toBe(200);
            expect(JSON.parse(body).code).toBe(200);
        });

        it('P0: not_found_http_handler returns 404 with NOT_FOUND message', () => {
            let status;
            let body;
            const res = {
                writeHead: (s) => {status = s;},
                end: (b) => {body = b;},
            };
            http.notFoundHttpHandler({url: '/nope'}, res);
            expect(status).toBe(404);
            expect(JSON.parse(body).error.message).toBe('NOT_FOUND');
        });

        it('P0: /ping is served over a real request', async () => {
            const server = makeServer({httpServer: {port: 0}});
            started.push(server);
            await server.listen_p();
            const res = await httpRequest(server, '/ping');
            expect(res.status).toBe(200);
            expect(JSON.parse(res.body).code).toBe(200);
        });

        it('P0: unknown path is served with 404', async () => {
            const server = makeServer({httpServer: {port: 0}});
            started.push(server);
            await server.listen_p();
            const res = await httpRequest(server, '/nope');
            expect(res.status).toBe(404);
            expect(JSON.parse(res.body).error.message).toBe('NOT_FOUND');
        });

        it('P0: a config section without host still binds to loopback', async () => {
            const server = makeServer({httpServer: {port: 0}});
            started.push(server);
            await server.listen_p();
            const {address} = server.address();
            expect(['127.0.0.1', '::1']).toContain(address);
        });

        it('P0: a failed listen (busy port) rejects, and Unit surfaces the error', async () => {
            const holder = makeServer({httpServer: {port: 0}});
            started.push(holder);
            await holder.listen_p();
            const busyPort = holder.address().port;

            const unit = makeServer({httpServer: {port: busyPort}})._unit();
            const failure = new Promise((resolve, reject) => {
                unit.once('error', resolve);
                unit.once('ready', () => reject(new Error('unexpected ready')));
            });
            unit.start_unit();

            expect((await failure).code).toBe('EADDRINUSE');
            expect(unit.unit_ready).toBe(false);

            // A failed start must allow a retry (pending promise cleared).
            await expect(unit.httpServer.listen_p({port: 0})).resolves.toBeUndefined();
            await closeServer(unit.httpServer);
        });
    });

    // ---------------------------------------------------------------------------
    // P1 — reliability defects
    // ---------------------------------------------------------------------------
    describe('P1 — reliability defects', () => {
        it('P1: concurrent listen_p calls share the same pending promise', async () => {
            const server = makeServer({httpServer: {port: 0}});
            started.push(server);
            const p1 = server.listen_p();
            const p2 = server.listen_p();
            expect(p1).toBe(p2);
            await p1;
            expect(server.listening).toBe(true);
        });

        it('P1: listen_p after close can start the server again', async () => {
            const server = makeServer({httpServer: {port: 0}});
            started.push(server);
            await server.listen_p();
            const port = server.address().port;
            await closeServer(server);
            await server.listen_p({port});
            expect(server.listening).toBe(true);
        });

        it('P1: config_schema covers every config key the server reads', () => {
            const jstStub = () => {
                const api = {
                    min: () => api,
                    max: () => api,
                    done: () => ({}),
                };
                return api;
            };
            const make = {number: jstStub, string: jstStub, boolean: jstStub};

            const inner = http.httpServer.config_schema({}).httpServer(make);
            expect(inner.type).toBe('object');
            expect(inner.additionalProperties).toBe(false);

            const expectedKeys = [
                'port', 'host', 'secure', 'cert', 'key',
                'timeout', 'headersTimeout', 'keepAliveTimeout',
                'maxHeadersCount', 'requestTimeout',
            ];
            for (const key of expectedKeys) {
                expect(inner.properties[key]).toBeDefined();
            }
        });

        it('P1: named config_schema targets the requested name', () => {
            const schema = http.httpServer.config_schema({name: 'api'});
            expect(schema.api).toBeDefined();
            expect('http_server' in schema).toBe(false);
        });
    });
});
