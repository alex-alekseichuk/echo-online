/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */
const WsServer = require('./ws-server');
const Controller = require('./controller');
const FileChannel = require('./file-channel');

const { parseArgs } = require('node:util');
const {createContainer} = require("./common/container");

const { values: options } = parseArgs({
    options: {
        port: { type: 'string', default: '8080' },
        'log-file': { type: 'string', default: './channel.log' },
    },
});

const container = createContainer();
container
    .registerAs(FileChannel, {filename: options['log-file']}, 'channel')
    .registerAs(WsServer, {port: options['port']}, 'wsServer')
    .registerAs(Controller, options, 'ctrl')
;

container.ctrl.listen();

