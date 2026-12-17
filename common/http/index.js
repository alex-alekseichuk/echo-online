// Handlers follow the express-like signature (req, res),
// so they can be plugged straight into an http_app router.
function pingHttpHandler(req, res) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
        code: 200,
        data: {},
    }));
}

function notFoundHttpHandler(req, res) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
        code: 404,
        error: {
            code: 404,
            message: 'NOT_FOUND',
        },
    }));
}

module.exports = {
    httpServer: require('./http_server'),
    pingHttpHandler,
    notFoundHttpHandler,
    jwtAuthHttpReq: require('./jwt_auth_http_req'),
};
