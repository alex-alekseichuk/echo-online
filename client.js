const { pipeline } = require('node:stream/promises');
const textProtocol = require("./text_protocol");

function createClient(conn) {
    const {incoming, outgoing} = textProtocol();

    conn.stream.pipe(incoming);
    outgoing.pipe(conn.stream);

    const client = {
        id: conn.id,
        [Symbol.asyncIterator]() {
            return incoming[Symbol.asyncIterator]();
        },
        send(message) {
            return new Promise((resolve, reject) => {
                outgoing.write(message, err => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        },
        end() {
            outgoing.end();
        },
        pipeFrom(stream) {
            if (!stream) return Promise.resolve();
            return pipeline(
                stream,
                outgoing,
                { end: false },
            );
        }
    }
    return client;
}

module.exports = {
    createClient,
};
