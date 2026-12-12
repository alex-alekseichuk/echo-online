/**
 * Pure echo server.
 * Run it, then run 2 or more clients by websocat CLI tool:
 *   websocat ws://127.0.0.1:8080
 * Typing in one client visible in the all other connected clients.
 */
const crypto = require('node:crypto');
const WebSocket = require('ws');

const server = new WebSocket.Server({ port: 8080 });

const clients = [];

server.on('connection', (ws) => {
    ws.id = crypto.randomUUID();
    clients.push(ws);
    console.log('Client connected');

    ws.on('message', (message) => {
        console.log(`Received: ${message.toString().trimEnd()}`);
        for (const client of clients) {
            if (client.id !== ws.id) {
                client.send(message);
            }
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected');
    });
});

console.log('WebSocket server running on ws://localhost:8080');
