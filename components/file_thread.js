const fs = require('node:fs');

function FileThread(log, filename) {
    const output = fs.createWriteStream(filename, {
        flags: 'a'
    });
    return {
        streamFrom(start) {
            return fs.createReadStream(filename, {start});
        },
        append(message) {
            output.write(message);
        },
    };
}

module.exports = FileThread;
