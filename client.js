const { Transform } = require('node:stream');

class Decoder extends Transform {
    constructor(options = {}) {
        super({
            ...options,
            writableObjectMode: false,
            readableObjectMode: true,
        });
        this.prefix = null;
    }

    _transform(chunk, encoding, callback) {
        const messages = chunk.toString().split('\n');
        const prefix = this.prefix;
        this.prefix = null;
        messages.forEach((message, i) => {
            if (i === 0 && prefix) message += prefix;
            if (message === '') return;
            if (i === messages.length - 1) {
                this.prefix = message;
                return;
            }
            this.push(message);
        });
        callback();
    }
}

class Protocol {
    constructor(conn) {
        this.incoming = new Decoder();

        this.outgoing = new Transform({
            writableObjectMode: true,
            transform(message, encoding, callback) {
                try {
                    callback(null, message);
                } catch (err) {
                    callback(err);
                }
            }
        });

        conn.stream.pipe(this.incoming);
        this.outgoing.pipe(conn.stream);
    }

    [Symbol.asyncIterator]() {
        return this.incoming[Symbol.asyncIterator]();
    }

    send(message) {
        return new Promise((resolve, reject) => {
            this.outgoing.write(message, err => {
                if (err) reject(err);
                else resolve();
            });
        });
    }

    end() {
        this.outgoing.end();
    }
}

function createClient(conn) {
    const client = {
        id: conn.id,
        conn,
        protocol: new Protocol(conn),
    }
    return client;
}

module.exports = {
    createClient,
};
