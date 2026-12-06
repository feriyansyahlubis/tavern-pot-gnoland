// Tavern Pot — static web frontend (no build step, no backend, no keys).
//
// Reads live realm state from the Onyx testnet RPC with the public
// ABCI queries every Gno node serves:
//   /vm/qrender  data = "<realm>:<render path>"  -> Render() markdown
//   /vm/qeval    data = "<realm>.<Expr>(...)"     -> value, printed
// and builds exact `gnokey maketx call` commands for the player to run
// (or send via Adena when the extension is present).
//
// Query format, verified against a local gnodev node (Gno v1.8.1,
// 7 Des 2026): the `path` query param is the JSON string "vm/qrender"
// (NO leading slash — "/vm/qrender" makes the node's vm handler panic);
// qrender data uses a COLON ("<realm>:" for home, "<realm>:<id>" for a
// circle), never a newline; and on the vm/ module paths the result sits
// in response.ResponseBase.Data (base64), NOT in response.value (null).
//
// Configure with a query param, e.g.:
//   index.html?realm=gno.land/r/g1abc.../tavernpot
// The default realm below is a placeholder until the realm is deployed
// (see DEPLOY.md); the page says so instead of failing silently.
"use strict";

const DEFAULT_REALM = "gno.land/r/REPLACE-WITH-DEPLOYER-ADDRESS/tavernpot";
const RPC = "https://rpc.onyx.testnets.gno.land:443";
const GNOWEB = "https://latest.testnets.gno.land";

const params = new URLSearchParams(location.search);
const REALM = params.get("realm") || DEFAULT_REALM;
const IS_PLACEHOLDER = REALM.indexOf("REPLACE-WITH") !== -1;

const $ = (id) => document.getElementById(id);

// --- tiny helpers -----------------------------------------------------------

function hexEncode(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    out += str.charCodeAt(i).toString(16).padStart(2, "0");
  }
  return out;
}

function b64ToText(b64) {
  // The RPC returns response.value base64-encoded; it may itself be
  // JSON-quoted ("...") for string results — strip one layer of quotes.
  let text = atob(b64.replace(/\s/g, ""));
  if (text.length >= 2 && text[0] === '"' && text[text.length - 1] === '"') {
    try { text = JSON.parse(text); } catch (e) { /* keep raw */ }
  }
  return text;
}

async function rpcQuery(path, data) {
  const url = RPC + "/abci_query?path=" + encodeURIComponent('"' + path + '"') +
    "&data=0x" + hexEncode(data) + "&prove=false";
  const res = await fetch(url);
  if (!res.ok) throw new Error("RPC HTTP " + res.status);
  const json = await res.json();
  const resp = json.result && json.result.response;
  if (!resp) throw new Error("unexpected RPC response");
  // Module paths (vm/, auth/, bank/) report errors and carry their result
  // in response.ResponseBase, not in the top-level value/code fields
  // (response.value stays null there — see docs/resources/rpc-endpoints.md).
  const base = resp.ResponseBase || {};
  if (base.Error) {
    throw new Error("node error: " + (base.Log || "query failed").split("\n")[0]);
  }
  if (resp.code && resp.code !== 0) {
    throw new Error((resp.log || "query failed") + " (code " + resp.code + ")");
  }
  const value = base.Data || resp.value;
  if (!value) return "";
  return b64ToText(value);
}

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMd(s) {
  let out = escapeHtml(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

// Minimal markdown renderer for exactly what Render() emits:
// #, ##, tables, bullets, paragraphs, inline code/bold/links.
function renderMarkdown(md) {
  const lines = md.split("\n");
  let html = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^#{1,2}\s/.test(line)) {
      const level = line[1] === " " ? 1 : 2;
      html += "<h" + level + ">" + inlineMd(line.replace(/^#{1,2}\s/, "")) + "</h" + level + ">";
      i++;
    } else if (line.indexOf("|") === 0 && i + 1 < lines.length && /^\|[\s:-]+/.test(lines[i + 1])) {
      const headers = line.split("|").slice(1, -1).map((c) => c.trim());
      i += 2;
      html += "<table><thead><tr>" +
        headers.map((h) => "<th>" + inlineMd(h) + "</th>").join("") + "</tr></thead><tbody>";
      while (i < lines.length && lines[i].indexOf("|") === 0) {
        const cells = lines[i].split("|").slice(1, -1).map((c) => c.trim());
        html += "<tr>" + cells.map((c) => "<td>" + inlineMd(c) + "</td>").join("") + "</tr>";
        i++;
      }
      html += "</tbody></table>";
    } else if (/^\s*-\s/.test(line)) {
      html += "<ul>";
      while (i < lines.length && /^\s*-\s/.test(lines[i])) {
        html += "<li>" + inlineMd(lines[i].replace(/^\s*-\s/, "")) + "</li>";
        i++;
      }
      html += "</ul>";
    } else if (line.trim() === "") {
      i++;
    } else {
      html += "<p>" + inlineMd(line) + "</p>";
      i++;
    }
  }
  return html;
}

// Parse the home-page table into circle rows for the overview list.
function parseHomeTable(md) {
  const rows = [];
  for (const line of md.split("\n")) {
    if (line.indexOf("|") !== 0) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 8 || /^\d+$/.test(cells[0]) === false) continue;
    const link = cells[1].match(/\[([^\]]+)\]\(([^)]+)\)/);
    rows.push({
      id: cells[0],
      name: link ? link[1] : cells[1],
      contribution: cells[2],
      members: cells[3],
      round: cells[4],
      pot: cells[5],
      potsPaid: cells[6],
      status: cells[7],
    });
  }
  return rows;
}

