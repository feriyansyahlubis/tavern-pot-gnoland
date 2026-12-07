# VERIFICATION — Tavern Pot

**Tanggal verifikasi terakhir:** 7 Des 2026 · Gno v1.8.1 · Go 1.23.4
**Commit yang diverifikasi:** `efffd3f` (commit top-3, 7 Des 2026) + commit
perbaikan `web/app.js` §6 (di-push bersama pembaruan dokumen ini).

## 1. Unit tests — 17/17 PASS (post-audit-patch, 7 Des 2026 ~11:10 WIB)

> **Catatan pasca-patch:** angka 12/12 di bawah ini adalah hasil run
> SEBELUM patch audit (`1bcf443`). Setelah patch, suite bertambah 5 test
> audit dan semuanya hijau — lihat §1b. Angka 12/12 di §1 sengaja tidak
> diubah (catatan historis run itu).

```bash
export GNOROOT="$HOME/workspace/garapan-rekomendasi/dorahacks/gnome-tavern/build/_scratch/gno-src"
cd realm && gno test ./... -v
```

| Test | Covers |
|---|---|
| `TestCreateAndJoin` | param validation, deposits, activation when full |
| `TestFullCycle` | 4 members × 4 rounds, exact pots (4,000 ugnot each), deposit refunds |
| `TestContributeGuards` | wrong amount, non-member, double pay, wrong claimant, unsettled claim |
| `TestDefaultPenalty` | deadline guard, seizure, expulsion, reduced pot (3,000), no payout for defaulter |
| `TestTopUpSecondChance` | 2× deposit survives one default, top-up restores it |
| `TestLeaveAndCancel` | leave/cancel refunds, creator-only cancel |
| `TestWithdrawLockedWhileActive` | deposits locked until finish |
| `TestPenalizeGuards` *(new 7 Des)* | penalize non-member / already-settled / expelled member |
| `TestDoubleClaimAndPostFinish` *(new 7 Des)* | no double claim in a round; all state calls rejected after finish |
| `TestTopUpGuards` *(new 7 Des)* | zero-send top-up, non-member top-up, expelled top-up |
| `TestViewHelpers` *(new 7 Des)* | CircleCount/GetCircle, PotAmount, CurrentRecipient, RoundDeadline, BlocksRemaining (incl. clamp to 0 past deadline), second circle |
| `TestRender` | home + detail pages, deadline countdown line, pot column |

Result (7 Des 2026, run in this session): **12/12 PASS, `ok . 20.80s`**.
Satu kegagalan sementara selama pengembangan (`TestPenalizeGuards` mengharapkan
"already settled" untuk penalize kedua atas anggota yang sudah di-expel) adalah
**ekspektasi test yang salah, bukan bug realm**: anggota yang di-expel lebih dulu
ditolak sebagai "not an active member" — test diperbaiki, realm tidak diubah.

### 1b. Post-audit-patch run (7 Des 2026 ~11:10 WIB, commit `1bcf443`)

Patch audit (AUDIT-1..5) + `gno fmt -w` — suite bertambah 5 test baru,
semuanya hijau; `gno lint` bersih:

| Test | Covers |
|---|---|
| `TestAuditExpelledPotCoversDefault` | seized deposits cover the defaulter's contribution — pot stays 4,000 ugnot |
| `TestAuditFinalRoundDefaultRefunds` | final-round recipient default refunds honest members' fresh contributions |
| `TestAuditGetCircleReturnsCopy` | `GetCircle()` returns a deep copy, not stored state |
| `TestAuditRenderEscapesName` | Render escapes Markdown/control characters in names |
| `TestAuditContributionCap` | contribution capped at 1e12 ugnot (no int64 overflow) |

Result: **17/17 PASS** (`ok . 2.27s`, `-v` count 17 × `--- PASS`, 0 fail).
**E2E `gnodev` pasca-patch BELUM diulang** — jalankan sebelum deploy testnet
(DEPLOY.md §3–5); E2E pra-patch ada di §4 di bawah dan tetap valid untuk
kode sebelum patch saja.

## 2. Lint & format — bersih

```bash
cd realm && gno fmt -diff ./...   # no diff (FMT_CLEAN)
gno lint ./...                     # no output
```

