# 🍺 Tavern Pot — Rotating Savings Circles (Arisan) on Gno.land

**Gnome Tavern Hackathon (Gno.land × DoraHacks) — submission**
Deadline: **18 Dec 2026, 01:00 UTC** · Network: **Onyx testnet (`onyx-1`)**

> **What is arisan?** A rotating savings circle: a group of friends agrees to
> contribute a fixed amount every round, and each round **one member takes the
> whole pot**. It is one of the oldest forms of social finance — practiced
> across Southeast Asia, Africa, and Latin America — and it runs on trust.
> **Tavern Pot moves that trust on-chain:** the realm enforces contributions,
> the payout order, and the penalty for skipping out.

## How it works

1. **Create** — anyone creates a circle: name, contribution per round,
   security deposit, round length (in blocks), and group size (2–12).
   The creator locks the deposit and becomes member #1.
2. **Join** — others join by locking the same deposit. When the last seat is
   taken, the circle activates and round 1 starts.
3. **Contribute** — every round, every active member contributes the fixed
   amount — including the member who takes the pot that round.
4. **Claim** — once everyone has settled the round, the recipient (first
   member in join order who hasn't taken the pot yet) claims the **whole
   pot** (`active members × contribution`). The next round starts.
5. **Penalize** — if someone misses the round deadline, **anyone** may
   penalize them: their deposit is seized to cover the missing contribution,
   so the round still completes and the recipient still gets a full pot.
   A member whose remaining deposit falls below one contribution is
   **expelled** — they lose their future turn (and the pot they would have
   received).
6. **Finish** — once every active member has taken the pot once, the circle
   finishes and each member withdraws their remaining deposit.

Extras: `TopUpDeposit` (restore a dented deposit to stay in), `LeaveCircle`
and `CancelCircle` while forming (deposits refunded).

## State machine

```
forming → active → finished
   ↓
cancelled
```
- `forming`: gathering members; deposits locked; leave/cancel allowed.
- `active`: rounds run; contributions, claims, penalties, top-ups.
- `finished`: all active members took the pot once; deposits withdrawable.
- `cancelled`: creator cancelled while forming; all deposits refunded.

## Realm functions

| Function | Who | What it does |
|---|---|---|
| `CreateCircle(name, contribution, deposit, roundLength, maxMembers)` | anyone | Creates a circle, locks creator's deposit, returns the circle id |
| `JoinCircle(id)` | anyone | Joins a forming circle, locks deposit |
| `LeaveCircle(id)` | member (not creator) | Leaves while forming, deposit refunded |
| `CancelCircle(id)` | creator | Cancels while forming, all deposits refunded |
| `Contribute(id)` | active member | Pays this round's contribution (exact `ugnot`) |
| `ClaimPot(id)` | round recipient | Takes the whole pot once the round is settled |
| `Penalize(id, member)` | anyone | After the deadline: seize defaulter's deposit, maybe expel |
| `TopUpDeposit(id)` | active member | Adds `ugnot` to own remaining deposit |
| `WithdrawDeposit(id)` | member | Gets remaining deposit back (finished/cancelled/expelled) |
| `Render(path)` | — | gnoweb UI: `""` lists circles, `":<id>"` shows one circle |

Read-only views (usable by other realms and off-chain readers without
parsing `Render` output): `CircleCount()`, `GetCircle(id)`, `PotAmount(id)`,
`CurrentRecipient(id)`, `RoundDeadline(id)`, `BlocksRemaining(id)`,
`RealmAddress()`.

All payments use the **OriginSend + direct-user-call** pattern from the
official `atomicswap` example: money is only accepted from a real EOA call,
so a malicious intermediate realm cannot fake a payment with a "phantom"
send envelope.

## Repository layout

```
realm/                  the Gno realm (551+ lines) + tests (530+ lines)
  gnomod.toml           module = "gno.land/r/g18lcvf9fh0f2mt2pyh5vzfk3uetvy3st944u6v6/tavernpot"
                        (deployer namespace, set at deploy 7 Dec 2026)
  tavernpot.gno         the realm
  tavernpot_test.gno    12 tests, stdlib-only (no external gno.land deps)
web/                    static frontend (no build step, no backend, no keys)
  index.html / styles.css / app.js
                        reads live state via RPC vm/qrender + vm/qeval,
                        builds exact gnokey commands (copy) + optional
                        Adena DoContract; open with
                        ?realm=gno.land/r/<deployer>/tavernpot
tools/rpcfwd/           local reverse proxy so gnokey can reach the Onyx
                        RPC from behind a TLS-intercepting egress proxy
DEPLOY.md               exact deploy steps + connectivity test results
DEMO.md                 demo-video script / storyboard
VERIFICATION.md         test/lint/e2e evidence + what is still unverified
```

## Verification (7 Dec 2026)

**Unit tests — 17/17 pass** (`gno test ./...`, Gno v1.8.1, `gno lint` clean):

| Test | Covers |
|---|---|
| `TestCreateAndJoin` | param validation, deposits, activation when full |
| `TestFullCycle` | 4 members × 4 rounds, exact pots (4,000 ugnot each), deposit refunds |
| `TestContributeGuards` | wrong amount, non-member, double pay, wrong claimant, unsettled claim |
| `TestDefaultPenalty` | deadline guard, seizure, expulsion, full pot (4,000), no payout for defaulter |
| `TestTopUpSecondChance` | 2× deposit survives one default, top-up restores it |
| `TestLeaveAndCancel` | leave/cancel refunds, creator-only cancel |
| `TestWithdrawLockedWhileActive` | deposits locked until finish |
| `TestPenalizeGuards` | penalize non-member / already-settled / expelled member |
| `TestDoubleClaimAndPostFinish` | no double claim in a round; all state calls rejected after finish |
| `TestTopUpGuards` | zero-send top-up, non-member top-up, expelled top-up |
| `TestViewHelpers` | CircleCount/GetCircle, PotAmount, CurrentRecipient, RoundDeadline, BlocksRemaining (incl. clamp to 0), second circle |
| `TestRender` | home + detail pages, deadline countdown, pot column |

Full evidence, including what is still unverified, in
[VERIFICATION.md](VERIFICATION.md).

**End-to-end on a real node (`gnodev`, Gno v1.8.1) — all green:**
`CreateCircle` → 3× `JoinCircle` → 4× `Contribute` → `ClaimPot` paid
**4,000 ugnot** (render: *"Pots paid so far: 1 (total 4000 ugnot)"*); second
circle with a 10-block round: early `Penalize` correctly rejected
(*"round deadline has not passed yet"*), then after the deadline
`Penalize` expelled the defaulter (deposit 0, defaults 1, active: no) and
`ClaimPot` paid **4,000 ugnot**. gnoweb renders the circle list and the
per-circle detail page (`/r/<addr>/tavernpot:1`).

**Testnet deploy — ✅ LIVE 7 Dec 2026 ~13:06 WIB:** realm deployed to Onyx-1 at
`gno.land/r/g18lcvf9fh0f2mt2pyh5vzfk3uetvy3st944u6v6/tavernpot`
(tx `BBF7726E…F37FB8C`, height 1683042; gas used 65,839,283 — the 40M
gas-wanted in the original DEPLOY.md was too low, corrected to 80M with
100,000 ugnot fee, see DEPLOY.md §4). Smoke test on the live chain:
`CreateCircle` "Arisan Warung" → circle #1 (tx `4A81B4B7…2404E3`,
height 1683061), visible in the on-chain `Render` table and on gnoweb.
`gno test` 17/17 still green after the module rename (two hardcoded
realm paths in the test helpers were updated to the deployer namespace).
See [DEPLOY.md](DEPLOY.md) for the exact commands and the
RPC-connectivity workaround that is already proven to work from this machine.

