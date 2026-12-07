# DEMO.md — Demo video script & storyboard (Tavern Pot)

**Format:** screen recording, 2–3 minutes, no voice-over required
(onscreen text + captions are fine). Record the **live testnet deployment**
on gnoweb + Adena/`gnokey` calls. If testnet is not yet deployed, the same
script works against the local `gnodev` UI — but **prefer testnet** for the
submission video.

**Setup before recording:**
- Deployer + 3 member wallets funded with Onyx testnet GNOT (faucet).
- Realm deployed; gnoweb link open in a browser tab:
  `https://latest.testnets.gno.land/r/<deployer>/tavernpot`
- A terminal ready with the `gnokey maketx call` commands from DEPLOY.md.
- Use a **short round length** (e.g. 100 blocks ≈ 8 min on testnet) for the
  demo circle so the deadline passes during the video; or pre-record the
  penalty scene on `gnodev` and splice it in (say so in a caption).

## Script (with timestamps)

### 0:00–0:20 — The idea (gnoweb home page)
- Show the Tavern Pot home page. On-screen text / narration:
  > "Arisan — a rotating savings circle. A group contributes a fixed amount
  > every round, and each round one member takes the whole pot. Tavern Pot
  > puts the rules on-chain, so nobody can run away with the money."
- Point at the circle list (empty state or the demo circle).

### 0:20–0:50 — Create + join (terminal)
- Run `CreateCircle "Arisan Warung" 1000 1000 100 4` with `-send 1000ugnot`
  (creator locks the deposit). Show the `OK!` + tx hash.
- Switch wallets (or show three pre-recorded terminal panes) and run
  `JoinCircle 1` three times, each with `-send 1000ugnot`.
- Refresh the gnoweb page: the circle is now **active, 4/4 members,
  round 1**, pot 4,000 ugnot.

### 0:50–1:30 — Round 1: contribute + claim (terminal + gnoweb)
- All four members run `Contribute 1` (`-send 1000ugnot` each).
- The recipient (member #1, the creator) runs `ClaimPot 1`.
- Refresh the detail page (`.../tavernpot:1`): *"Pots paid so far: 1
  (total 4000 ugnot)"*, round 2 starts, next recipient is member #2.
- Show the recipient's balance before/after (`gnokey query
  bank/balances/<addr>`) — +4,000 ugnot.

### 1:30–2:20 — The penalty (the part that makes it a real product)
- Round 2: three members contribute; the fourth does **not**.
- Show the early `Penalize` attempt failing:
  *"round deadline has not passed yet"* (the guard works).
- Fast-forward past the deadline (or cut to a pre-recorded clip):
  anyone runs `Penalize 1 <defaulter>` — it succeeds.
- Refresh the detail page: defaulter shows **Deposit 0, Defaults 1,
  Active: no**; the round still completes and the recipient claims
  **4,000 ugnot** (3 active members × 1,000 + seized deposit 1,000).
- Narration/text:
  > "The deposit covered the missing contribution, so the round still
  > paid in full — and the defaulter lost their turn. That is the whole
  > point: the rules are enforced by the realm, not by trust."

### 2:20–2:40 — Finish + code (gnoweb + GitHub)
- Quick scroll through the finished circle (or the README on GitHub):
  `gno test` 8/8 green, `Render()` tables, links to the repo.
- Closing text: repo URL + gnoweb URL.

## Shot list (checklist for the editor)

- [ ] 0:00 home page, circle list visible
- [ ] 0:20 `CreateCircle` OK + tx hash
- [ ] 0:30 three `JoinCircle` OKs
- [ ] 0:45 detail page: active, 4/4, pot 4,000
- [ ] 1:00 four `Contribute` OKs
- [ ] 1:10 `ClaimPot` OK; detail page: pots paid 1 / 4,000
- [ ] 1:20 recipient balance +4,000 ugnot
- [ ] 1:35 early `Penalize` fails (deadline guard)
- [ ] 1:55 `Penalize` succeeds after deadline
- [ ] 2:05 detail page: defaulter expelled, pot 4,000
- [ ] 2:25 GitHub repo + `gno test` output

## Notes

- Never show a mnemonic, password, or private key on screen.
- Amounts in the demo are tiny testnet `ugnot` (1,000 ugnot ≈ 0.001 GNOT).
- If a take fails, re-record that take — do **not** fake the terminal
  output. The judges check the deployment.
