const fs = require('fs').promises;
const jwt = require('jsonwebtoken');

const DEFAULT_SECRET = 'echo-secret';
const SECRET_FILENAME = '.secret';

async function authHttpReq(config, log) {
    let secret = config.JWT_SECRET;

    async function _auth(req) {
        const authHeader = req.headers.authorization;
        const token = authHeader?.startsWith('Bearer ')
            ? authHeader.slice(7)
            : null;

        if (!token) return null;

        try {
            const decoded = jwt.verify(token, secret);
            if (!decoded.userId) {
                log.warn('JWT token is incorrect or expired.');
                return null;
            }
            return decoded;
        } catch(err) {
            log.warn('JWT token is incorrect or expired.');
            return null;
        }
    }

    _auth.is_unit = true;
    _auth.start = async () => {
        if (!secret) {
            try {
                secret = await fs.readFile(SECRET_FILENAME, "utf8");
            } catch (err) {
                secret = DEFAULT_SECRET;
                await fs.writeFile(SECRET_FILENAME, secret, "utf8");
            }
        }
        _auth._serviceCtrl.onStart(_auth._unitRecord);
    };

    return _auth;
}

module.exports = authHttpReq;
