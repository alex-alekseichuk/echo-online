# echo-online

Client-server solutions for online/offline asynchronous communication like chat or messenger.

## Principles
- Modular
- Robust
- High throughput
- Easy integration

## Install npm dependencies
```bash
npm ci
```

## Install `websocat` CLI tool

```bash
cargo install websocat
sudo install -m 755 ~/.cargo/bin/websocat /usr/local/bin/websocat
```

## Check CLI tool

Start WebSocket server:

```bash
websocat -s 8080
```

Connect WebSocket client:

```bash
websocat ws://127.0.0.1:8080
```

Now you can type in the client and see the messages on the server side.


## Chat server

```bash
node chat_server.js
```

### console client
```bash
examples/single-channel-chat/chat-client.sh
```


## Features:

- WebSocket
- HTTPS
- DI/IoC

## TODO:

- Multichannel. For now, it provides just single public channel/thread.
- One-on-one private channels.
- Authentication and authorization.
- Rate-limiting for connections and message posting.
- Browser-ready JavaScript client.
- Flatter client.
- Android Kotlin client.
- Binary protocol with both message and command packets.
    For now, there are init commands and messages.
- Threads manager
- Threads storage