// --- loading state ----------------------------------------------------------

async function loadCircles() {
  const statusEl = $("status-text");
  const gnowebUrl = GNOWEB + "/r/" + REALM.replace("gno.land/r/", "");
  $("gnoweb-link").href = gnowebUrl;
  if (IS_PLACEHOLDER) {
    statusEl.textContent = "Not deployed yet — the realm address is still a " +
      "placeholder. Deploy first (see DEPLOY.md), then reopen this page with " +
      "?realm=gno.land/r/<deployer>/tavernpot";
    $("circles").innerHTML = "<p class=\"muted\">Nothing to show until the realm is live on Onyx.</p>";
    return;
  }
  try {
    const home = await rpcQuery("vm/qrender", REALM + ":");
    const rows = parseHomeTable(home);
    if (rows.length === 0) {
      $("circles").innerHTML = "<p class=\"muted\">No circles yet — be the first to start one (see “Play” below).</p>";
    } else {
      let html = "<table><thead><tr><th>ID</th><th>Name</th><th>Contribution</th>" +
        "<th>Members</th><th>Round</th><th>Pot</th><th>Pots paid</th><th>Status</th></tr></thead><tbody>";
      for (const r of rows) {
        html += "<tr class=\"circle-row\" data-id=\"" + escapeHtml(r.id) + "\">" +
          "<td>" + escapeHtml(r.id) + "</td><td>" + escapeHtml(r.name) + "</td>" +
          "<td>" + escapeHtml(r.contribution) + "</td><td>" + escapeHtml(r.members) + "</td>" +
          "<td>" + escapeHtml(r.round) + "</td><td>" + escapeHtml(r.pot) + "</td>" +
          "<td>" + escapeHtml(r.potsPaid) + "</td><td>" + escapeHtml(r.status) + "</td></tr>";
      }
      $("circles").innerHTML = html + "</tbody></table>";
      document.querySelectorAll(".circle-row").forEach((tr) => {
        tr.addEventListener("click", () => showDetail(tr.dataset.id));
      });
    }
    // Best-effort liveness: how many circles exist on-chain.
    try {
      const count = await rpcQuery("vm/qeval", REALM + ".CircleCount()");
      statusEl.textContent = "Live on Onyx testnet (" + REALM + ") — " +
        count.trim() + " circle(s) on-chain.";
    } catch (e) {
      statusEl.textContent = "Live on Onyx testnet (" + REALM + ").";
    }
  } catch (e) {
    statusEl.textContent = "Could not read the realm from the Onyx RPC: " + e.message;
    $("circles").innerHTML = "<p class=\"muted\">Check the realm address (?realm=…) and your connection, " +
      "or open the realm directly on <a href=\"" + gnowebUrl + "\">gnoweb</a>.</p>";
  }
}

