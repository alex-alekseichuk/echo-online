const noop = () => {};

module.exports = {
    consoleLog: {
        info: console.info.bind(console),
        warn: console.warn.bind(console),
        error: console.error.bind(console),
        debug: console.debug ? console.debug.bind(console) : console.log.bind(console),
    },
    silentLog: {info: noop, warn: noop, error: noop, debug: noop},
};
