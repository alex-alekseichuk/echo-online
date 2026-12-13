function console_logger() {
    return {
        info: console.info.bind(console),
        warn: console.warn.bind(console),
        error: console.error.bind(console),
        debug: console.debug ? console.debug.bind(console) : console.log.bind(console),
    };
};

module.exports = {
    console_logger,
};
