# rpcfwd — local reverse proxy for gnokey → Onyx RPC

`gnokey`'s tm2 RPC client ignores the `HTTPS_PROXY` env vars. From behind a
TLS-intercepting egress proxy it fails with:

```
tls: first record does not look like a TLS handshake
```

This tiny Go program listens on plain HTTP at `127.0.0.1:26657` and
forwards to `https://rpc.onyx.testnets.gno.land:443` using Go's default
HTTP client (which honors the proxy), fixing the `Host` header and
setting a `curl` User-Agent (Cloudflare in front of the RPC returns 403
for Go's default User-Agent / a mismatched Host).

```bash
go build -o rpcfwd main.go
./rpcfwd   # keep running; then use -remote http://127.0.0.1:26657
```

Verified 7 Dec 2026: `gnokey query bank/balances/<addr>` returns a real
chain response through the proxy. No credentials, no funds, no state —
it only forwards RPC traffic.