## 3. End-to-end di node nyata (`gnodev`) — terakhir 7 Des 2026 (sesi build awal)

`CreateCircle` → 3× `JoinCircle` → 4× `Contribute` → `ClaimPot` membayar
**4,000 ugnot** (render: *"Pots paid so far: 1 (total 4000 ugnot)"*); circle kedua
membuktikan jalur penalti: `Penalize` dini DITOLAK (*"round deadline has not
passed yet"*), setelah deadline defaulter di-expel (deposit 0, defaults 1,
active: no) dan `ClaimPot` membayar **3,000 ugnot**. gnoweb me-render daftar +
detail circle dengan benar.

**Catatan 7 Des 2026 (sesi riset top-3 ini): re-run e2e TIDAK dilakukan.**
Alasannya di §5. Perubahan realm sejak e2e itu hanya: dua view function
read-only (`RoundDeadline`, `BlocksRemaining`), dua baris Render, dan 4 test
baru — tidak ada perubahan pada jalur uang (`CreateCircle`, `JoinCircle`,
`Contribute`, `ClaimPot`, `Penalize`, `TopUpDeposit`, `WithdrawDeposit`
tidak disentuh). Re-run e2e tetap wajib sebelum submit final.

## 4. Frontend web (`web/`) — cek yang sudah dilakukan

- `node --check web/app.js` → **OK** (sintaks JS valid).
- Parser HTML atas `web/index.html` → **tidak ada tag yang tidak tertutup**.
- **TERVALIDASI terhadap gnodev lokal 7 Des 2026 (sesi commit ini)** — dan
  validasi itu menemukan format query RPC di `web/app.js` **SALAH** (3 bug,
  diperbaiki di commit yang sama dengan pembaruan dokumen ini — lihat §6):
  1. path query harus `"vm/qrender"` / `"vm/qeval"` **tanpa** leading slash
     (`"/vm/..."` membuat vm handler node panic `should not happen`);
  2. data qrender harus `"<realm>:<path>"` (`"<realm>:"` home,
     `"<realm>:<id>"` detail) — format `"<realm>\n..."` ditolak node
     (`expected <pkgpath>:<path> syntax in query input data`);
  3. hasil query modul `vm/` ada di `response.ResponseBase.Data` (base64),
     BUKAN `response.value` (selalu `null` di path modul) — dan error ada di
     `ResponseBase.Error`/`Log`, bukan `resp.code`.
  Setelah perbaikan, harness Node yang mengekstrak fungsi `rpcQuery` /
  `parseHomeTable` verbatim dari `web/app.js` dan memanggilnya persis seperti
  halaman (RPC diarahkan ke gnodev lokal) **PASS**: home me-render 2 circle
  (pot 4.000 / 3.000 ugnot), `parseHomeTable` mem-parse 2 baris 8 kolom,
  detail `:2` memuat `Pots paid so far: 1 (total 3000 ugnot)` + baris
  defaulter expelled, `CircleCount()` = `(2 int)`, `RoundDeadline(2)` =
  `(188 int64)`, `BlocksRemaining(2)` = `(0 int64)` (deadline sudah lewat —
  clamp ke 0 benar).
- **BELUM tervalidasi terhadap chain live Onyx**: realm belum di-deploy
  (faucet = blocker manusia, §5 DEPLOY.md). Setelah deploy, buka
  `web/index.html?realm=gno.land/r/<deployer>/tavernpot` dan pastikan daftar
  circle tampil; format query di atas sudah terbukti benar di gnodev lokal,
  jadi yang tersisa hanya membuktikan RPC Onyx merespons sama.
- Tombol "Send via Adena" hanya aktif bila `window.adena` ada; tanpa wallet,
  alur utama adalah copy-command `gnokey` — alur itu tidak butuh wallet dan
  tidak menyimpan key apa pun.

## 5. Blokir: execution-risk check (7 Des 2026, sesi riset top-3)

Saat sesi ini, satu hasil `exec` (listing direktori `_scratch/gno-src/.git`,
termasuk file hooks) gagal execution-risk check runtime. Instruksi yang
diterima: jangan menjalankan / meng-clone / mengekstrak / me-load isi konten
itu, jangan menjalankan perintah git/package-manager di dalamnya, jangan
menyalin/memindahkan file-nya, dan jangan mengarahkan setting/environment
variable ke direktori itu.

