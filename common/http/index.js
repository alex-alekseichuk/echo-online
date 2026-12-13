function ping_http_handler(res) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
        code: 200,
        data: {},
    }));
}

function not_found_http_handler(res) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
        code: 404,
        error: {
            code: 404,
            message: 'NOT_FOND',
        },
    }));
}

module.exports = {
    http_server: require('./http_server'),
    ping_http_handler,
    not_found_http_handler,
};
