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
