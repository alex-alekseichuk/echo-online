function createClient(conn) {
    const client = {
        id: conn.id,
        conn,
    }
    return client;
}

module.exports = {
    createClient,
};
