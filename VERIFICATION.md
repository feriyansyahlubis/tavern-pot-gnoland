# VERIFICATION — Tavern Pot

**Tanggal verifikasi terakhir:** 7 Des 2026 · Gno v1.8.1 · Go 1.23.4
**Commit yang diverifikasi:** `88b560f` + perubahan top-3 (belum di-commit — lihat §5).

## 1. Unit tests — 12/12 PASS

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
- **BELUM tervalidasi terhadap chain live**: format query RPC
  (`/vm/qrender` dengan data `"<realm>\n<render-path>"`, `/vm/qeval` dengan
  data `"<realm>.CircleCount()"`) ditulis mengikuti konvensi Gno yang dipakai
  entri pembanding, tapi belum dibuktikan dengan `curl` ke `gnodev` lokal
  maupun Onyx — validasi itu terblokir (§5). **Wajib divalidasi setelah deploy:**
  buka `web/index.html?realm=gno.land/r/<deployer>/tavernpot` dan pastikan
  daftar circle tampil; bila format query salah, perbaiki `rpcQuery()` di
  `web/app.js` dan catat format yang benar di sini.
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
