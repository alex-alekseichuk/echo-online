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
                if (!supportVersion(message)) {
                    callback(Error('Invalid protocol version'));
                    return;
                }
                this.protocol.version = message;
                continue;
            }

            //const size = Buffer.byteLength(message);
            // console.log(`Received [${size}]: ${message}`);

            this.push(message);
        }
        callback();
    }
}

function textProtocol(_options) {
    if (!supportVersion(_options?.version)) return null;

    const protocol = {
        version: _options?.version,
        supportVersion,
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
textProtocol.supportVersion = supportVersion;

function supportVersion(version) {
    return version === '1';
}

module.exports = textProtocol;
