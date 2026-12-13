# echo-online

Client-server solutions for online/offline asynchronous communication like chat or messenger.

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

Connect WebSocket client:

```bash
websocat ws://127.0.0.1:8080
```

Now you can type in the client and see the messages on the server side.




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
- HTTPS
