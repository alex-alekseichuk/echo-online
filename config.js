const { parseArgs } = require('node:util');

const { values: args } = parseArgs({
    options: {
        port: { type: 'string', default: '8080' },
        'log-file': { type: 'string', default: './channel.log' },
    },
});

module.exports = {
    WsServer: {
        port: args.port,
    },
    'log-file': args['log-file'],
};