Dampak konkret pada tugas ini (STOP, tidak dipaksa):

1. **Re-run `gno test` / `gnodev` e2e dihentikan** — keduanya butuh
   `GNOROOT` mengarah ke `_scratch/gno-src` (direktori yang ter-flag).
   Hasil test §1–§2 di atas diperoleh SEBELUM blokir dan tetap valid.
2. **`git commit` + `git push` ke `feriyansyahlubis/tavern-pot-gnoland`
   TIDAK dilakukan** — perubahan top-3 (realm + test + `web/` + dokumen
   riset) saat ini hanya ada di working tree lokal
   `~/workspace/garapan-rekomendasi/dorahacks/gnome-tavern/build/`.
   Perintah yang tertunda (jalankan dari agen yang tidak terblokir):
   ```bash
   cd ~/workspace/garapan-rekomendasi/dorahacks/gnome-tavern/build
   git add realm/tavernpot.gno realm/tavernpot_test.gno web/ README.md \
     VERIFICATION.md ../leaderboard-top3.md ../top3-dissection.md
   git commit -m "Top-3 review: 4 new tests, deadline view functions, Render polish, static web frontend"
   git push origin main
   ```
   Lalu verifikasi ulang `gno test` + `gno lint` dari checkout yang bersih
   sebelum submit DoraHacks.

`_scratch/` sendiri sudah ada di `.gitignore` repo (tidak ikut ter-commit).
Tidak ada wallet yang diubah, akun yang dibuat, fee yang dibayar, faucet
yang diklaim, atau `.env`/API key yang disentuh dalam sesi ini.

## 6. Verifikasi ulang dari checkout bersih + re-run e2e (7 Des 2026, sesi commit)

Go-ahead user "Gas, lanjut commit + push CMC, Gnome, dan Aevum" membuka blokir
§5. Commit top-3 masuk sebagai `efffd3f` dan ter-push ke
`feriyansyahlubis/tavern-pot-gnoland` (terverifikasi di halaman Commits GitHub).
Catatan: `../leaderboard-top3.md` dan `../top3-dissection.md` berada DI LUAR
repo git ini (direktori induk bukan repo) sehingga tidak bisa di-commit ke
repo ini; keduanya tetap ada di working tree lokal.

Verifikasi dilakukan TANPA menyentuh `_scratch/gno-src` yang ter-flag: toolchain
Gno v1.8.1 bersih diunduh dari GitHub releases + source tarball v1.8.1 ke
`/tmp/gno-clean` (binary `gno`/`gnodev`/`gnokey` + `GNOROOT` dari tarball),
repo di-clone segar ke `/tmp/tavern-clean` (HEAD `efffd3f`, working tree bersih).

- `gno test ./...` dari checkout bersih: **12/12 PASS** (`ok . 12.02s`),
  termasuk 4 test baru (`TestPenalizeGuards`, `TestDoubleClaimAndPostFinish`,
  `TestTopUpGuards`, `TestViewHelpers`).
- `gno fmt -diff ./...` → no diff; `gno lint ./...` → no output (bersih).
- Re-run e2e di `gnodev` lokal (4 key lokal baru, saldo 1.000.000.000 ugnot
  tiap akun via `-add-account`): **semua jalur uang terulang persis seperti
  §3.** Circle 1 "Arisan Warung": create → 3 join → 4 contribute → `ClaimPot`
  membayar **4.000 ugnot** (render: `Pots paid so far: 1 (total 4000 ugnot)`).
  Circle 2 "Penalty Test": `Penalize` dini DITOLAK, setelah deadline (10 blok)
  defaulter di-expel (deposit 0, defaults 1, active: no) dan `ClaimPot`
  membayar **3.000 ugnot**. View function baru: `RoundDeadline(1)` = 137,
  `BlocksRemaining(1)` = 59 → 1 → 0 mengikuti berjalannya blok (clamp benar),
  `PotAmount(1)` = 4000, `CurrentRecipient(1)` = member #2. gnoweb lokal
  (`:8888/r/tavernpot`) me-render daftar + detail dengan benar (HTTP 200).
