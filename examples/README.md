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
