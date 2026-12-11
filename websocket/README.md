# Websocket Echo

The JavaScript client-server solution for asyncronous communication via the WebSocket.

### Install npm dependencies
```bash
npm ci
```

### Install `websocat` CLI tool

```bash
cargo install websocat
sudo install -m 755 ~/.cargo/bin/websocat /usr/local/bin/websocat
```

## Check CLI tool

Start WebSocket server:

```bash
websocat -s 8080
```

Run WebSocket client:

```bash
websocat ws://127.0.0.1:8080
```

Now you can type in the client and see the messages on the server side.

## Pure echo
Run the server:
```bash
node ./echo-server.js
```

Then run 2 or more clients by websocat CLI tool:

```bash
websocat ws://127.0.0.1:8080
```

Typing in one client visible in the all other connected clients.

## Single channel public chat

Run server:
```bash
node ./chat-server.js
```

Or specify port and/or log file of the channel:
```bash
node ./chat-server.js --port 8080 --log-file ./channel.log
```
Those are default values.

Connect 1-st client:
```bash
sudo su alex
node ./chat-server.js
```

Connect 2-nd client:
```bash
sudo su egor
node ./chat-server.js
```

Those 2 clients are running under 2 different system accounts.
Each one has its own channel offset tracker
and default nickname in the chat.

### Features:

- Connection via WebSocket
- Asynchronous chatting in the public channel.
- Load the messages posted into the channel, when the chatter was offline.
    It's behavior of a regular messenger like Telegram rather than IRC channel.
- Mark the offset of already received messages on the client side
    to continue loading the stream from that point.
    The idea is to cache/save already loaded messages on the client side.
- Automatic nicknames as Linux login@hostname.

### TODO:

- Multichannel. For now, it provides just single public channel.
- One-on-one private channels.
- Authentication and authorization.
- Rate-limiting for connections and message posting.
- Browser-ready JavaScript client.
  For now, there is a simple pure bash console client only.
- Flatter client.
- Android Kotlin client.
- Binary protocol with both message and command packets.
    For now, there are init commands and messages.