- Validasi format query RPC `web/` terhadap gnodev lokal: menemukan **3 bug**
  di `web/app.js` (format lama tidak pernah bisa menampilkan apa pun — lihat
  §4), diperbaiki dan divalidasi dengan harness Node (fungsi verbatim dari
  file hasil edit, RPC ke gnodev lokal): **HARNESS PASS** semua cek. Perbaikan
  hanya menyentuh `web/app.js` (realm tidak diubah); `node --check` OK.
- Yang masih tertahan: **deploy ke Onyx + validasi live** — butuh 100 GNOT
  testnet dari faucet (hCaptcha, langkah manusia, DEPLOY.md §2). Tanpa itu
  tidak ada yang bisa di-submit ke DoraHacks; repo + verifikasi lokal sudah
  siap.

## 7. E2E pasca-patch di gnodev lokal (7 Des 2026, commit `a42876a`)

**Hasil: ALL PASS (exit 0).** Metode: skrip `/tmp/tavern-e2e/e2e.sh`
(log `/tmp/tavern-e2e/e2e.log`; skrip + log tidak di-commit — keduanya di
`/tmp` dan akan hilang saat VM restart), gnodev local v1.8.1, 4 kunci lokal
sementara (GNOHOME terpisah di `/tmp`, saldo 1.000.000.000 ugnot tiap akun —
bukan keybase default, bukan kunci deployer). Realm ter-deploy otomatis oleh
gnodev dari direktori realm — `maketx addpkg` TIDAK diperlukan (mengembalikan
"package already exists").

- `gno test ./... -v` diulang di sesi ini: **17/17 PASS** (`ok . 4.38s`–`6.10s`,
  17 × `--- PASS`, 0 fail); `gno fmt -diff` bersih; `gno lint` bersih.
  `node --check web/app.js` OK (web tidak disentuh patch audit).
- **Circle 1 "Arisan Warung"** (1000/1000, round 1200 blok, 4 anggota) —
  siklus penuh 4 ronde: tiap ronde `PotAmount` = 4000, `ClaimPot` membayar
  tepat 4000 ugnot (total kumulatif di Render: 4000/8000/12000/16000),
  `CurrentRecipient` berotasi sesuai urutan join, `RoundDeadline(1)` = 1211.
  Setelah ronde 4 selesai: `WithdrawDeposit` mengembalikan 1000 ugnot ke
  tiap anggota — terbukti dari event transfer 1000 ugnot di log TX_RESULT
  gnodev (saldo mentah tiap akun turun ~4000–4500 karena biaya storage
  100 ugnot/byte per tx — BUKAN bug refund).
- **Circle 2 "Penalty Test"** (1000/1000, round 10 blok) — `Penalize` dini
  DITOLAK (*"round deadline has not passed yet"*); 3/4 kontribusi, 1 default;
  setelah deadline (height 86 > 83) `Penalize` berhasil;
  `BlocksRemaining(2)` = 0 (clamp benar); `ClaimPot` membayar **4000 ugnot**
  — **AUDIT-1 TERKONFIRMASI on-chain** (deposit yang disita menutup
  kontribusi defaulter; pra-patch membayar 3000). Tabel anggota di Render
  menampilkan defaulter: Deposit left 0, Defaults 1, Active false.
- gnoweb lokal (`:8889/r/tavernpot`) me-render kedua circle; detail `:1`/`:2`
  menampilkan total pot yang benar.
- Catatan harness (untuk re-run berikutnya): blok kosong gnodev berjalan jauh
  lebih lambat dari 1 dtk — deadline dilewati dengan mengirim tx dummy
  1 ugnot (tiap tx menaikkan height 2); query `vm/qeval` memakai format data
  `<pkgpath>.<expr>` (bukan newline); `PotAmount` adalah pot NOMINAL
  (anggota aktif × kontribusi) — 4000 sejak aktivasi itu benar, bukan jumlah
  yang sudah terkumpul.
- Yang masih tertahan: **deploy ke Onyx + validasi live** — butuh 100 GNOT
  testnet dari faucet (hCaptcha, langkah manusia, DEPLOY.md §2). Tanpa itu
  tidak ada yang bisa di-submit; repo + verifikasi lokal sudah siap.
