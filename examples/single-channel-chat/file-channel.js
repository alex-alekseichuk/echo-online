const fs = require('node:fs');

function FileChannel(filename) {
    const output = fs.createWriteStream(filename, {
        flags: 'a'
    });
    return {
        readFrom(offset, ready_cb, process_cb) {
            const input = fs.createReadStream(filename, {
                start: offset
            });

            input.on('data', chunk => {
                if (chunk.length <= 0) return;

                if (!ready_cb()) {
                    input.destroy();
                    return;
                }

                input.pause();

                process_cb(chunk).then(result => {
                    if (result) {
                        input.resume();
                    } else {
                        input.destroy();
                    }
                }).catch(err => input.destroy());
            });

            input.on('end', () => {
                process_cb(null).catch(err => console.error('Transfer complete error:', err));
            });

            input.on('error', err => {
                process_cb(null, err).catch(err => console.error('Read error:', err));
            });
        },
        append(message) {
            output.write(message);
        },
    };
}

module.exports = FileChannel;