async function showDetail(id) {
  const card = $("detail-card");
  card.hidden = false;
  $("detail-title").textContent = "Circle " + id;
  $("detail").innerHTML = "<p class=\"muted\">Loading&hellip;</p>";
  $("circle-id").value = id;
  buildCommand();
  try {
    const md = await rpcQuery("vm/qrender", REALM + ":" + id);
    $("detail").innerHTML = renderMarkdown(md);
  } catch (e) {
    $("detail").innerHTML = "<p class=\"muted\">Could not load circle " + escapeHtml(id) +
      ": " + escapeHtml(e.message) + "</p>";
  }
  card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// --- command builder --------------------------------------------------------

function extraFieldsFor(action) {
  if (action === "CreateCircle") {
    return [
      { id: "f-name", label: "Circle name", type: "text", value: "Arisan Warung" },
      { id: "f-contribution", label: "Contribution per round (ugnot)", type: "number", value: "1000" },
      { id: "f-deposit", label: "Security deposit (ugnot)", type: "number", value: "1000" },
      { id: "f-roundlen", label: "Round length (blocks)", type: "number", value: "1200" },
      { id: "f-maxmembers", label: "Max members (2–12)", type: "number", value: "4" },
    ];
  }
  if (action === "Penalize") {
    return [{ id: "f-member", label: "Defaulter address (g1...)", type: "text", value: "" }];
  }
  if (action === "TopUpDeposit") {
    return [{ id: "f-amount", label: "Top-up amount (ugnot)", type: "number", value: "1000" }];
  }
  return [];
}

function buildCommand() {
  const action = $("action").value;
  const id = $("circle-id").value || "1";
  const fields = {};
  document.querySelectorAll("#extra-fields input").forEach((el) => { fields[el.id] = el.value; });
  let cmd = "gnokey maketx call -pkgpath \"" + REALM + "\" -func \"" + action + "\"";
  let send = "";
  if (action === "CreateCircle") {
    cmd += " -args \"" + (fields["f-name"] || "Arisan Warung") + "\"" +
      " -args " + (fields["f-contribution"] || "1000") +
      " -args " + (fields["f-deposit"] || "1000") +
      " -args " + (fields["f-roundlen"] || "1200") +
      " -args " + (fields["f-maxmembers"] || "4");
    send = (fields["f-deposit"] || "1000") + "ugnot";
  } else if (action === "Penalize") {
    cmd += " -args " + id + " -args \"" + (fields["f-member"] || "g1...") + "\"";
  } else if (action === "TopUpDeposit") {
    cmd += " -args " + id;
    send = (fields["f-amount"] || "1000") + "ugnot";
  } else if (action === "JoinCircle") {
    cmd += " -args " + id;
    send = "DEPOSITugnot";
  } else {
    cmd += " -args " + id;
  }
  if (action === "JoinCircle") {
    cmd += " -send <deposit>ugnot  # exact deposit of the circle — see its detail page";
  } else if (send) {
    cmd += " -send " + send;
  }
  if (action === "Contribute") {
    cmd += "  # -send <contribution>ugnot (exact — see the circle page)";
  }
  cmd += " \\\n  -gas-fee 100000ugnot -gas-wanted 5000000 \\\n  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <your-key-name>";
  $("command").textContent = cmd;
}

function renderExtraFields() {
  const wrap = $("extra-fields");
  wrap.innerHTML = "";
  for (const f of extraFieldsFor($("action").value)) {
    const label = document.createElement("label");
    label.textContent = f.label;
    const input = document.createElement("input");
    input.id = f.id;
    input.type = f.type;
    input.value = f.value;
    input.addEventListener("input", buildCommand);
    label.appendChild(input);
    wrap.appendChild(label);
  }
  buildCommand();
}

// --- Adena (optional, guarded) ----------------------------------------------

function setupAdena() {
  const btn = $("adena-btn");
  const note = $("adena-note");
  if (typeof window.adena === "undefined") return; // no wallet: copy-command flow
  btn.disabled = false;
  note.textContent = "Adena wallet detected — you can send the built call directly. " +
    "The page never sees your keys; Adena signs in the extension.";
  btn.addEventListener("click", async () => {
    const address = $("my-address").value.trim();
    if (!address) {
      note.textContent = "Enter your g1 address first (Adena needs it as the caller).";
      return;
    }
    const action = $("action").value;
    const id = $("circle-id").value || "1";
    const args = [id];
    if (action === "CreateCircle") {
      const v = (i) => document.getElementById(i).value;
      args.length = 0;
      args.push(v("f-name"), v("f-contribution"), v("f-deposit"), v("f-roundlen"), v("f-maxmembers"));
    }
    if (action === "Penalize") args.push(document.getElementById("f-member").value);
    try {
      await window.adena.DoContract({
        messages: [{
          type: "/vm.m_call",
          value: {
            caller: address,
            send: "",
            pkg_path: REALM,
            func: action,
            args: args,
          },
        }],
        gasFee: 100000,
        gasWanted: 5000000,
        memo: "Tavern Pot: " + action,
      });
      note.textContent = "Sent to Adena — approve the transaction in the wallet to broadcast it.";
    } catch (e) {
      note.textContent = "Adena call failed: " + (e && e.message ? e.message : e) +
        " — copy the command above and run it with gnokey instead.";
    }
  });
}

// --- init -------------------------------------------------------------------

$("action").addEventListener("change", renderExtraFields);
$("circle-id").addEventListener("input", buildCommand);
$("copy-btn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("command").textContent);
    $("copy-btn").textContent = "Copied!";
    setTimeout(() => { $("copy-btn").textContent = "Copy command"; }, 1500);
  } catch (e) {
    const range = document.createRange();
    range.selectNode($("command"));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
});

renderExtraFields();
setupAdena();
loadCircles();
