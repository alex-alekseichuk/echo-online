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
