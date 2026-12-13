/**
 * WsServer -- Controller -- Channel -- Log-File
 *   |               |
 *   |--* Clients *--|
 */
const {createContainer} = require("./common/container");

const container = createContainer();
container
    .addDirectly('config', require('./config'))
    .registerAs(require('./ws-server'), 'server')
    .registerAs(require('./file-channel'), {filename: container.config['log-file']}, 'channel')
    .registerAs(require('./controller'), 'ctrl')
    .ctrl.listen();