## Live deployment

- **gnoweb (live):** https://latest.testnets.gno.land/r/g18lcvf9fh0f2mt2pyh5vzfk3uetvy3st944u6v6/tavernpot
- **Realm:** `gno.land/r/g18lcvf9fh0f2mt2pyh5vzfk3uetvy3st944u6v6/tavernpot`
- **Deploy tx:** `BBF7726EBC85E2C4C7B8E6065CFA529AD088AEBE0CD491E098E326894F37FB8C` (height 1683042, gas used 65,839,283)
- **Smoke test (live):** `CreateCircle` "Arisan Warung" → circle #1, 1000 ugnot, 1/4 members, status forming — tx `4A81B4B75A6C89AB2A09798DF011FC0ED6020D714E1EB318FBD64857DA2404E3` (height 1683061). Render on-chain + gnoweb shows the circle table.
- **Web frontend (after deploy):** open `web/index.html` with
  `?realm=gno.land/r/g18lcvf9fh0f2mt2pyh5vzfk3uetvy3st944u6v6/tavernpot` — it reads the live realm via the
  public Onyx RPC and builds the exact `gnokey` command for each action.
  (Not yet validated against a live chain — see [VERIFICATION.md](VERIFICATION.md) §4.)

## How this entry measures against the judging criteria

| Criterion (weight) | How Tavern Pot answers it |
|---|---|
| Technical quality (40%) | Small auditable realm (one file); 17/17 tests covering every money path incl. penalty/expulsion + 5 audit-fix tests (seized-deposit coverage, final-round refunds, GetCircle copy, Render escaping, contribution cap); e2e on a real node with exact payouts (4,000 / 4,000 ugnot); OriginSend + direct-user-call payment security; read-only views so other realms can compose on top. |
| User appeal (20%) | Arisan is understood in one sentence; gnoweb Render with pot/deadline/member tables + static web frontend with a command builder. |
| Creativity (20%) | Rotating savings circle — no other entry in this hackathon touches it (the field is boards, escrow clones, prediction markets, and games); real social finance, not a demo toy. |
| Documentation & demo (20%) | README + DEPLOY.md + DEMO.md (12-shot script) + VERIFICATION.md; demo video pending deploy (human step). |
| **Not a clone** | Unlike group-tab entries (TabTally, GnoTab — debt ledgers + settlement), Tavern Pot enforces **rotation + penalties + expulsion** automatically. Unlike the tavern game entry, real GNOT moves. |

Top-3 reference bar and the full gap analysis:
`../leaderboard-top3.md` and `../top3-dissection.md` (event folder).
Re-check the leaderboard again near the deadline (~16 Dec).

## Built with

- Gno v1.8.1 (`gno`, `gnokey`, `gnodev`), Go 1.23.4
- Patterns from the official examples: `r/demo/defi/atomicswap`
  (OriginSend + `IsUserCall` payment security), `r/archive/boards`
  (`:`-separated `Render` paths)
- AI-assisted development (Muse), human-reviewed. No code was copied from
  other hackathon entries.

## License

MIT
