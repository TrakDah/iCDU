// SPDX-License-Identifier: GPL-3.0-or-later
// The profiles page (/profiles, Sprint 01B M5): which profiles exist, which one is used for the aircraft now, choice and
// approval of community profiles (docs/architecture.md 8.3 and 8.5). All text from the profile files
// is set with textContent (never as HTML): the profiles are data from others.
export const PROFILES_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>iCDU profiles</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; background:#0b0e11; color:#e2e7ec; font:16px/1.4 -apple-system, "Segoe UI", Helvetica, sans-serif; padding:16px max(16px, env(safe-area-inset-left)) 40px; }
  h1 { font-size:22px; margin:0; }
  h2 { font-size:17px; margin:26px 0 8px; color:#b5bcc1; font-weight:600; }
  a, button { font:inherit; }
  /* The app bar at the top as on the CDU page (#prodbar): logo on the left, the gear on the right, active = teal. */
  body { padding-top:calc(86px + env(safe-area-inset-top)); }
  #bar { position:fixed; left:0; right:0; top:0; z-index:5; display:flex; align-items:center; gap:8px; padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:2px solid #34393e; background:#0b0e11; }
  #bar .home { display:block; margin-right:12px; }
  #bar .logo { height:18px; width:auto; display:block; }
  #bar h1 { flex:1; font-size:17px; font-weight:600; margin:0; color:#e2e7ec; }
  #bar .icon { flex-shrink:0; width:52px; height:46px; padding:0; display:grid; place-items:center; }
  #bar .icon:active { transform:translateY(1px); }
  #bar .gear { flex-shrink:0; width:52px; height:46px; display:grid; place-items:center; border-radius:6px;
    color:#87eeee; background:#173c42; border:1px solid #55cacc; }
  button { touch-action:manipulation; cursor:pointer; background:#252b32; border:1px solid #515b63; border-radius:6px; color:#e2e7ec; padding:9px 14px; }
  button.primary { background:#173c42; border-color:#55cacc; color:#c9fbfb; }
  button.danger { background:#3d2a17; border-color:#d39a4c; color:#ffd9a3; }
  button:disabled { opacity:.45; cursor:default; }
  .box { background:#151a1f; border:1px solid #2c343b; border-radius:8px; padding:12px 14px; margin:8px 0; }
  .muted { color:#8d979f; font-size:14px; }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px; }
  .badge { display:inline-block; font-size:12px; font-weight:600; border-radius:4px; padding:1px 6px; margin-left:6px; border:1px solid; vertical-align:2px; }
  .b-official { color:#9ee6a6; border-color:#4f9a58; }
  .b-community { color:#9cc8ff; border-color:#4e78ad; }
  .b-experimental, .b-warn { color:#ffcf7a; border-color:#b58a35; }
  .b-candidate { color:#87eeee; border-color:#4a9a9c; }
  .b-verified { color:#9ee6a6; border-color:#4f9a58; }
  .b-active { color:#0b0e11; background:#87eeee; border-color:#87eeee; }
  .b-match { color:#d2d7db; border-color:#59636b; }
  .err { color:#ffb4a8; }
  code { font-family:ui-monospace, Consolas, monospace; font-size:13px; color:#c9d1d7; word-break:break-all; }
  pre { white-space:pre-wrap; font-family:ui-monospace, Consolas, monospace; font-size:12px; color:#c9d1d7; max-height:260px; overflow:auto; background:#0b0e11; padding:8px; border-radius:6px; }
  dialog { background:#151a1f; color:#e2e7ec; border:1px solid #55cacc; border-radius:10px; max-width:560px; width:calc(100% - 32px); }
  dialog::backdrop { background:#000a; }
  label { display:flex; gap:8px; align-items:center; }
</style>
</head>
<body>

<p id="msg" class="err" role="alert"></p>
<h2>This aircraft</h2>
<div id="aircraft" class="box">Loading…</div>
<h2>Profiles</h2>
<div id="list"></div>
<h2>Experimental profiles</h2>
<div class="box">
  <label><input type="checkbox" id="exp"> Allow experimental community profiles</label>
  <p class="muted">Experimental profiles use commands iCDU does not know. They are off by default; each one still has to be approved before it is used.</p>
</div>
<h2>Problems</h2>
<div id="errors" class="box muted">None</div>
<p class="muted" id="folder"></p>
<dialog id="approve"><h2 style="margin-top:0">Approve community profile</h2><div id="appr"></div>
  <div class="row"><button id="apprNo">Cancel</button><button id="apprYes" class="primary">Approve and use</button></div></dialog>
<nav id="bar" aria-label="iCDU"><a class="home" href="/" aria-label="Back to the CDU" title="Back to the CDU"><svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 685 157" role="img" aria-label="iCDU"><g fill="#FCFCFF"><g fill="#70EDF0"><rect width="49" height="33" rx="3"/><rect y="46" width="49" height="111" rx="3"/></g><path d="M273 56h-50V46c0-6-3-9-10-9h-79c-7 0-10 3-10 10v61c0 7 3 10 10 10h79c7 0 10-3 10-9v-6h50v16c0 23-19 38-42 38H117c-24 0-42-16-42-39V39C75 16 93 0 117 0h114c23 0 42 16 42 39z"/><path fill-rule="evenodd" d="M289 0h139c29 0 51 20 51 46v65c0 26-22 46-51 46H289zM338 38v80h71c13 0 21-8 21-21V59c0-13-8-21-21-21z"/><path d="M493 0h48v108c0 7 4 10 11 10h73c7 0 11-3 11-10V0h49v117c0 24-19 40-43 40H536c-24 0-43-16-43-40z"/></g></svg></a><h1>Aircraft profiles</h1><button id="reload" class="icon" aria-label="Reload profile files" title="Reload profile files"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/></svg></button><a class="gear" href="/" aria-label="Aircraft profiles (open): back to the CDU" title="Back to the CDU" aria-current="page"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><g fill="currentColor"><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(0 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(45 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(90 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(135 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(180 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(225 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(270 12 12)"/><rect x="10.4" y="1.6" width="3.2" height="4.6" rx=".6" transform="rotate(315 12 12)"/></g><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="3.4"/></svg></a></nav>
<script>
(function () {
  var data = null, pending = null, lastJson = '';
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function badge(text, cls) { return el('span', 'badge ' + cls, text); }
  function msg(t) { $('msg').textContent = t || ''; }
  function post(op, body) {
    return fetch('/api/profiles/' + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) msg('Not saved: ' + j.error); else { msg(''); render(j.overview); } })
      .catch(function () { msg('No connection to iCDU'); });
  }
  function load() {
    fetch('/api/profiles').then(function (r) { return r.text(); }).then(function (t) { if (t !== lastJson) { lastJson = t; render(JSON.parse(t)); } }).catch(function () { msg('No connection to iCDU'); });
  }
  var STATE = { active: 'in use', missing: 'profile not found', changed: 'changed since you approved it: approve again',
    unapproved: 'not approved', 'experimental-off': 'experimental profiles are off' };

  function render(d) {
    data = d;
    var a = $('aircraft'); a.textContent = '';
    if (!d.identity) a.appendChild(el('div', 'muted', 'No aircraft loaded.'));
    else {
      a.appendChild(el('div', null, d.identity.title));
      var ids = el('div', 'muted');
      ids.appendChild(el('code', null, (d.identity.simObject || '(no SimObject)') + (d.identity.preset ? '  ' + d.identity.preset : '') + (d.identity.atcModel ? '  ATC ' + d.identity.atcModel : '')));
      a.appendChild(ids);
      var s = el('div'); s.style.marginTop = '8px';
      if (d.assignment) {
        s.textContent = 'Chosen by you: ' + d.assignment.profile + (d.assignment.identity.title ? ' (this livery only)' : ' (all liveries)') + ' — ' + (STATE[d.assignment.state] || d.assignment.state);
        if (d.assignment.state !== 'active') s.className = 'err';
      } else s.textContent = 'Automatic: ' + (d.automatic || 'no profile for this aircraft');
      a.appendChild(s);
      if (d.assignment) {
        var r = el('div', 'row'), b = el('button', null, 'Back to automatic');
        b.onclick = function () { post('unassign', { scope: d.assignment.identity.title ? 'livery' : 'aircraft' }); };
        r.appendChild(b); a.appendChild(r);
      }
    }
    var list = $('list'); list.textContent = '';
    var ps = d.profiles.slice().sort(function (x, y) { return (y.matches > 0) - (x.matches > 0) || (x.source === y.source ? (x.id < y.id ? -1 : 1) : x.source === 'official' ? -1 : 1); });
    ps.forEach(function (p) { list.appendChild(card(p, d)); });
    if (!ps.length) list.appendChild(el('div', 'box muted', 'No profiles loaded.'));
    $('exp').checked = !!d.allowExperimental;
    var e = $('errors'); e.textContent = '';
    if (!d.errors.length) e.textContent = 'None';
    d.errors.forEach(function (x) { e.appendChild(el('div', 'err', x.file + (x.path ? ' ' + x.path : '') + ': ' + x.message)); });
    $('folder').textContent = d.userDir ? 'Your profiles: ' + d.userDir + '\\\\profiles (copy the .template folder to start). Changes are picked up automatically.' : '';
  }

  function card(p, d) {
    var c = el('div', 'box'), h = el('div');
    h.appendChild(el('b', null, p.name || p.id));
    h.appendChild(badge(p.source === 'official' ? 'official' : 'community', p.source === 'official' ? 'b-official' : 'b-community'));
    // Official profiles: how far each aircraft has come (src/profiles/manifest.js). Community: commands iCDU does not know.
    var level = p.source === 'official' ? { verified: 'verified', candidate: 'release candidate', experimental: 'experimental' }[p.status] : p.experimental ? 'experimental' : '';
    if (level) h.appendChild(badge(level, 'b-' + (p.source === 'official' ? p.status : 'experimental')));
    if (p.modifiedOfficial) h.appendChild(badge('modified official', 'b-warn'));
    var cur = d.assignment && d.assignment.state === 'active' ? d.assignment.profile : d.automatic;
    if (d.identity && cur === p.id) h.appendChild(badge('in use', 'b-active'));
    else if (p.matches) h.appendChild(badge('matches this aircraft', 'b-match'));
    c.appendChild(h);
    var info = el('div', 'muted');
    info.appendChild(el('code', null, p.id));
    info.appendChild(document.createTextNode('  folder ' + p.dir + (p.base ? ', based on ' + p.base : '') + (p.override ? ', with your override' : '')));
    c.appendChild(info);
    var n = Object.keys(p.commands).length;
    if (p.namespace || n) c.appendChild(el('div', 'muted', (p.namespace ? 'Namespace ' + p.namespace + (p.knownNamespace ? ' (known)' : ' (unknown)') + ', ' : '') + n + ' commands'));
    p.warnings.forEach(function (w) { c.appendChild(el('div', 'err', w)); });
    var r = el('div', 'row');
    if (n) { var sh = el('button', null, 'Commands'), pre = el('pre'); pre.hidden = true; pre.textContent = list(p); sh.onclick = function () { pre.hidden = !pre.hidden; }; r.appendChild(sh); c.appendChild(r); c.appendChild(pre); r = el('div', 'row'); }
    if (d.identity) {
      var blocked = p.experimental && !d.allowExperimental;
      [['aircraft', 'Use for this aircraft'], ['livery', 'Only this livery']].forEach(function (s) {
        var b = el('button', p.source === 'official' ? null : 'primary', (p.source === 'official' ? '' : 'Approve: ') + s[1]);
        b.disabled = blocked;
        b.onclick = function () { choose(p, s[0]); };
        r.appendChild(b);
      });
      if (blocked) r.appendChild(el('span', 'muted', 'Allow experimental profiles below to use it.'));
    }
    c.appendChild(r);
    return c;
  }
  function list(p) { return Object.keys(p.commands).sort().map(function (k) { return k + '  ' + p.commands[k]; }).join('\\n'); }

  function choose(p, scope) {
    if (p.source === 'official') {
      if (!p.matches && !confirm(p.name + ' is not made for the loaded aircraft. Its keys may do nothing, or something else. Use it anyway?')) return;
      post('assign', { profile: p.id, scope: scope }); return;
    }
    pending = { profile: p.id, scope: scope, fingerprint: p.fingerprint };
    var a = $('appr'); a.textContent = '';
    a.appendChild(el('p', null, 'This profile is not from iCDU. Approve it only if you trust where it came from. It can only press CDU keys with the commands below; if they change, you will be asked again.'));
    [['Name', p.name || p.id], ['Folder', p.dir], ['Based on', p.base || '—'], ['Namespace', (p.namespace || '—') + (p.namespace ? (p.knownNamespace ? ' (known)' : ' (unknown, experimental)') : '')],
     ['Commands', String(Object.keys(p.commands).length)], ['Applies to', scope === 'livery' ? 'this livery only' : 'this aircraft, all liveries']].forEach(function (x) {
      var d = el('div'); d.appendChild(el('span', 'muted', x[0] + ': ')); d.appendChild(el('span', null, x[1])); a.appendChild(d);
    });
    if (!p.matches) a.appendChild(el('div', 'err', 'This profile is not made for the loaded aircraft (its match does not list it). Its commands may do nothing, or something else, in this aircraft.'));
    p.warnings.forEach(function (w) { a.appendChild(el('div', 'err', w)); });
    var pre = el('pre'); pre.textContent = list(p) || '(no own commands: the integration handles the keys)'; a.appendChild(pre);
    $('approve').showModal();
  }
  $('apprNo').onclick = function () { pending = null; $('approve').close(); };
  $('apprYes').onclick = function () { var b = pending; pending = null; $('approve').close(); if (b) post('assign', b); };
  $('exp').onchange = function (e) {
    if (e.target.checked && !confirm('Allow experimental profiles? They use commands iCDU does not know. Each one still needs your approval.')) { e.target.checked = false; return; }
    post('experimental', { on: e.target.checked });
  };
  $('reload').onclick = function () { post('reload'); };
  load();
  setInterval(function () { if (!$('approve').open) load(); }, 3000);
})();
</script>
</body>
</html>
`;
