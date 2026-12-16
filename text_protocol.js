const { Transform } = require('node:stream');

class Decoder extends Transform {
    constructor(protocol) {
        super({
            writableObjectMode: false,
            readableObjectMode: true,
        });
        this.prefix = "";
        this.protocol = protocol;
    }

    _transform(chunk, encoding, callback) {
        const messages = (this.prefix + chunk.toString()).split('\n');
        this.prefix = messages.splice(this.prefix.length - 1, 1)[0];
        for (const message of messages.filter(message => message !== '')) {
            if (!this.protocol.version) {
                this.protocol.version = message;
                if (this.protocol.version !== '2') {
                    callback(Error('Invalid protocol version'));
                    return;
                }
                continue;
            }

            this.push(message);
        }
        callback();
    }
}

function textProtocol(_options) {
    const protocol = {
        version: _options?.version,
    };
    protocol.incoming = new Decoder(protocol);
    protocol.outgoing = new Transform({
        writableObjectMode: true,
        transform(message, encoding, callback) {
            try {
                callback(null, message);
            } catch (err) {
                callback(err);
            }
        }
    });
    return protocol;
}

module.exports = textProtocol;
