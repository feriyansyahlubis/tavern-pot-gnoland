# DEPLOY.md — Tavern Pot on Onyx testnet (`onyx-1`)

## Status

**Not yet deployed.** The realm is built, fully tested (8/8 `gno test` +
end-to-end on a local `gnodev` node), and ready to deploy. The only missing
input is **testnet GNOT for the deployer address** — see step 2 (human step).

## 0. Toolchain (already installed on this machine)

```bash
export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="$HOME/workspace/garapan-rekomendasi/dorahacks/gnome-tavern/build/_scratch/gno-src" # Gno v1.8.1 source, for gno test

gno version    # v1.8.1
gnokey version # v1.8.1
```

Install from scratch (if needed):

```bash
# Go 1.23+ first, then prebuilt Gno binaries (checksummed):
gh release download v1.8.1 --repo gnolang/gno \
  --pattern 'gno_linux_amd64' --pattern 'gnokey_linux_amd64' --pattern 'gnodev_linux_amd64'
# rename to gno/gnokey/gnodev, chmod +x, verify sha256 against CHECKSUMS.txt
```

## 1. Connectivity test results (7 Dec 2026, verified from this VM)

| Check | Result |
|---|---|
| `curl https://rpc.onyx.testnets.gno.land:443/status` | ✅ 200, real chain JSON |
| `curl POST` JSON-RPC to the same endpoint | ✅ 200, real chain JSON-RPC response |
| `gnokey query ... -remote https://rpc.onyx.testnets.gno.land:443` | ❌ `tls: first record does not look like a TLS handshake` |
| `gnokey query ... -remote https://rpc.latest.testnets.gno.land:443` | ❌ same TLS error |
| `gnokey query bank/balances/<valid addr> -remote http://127.0.0.1:26657` via `tools/rpcfwd` | ✅ `height: 0, data: ""` (real chain response) |
| Go `net/http` GET to the RPC directly | ✅ 200 (Go's client honors `HTTPS_PROXY`; gnokey's tm2 client does not) |

**Root cause:** this VM sits behind an egress proxy (`HTTPS_PROXY`).
`gnokey`'s tm2 RPC client ignores the proxy env vars and dials out
directly, where the connection is intercepted and answered with plain
HTTP — hence the TLS handshake error. `curl` and Go's default HTTP client
work because they honor the proxy.

**Workaround (proven):** run the tiny local reverse proxy in
`tools/rpcfwd/` — it forwards plain-HTTP `gnokey` requests from
`127.0.0.1:26657` to the real RPC over TLS through the egress proxy
(it also fixes the `Host` header and sets a `curl` User-Agent, both of
which Cloudflare in front of the RPC otherwise rejects with 403):

```bash
cd tools/rpcfwd && go build -o rpcfwd main.go
./rpcfwd   # listens on 127.0.0.1:26657 — keep it running in a terminal
# then use -remote http://127.0.0.1:26657 for every gnokey command
```

The proxy carries no credentials and no funds; it only forwards RPC
traffic. The broadcast path (`maketx`) uses the same JSON-RPC POST
endpoint as the already-proven query path.

## 2. Fund the deployer (HUMAN STEP — hCaptcha)

```bash
gnokey add deploy   # prints a 24-word mnemonic — STORE IT SAFELY, never commit it
gnokey list         # copy the g1... address
```

Open **https://faucet.gno.land** in a browser, paste the address, select
network **Onyx**, solve the hCaptcha, request **100 GNOT** (more than
enough: deploy ≈ 0.005 GNOT gas + storage deposit).

Verify the funds arrived (via the proxy):

```bash
gnokey query bank/balances/<g1-address> -remote http://127.0.0.1:26657
```

## 3. Point the module at the deployer address

```bash
cd realm
# replace the placeholder module with the deployer's own namespace:
#   module = "gno.land/r/<g1-address>/tavernpot"
sed -i 's#module = "gno.land/r/tavernpot"#module = "gno.land/r/<g1-address>/tavernpot"#' gnomod.toml
gno test ./...   # must stay green after the rename
```

## 4. Deploy

```bash
cd realm
gnokey maketx addpkg \
  -pkgpath "gno.land/r/<g1-address>/tavernpot" -pkgdir . \
  -gas-fee 100000ugnot -gas-wanted 80000000 \
  -chainid onyx-1 -remote http://127.0.0.1:26657 deploy
```

> **Corrected 7 Dec 2026 (live deploy):** the original values
> (`-gas-fee 5000ugnot -gas-wanted 40000000`) FAILED twice — first
> `out of gas` (gas used 65,839,273 > 40M wanted; suggested 69,131,237),
> then `insufficient fee` (chain requires 1ugnot/1000gas, so 80M wanted
> needs ≥80,000ugnot fee). Working values above: gas used 65,839,283,
> tx `BBF7726E…F37FB8C` at height 1683042. Also note: the two test
> helpers in `tavernpot_test.gno` (`taddr`, `realmAddr`) hardcode the
> realm path — they must be updated to the deployer namespace or
> `gno test` fails after the §3 rename (fixed at deploy time).

Notes (learned from other builders' reports, confirmed in the docs):
- Fee **must** be in `ugnot`, not `gnot` (a `gnot` fee is compared against
  a zero `gnot` balance → "insufficient funds").
- `--gas-wanted` must be generous (deploying a realm has needed up to
  ~20M gas elsewhere; 40M is the safe value used here).
- A storage deposit of 100 ugnot per byte of code+state applies on top.
- Wait a few seconds after `addpkg`, then check the package status at
  https://gpas.latest.testnets.gno.land.

## 5. Verify on testnet

```bash
# gnoweb page (Render):
#   https://latest.testnets.gno.land/r/<g1-address>/tavernpot
#   https://latest.testnets.gno.land/r/<g1-address>/tavernpot:1

# smoke-test the flow (needs 4 funded testnet keys, or 1 key + 3 friends):
gnokey maketx call -pkgpath "gno.land/r/<g1-address>/tavernpot" \
  -func "CreateCircle" -args "Arisan Warung" -args 1000 -args 1000 \
  -args 1200 -args 4 -send 1000ugnot \
  -gas-fee 100000ugnot -gas-wanted 5000000 \
  -chainid onyx-1 -remote http://127.0.0.1:26657 deploy
```

(The same flow was already verified end-to-end on a local `gnodev` node:
create → 3 joins → 4 contributions → `ClaimPot` paid 4,000 ugnot; a
second circle proved the penalty path: early `Penalize` rejected, then
after the deadline the defaulter was expelled and the pot paid 4,000
ugnot. See README.md.)

## 6. After deploy

- Paste the gnoweb link into the README + DoraHacks submission.
- Record the transaction hash + realm address in `STATUS.md`.
- Demo video: follow [DEMO.md](DEMO.md).
