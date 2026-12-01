'use strict';
const http = require('http'), fs = require('fs'), {execFileSync} = require('child_process');
const vaults = [['Personal','/vaults/personal'], ['Bedrijf','/vaults/bedrijf']];
function git(p, args) { return execFileSync('git',['-c',`safe.directory=${p}`,'-C',p,...args],{encoding:'utf8',timeout:8000,env:{...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'},maxBuffer:4*1024*1024}).trim(); }
function getVault([name,p]) {
 try {
  let state={}; try { state=JSON.parse(fs.readFileSync(p+'/.git/vaultsync.json','utf8')); } catch(e) { if(e.code!=='ENOENT') throw e; }
  const branch=git(p,['branch','--show-current']); let ahead=null,behind=null;
  try { const counts=git(p,['rev-list','--left-right','--count',`HEAD...origin/${branch}`]).split(/\s+/).map(Number); [ahead,behind]=counts; } catch (_) {}
  const dirty=git(p,['status','--porcelain=v1','--untracked-files=normal']).split('\n').filter(Boolean).length;
  const files=git(p,['ls-files','--cached','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
  const conflicts=files.filter(f=>/\.conflict-\d{4}-\d{2}-\d{2}(-\d+)?(\.[^./]*)?$/.test(f) && fs.existsSync(p+'/'+f));
  const commits=git(p,['log','-8','--date=iso-strict','--format=%h%x1f%aI%x1f%s']).split('\n').filter(Boolean).map(x=>{let [id,date,...msg]=x.split('\x1f');return {id,date,message:msg.join(' ')};});
  let log=[]; try {log=fs.readFileSync(p+'/.git/vaultsync.log','utf8').trim().split('\n').slice(-8).reverse();} catch(e) {if(e.code!=='ENOENT') throw e;}
  const rebase=fs.existsSync(p+'/.git/rebase-merge')||fs.existsSync(p+'/.git/rebase-apply');
  for (const c of commits) c.files=git(p,['show','--format=','--name-only','--no-renames',c.id]).split('\n').filter(Boolean).slice(0,30);
  return {name,branch,lastPull:state.lastPull||null,lastPush:state.lastPush||null,lastError:state.lastError||null,ahead,behind,dirty,conflicts,rebase,commits,log};
 } catch(e) {return {name,unavailable:true,error:'Status niet beschikbaar; controleer toegang en Git-repository.'};}
}
const page = String.raw`<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Vaultsync · Synchronisatie</title>
  <style>
    :root {
      color-scheme: dark;
      --canvas: #111116;
      --surface: #18181f;
      --subtle: #22222b;
      --line: #32323d;
      --text: #f0eff5;
      --muted: #aaa9b8;
      --accent: #cbbaff;
      --good: #8ddbb5;
      --warn: #f2c583;
      --bad: #ffa4a9;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--canvas); color: var(--text); font: .9375rem/1.5 system-ui, sans-serif; }
    h1, h2, h3, p, dl, dd { margin: 0; }
    h1 { font-size: 2rem; line-height: 1.15; letter-spacing: -.035em; }
    h2 { font-size: 1.25rem; letter-spacing: -.018em; }
    h3 { font-size: .9375rem; }
    button { font: inherit; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    ::selection { background: var(--accent); color: var(--canvas); }
    .wrap { width: min(1120px, calc(100% - 48px)); margin-inline: auto; }
    .topbar { background: var(--surface); border-bottom: 1px solid var(--line); }
    .toolbar { min-height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; padding-block: 10px; }
    .brand { display: flex; align-items: center; gap: 10px; font-size: 1rem; font-weight: 700; letter-spacing: -.02em; }
    .brand::before { content: ''; width: 10px; height: 10px; border: 2px solid var(--accent); border-radius: 2px; transform: rotate(45deg); }
    .tools, .vault-switch { display: flex; align-items: center; gap: 12px; }
    .muted, dt { color: var(--muted); }
    .micro, dt, time { font-size: .8125rem; }
    time, .metrics dd { font-variant-numeric: tabular-nums; }
    .button {
      min-height: 44px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 7px;
      background: var(--surface); color: var(--text); font-size: .875rem; font-weight: 600; cursor: pointer;
    }
    .button:hover { background: var(--subtle); }
    .button[aria-disabled="true"] { color: var(--muted); cursor: wait; }
    .button[aria-pressed="true"] { color: var(--accent); background: #2a233c; border-color: #514266; }
    main.wrap { padding-block: 36px 32px; }
    .intro p { margin-top: 6px; }
    .banner { margin-top: 16px; padding: 10px 12px; border: 1px solid #6c3e48; border-radius: 8px; background: #2a1c24; color: var(--bad); }
    .overview { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 20px; }
    .vault, .activity { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
    .vault { padding: 16px 18px; min-width: 0; overflow-wrap: anywhere; }
    .vault-head, .activity-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px 16px; }
    .identity { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 10px; }
    code, .log-text { font: .8125rem/1.5 ui-monospace, Consolas, monospace; }
    .state { display: inline-flex; gap: 7px; align-items: center; font-size: .8125rem; font-weight: 650; }
    .state::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    .good { color: var(--good); }
    .warn { color: var(--warn); }
    .bad { color: var(--bad); }
    .times, .metrics { display: grid; gap: 8px 12px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
    .times { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .times dd { font-size: .875rem; }
    .metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .metrics dd { font-weight: 650; margin-top: 2px; }
    .notes { margin: 12px 0 0; padding: 0; list-style: none; font-size: .8125rem; }
    .notes li + li { margin-top: 5px; }
    .notes li { white-space: pre-wrap; }
    .activity { margin-top: 24px; overflow-wrap: anywhere; }
    .activity-head { padding: 12px 18px; }
    .vault-switch { gap: 4px; flex-wrap: wrap; }
    .vault-switch .button:not([aria-pressed="true"]) { border-color: transparent; color: var(--muted); }
    .activity-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); border-top: 1px solid var(--line); }
    .activity-grid > section { min-width: 0; padding: 14px 18px 4px; }
    .activity-grid .sync-log { border-left: 1px solid var(--line); }
    .activity-grid .conflict-area { grid-column: 1 / -1; padding-block: 0; border-bottom: 1px solid var(--line); }
    .entries, .paths { margin: 0; padding: 0; list-style: none; }
    .entries { margin-top: 6px; }
    .entries > li + li { border-top: 1px solid var(--line); }
    .entry, .entries summary, .placeholder { padding-block: 9px; }
    summary { cursor: pointer; }
    summary:hover { color: var(--accent); }
    .entries summary { min-height: 44px; }
    .entry-title { font-weight: 550; }
    .entry-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin-top: 2px; color: var(--muted); font-size: .8125rem; }
    .entries summary .entry-meta { padding-left: 1rem; }
    .paths { margin: 0 0 10px 1rem; }
    .paths li + li { margin-top: 3px; }
    .log-text { margin-top: 2px; white-space: pre-wrap; }
    footer { margin-top: 16px; max-width: 80ch; }
    @media (max-width: 700px) {
      .wrap { width: calc(100% - 32px); }
      main.wrap { padding-block: 24px; }
      .overview, .activity-grid { grid-template-columns: minmax(0, 1fr); }
      .activity-grid .sync-log { border-left: 0; border-top: 1px solid var(--line); }
      .toolbar, .tools { flex-wrap: wrap; }
      .toolbar { column-gap: 10px; }
      .tools { gap: 6px 12px; }
    }
    @media (max-width: 360px) {
      .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="wrap toolbar">
      <span class="brand">Vaultsync</span>
      <div class="tools">
        <p id="updated" class="micro muted" role="status">Status ophalen…</p>
        <button id="refresh" class="button" type="button">Vernieuwen</button>
      </div>
    </div>
  </header>
  <main class="wrap">
    <div class="intro">
      <h1>Synchronisatie</h1>
      <p class="muted">Lokale Git-status per vault</p>
    </div>
    <p id="error" class="banner" role="alert" hidden></p>
    <section class="overview" id="overview" aria-label="Vaultstatus" aria-busy="true"></section>
    <section class="activity" id="activity" aria-labelledby="activity-title" hidden>
      <header class="activity-head">
        <h2 id="activity-title">Recente activiteit</h2>
        <div class="vault-switch" id="vault-switch" role="group" aria-label="Vault voor recente activiteit"></div>
      </header>
      <div class="activity-grid" id="entries"></div>
    </section>
    <footer class="micro muted">Vernieuwt elke 30 seconden. Voor en achter vergelijken met de laatst opgehaalde Git-referentie. Een push bevestigt alleen de upload vanaf deze vault.</footer>
  </main>
  <script>
    const esc = value => String(value ?? '—').replace(/[&<>"']/g, char =>
      ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
    const dateFormat = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
    const clockFormat = new Intl.DateTimeFormat('nl-NL', { timeStyle: 'medium' });

    function time(value) {
      const stamp = Date.parse(value);
      if (!Number.isFinite(stamp)) return 'Onbekend';
      return '<time datetime="' + new Date(stamp).toISOString() + '">' + dateFormat.format(stamp) + '</time>';
    }

    function vaultSummary(vault) {
      const identity = '<div class="identity"><h2>' + esc(vault.name) + '</h2>' +
        (vault.branch ? '<code class="muted">' + esc(vault.branch) + '</code>' : '') + '</div>';
      const metrics = [
        ['Gewijzigd', vault.dirty], ['Voor', vault.ahead], ['Achter', vault.behind],
        ['Conflicten', vault.conflicts?.length]
      ];
      if (vault.unavailable) {
        return '<article class="vault"><div class="vault-head">' + identity +
          '<span class="state bad">Niet beschikbaar</span></div><p class="notes muted">' + esc(vault.error) + '</p></article>';
      }

      const notes = [];
      const pull = Date.parse(vault.lastPull);
      if (vault.lastError) notes.push('<span class="bad"><strong>Laatste syncfout</strong> ' + esc(vault.lastError) + '</span>');
      if (vault.rebase) notes.push('Rebase actief');
      if (!Number.isFinite(pull)) notes.push('Laatste pull onbekend');
      else if (Date.now() - pull > 15 * 60 * 1000) notes.push('Laatste pull is ouder dan 15 minuten');
      if (vault.ahead === null || vault.behind === null) notes.push('Remote-referentie onbekend');

      const attention = notes.length || metrics.some(([, value]) => value > 0);
      const state = vault.lastError || vault.conflicts.length ? 'bad' : attention ? 'warn' : 'good';
      const label = vault.lastError || vault.conflicts.length ? 'Probleem' : attention ? 'Aandacht nodig' : 'In orde';
      return '<article class="vault"><div class="vault-head">' + identity +
        '<span class="state ' + state + '">' + label + '</span></div>' +
        '<dl class="times"><div><dt>Laatste pull</dt><dd>' + time(vault.lastPull) +
        '</dd></div><div><dt>Laatste push</dt><dd>' + time(vault.lastPush) + '</dd></div></dl>' +
        '<dl class="metrics">' + metrics.map(([label, value]) =>
          '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' +
        (notes.length ? '<ul class="notes warn"><li>' + notes.join('</li><li>') + '</li></ul>' : '') +
        '</article>';
    }

    function paths(files) {
      return '<ul class="paths"><li><code>' + files.map(esc).join('</code></li><li><code>') + '</code></li></ul>';
    }

    function commitEntry(commit) {
      const count = commit.files.length;
      const title = '<span class="entry-title">' + esc(commit.message) + '</span>';
      const meta = '<span class="entry-meta"><code>' + esc(commit.id) + '</code>' + time(commit.date) +
        (count ? '<span>' + (count === 30 ? 'Eerste 30 bestanden' : count + (count === 1 ? ' bestand' : ' bestanden')) + '</span>' : '') + '</span>';
      if (!count) return '<li class="entry">' + title + meta + '</li>';
      return '<li><details id="commit-' + esc(commit.id) + '"><summary>' + title + meta +
        '</summary>' + paths(commit.files) + '</details></li>';
    }

    function logEntry(line) {
      const [stamp, ...message] = line.split(' ');
      if (!Number.isFinite(Date.parse(stamp))) {
        return '<li class="entry"><p class="log-text">' + esc(line) + '</p></li>';
      }
      return '<li class="entry"><div class="entry-meta">' + time(stamp) +
        '</div><p class="log-text">' + esc(message.join(' ')) + '</p></li>';
    }

    function entries(className, title, items, render, empty) {
      return '<section class="' + className + '"><h3>' + title + '</h3>' +
        (items.length ? '<ul class="entries">' + items.map(render).join('') + '</ul>' :
          '<p class="placeholder micro muted">' + empty + '</p>') + '</section>';
    }

    const overview = document.getElementById('overview');
    const activity = document.getElementById('activity');
    const switcher = document.getElementById('vault-switch');
    const activityEntries = document.getElementById('entries');
    const updated = document.getElementById('updated');
    const error = document.getElementById('error');
    const refresh = document.getElementById('refresh');
    let vaults = [];
    let selected = 0;
    let pending = false;
    let lastActivityMarkup = '';

    function renderActivity() {
      const vault = vaults[selected];
      activity.hidden = !vault;
      if (!vault) return;
      if (switcher.childElementCount !== vaults.length ||
          vaults.some((item, index) => switcher.children[index].textContent !== item.name)) {
        switcher.innerHTML = vaults.map((item, index) =>
          '<button class="button" type="button" data-vault="' + index + '" aria-controls="entries">' +
          esc(item.name) + '</button>').join('');
      }
      Array.from(switcher.children).forEach((button, index) =>
        button.setAttribute('aria-pressed', String(index === selected)));

      const conflicts = vault.conflicts?.length ?
        '<section class="conflict-area"><details id="conflicts"><summary class="entry warn">Conflictbestanden (' + vault.conflicts.length +
        ')</summary>' + paths(vault.conflicts) + '</details></section>' : '';
      const markup = vault.unavailable ?
        '<section><p class="placeholder muted">Activiteit voor deze vault is niet beschikbaar.</p></section>' :
        conflicts + entries('commits', 'Commits', vault.commits, commitEntry, 'Geen commits gevonden.') +
        entries('sync-log', 'Synclog', vault.log.filter(line => line.trim()), logEntry, 'Nog geen sync-activiteit geregistreerd.');

      if (markup === lastActivityMarkup) return;
      const open = Array.from(activityEntries.querySelectorAll('details[open]'), item => item.id);
      const focus = activityEntries.contains(document.activeElement) ? document.activeElement.parentElement.id : '';
      activityEntries.innerHTML = markup;
      lastActivityMarkup = markup;
      for (const detail of activityEntries.querySelectorAll('details')) {
        detail.open = open.includes(detail.id);
        if (detail.id === focus) detail.querySelector('summary').focus();
      }
    }

    switcher.addEventListener('click', event => {
      const button = event.target.closest('button[data-vault]');
      if (!button || selected === Number(button.dataset.vault)) return;
      selected = Number(button.dataset.vault);
      activityEntries.replaceChildren();
      lastActivityMarkup = '';
      renderActivity();
    });

    async function load() {
      if (pending) return;
      pending = true;
      refresh.setAttribute('aria-disabled', 'true');
      try {
        const response = await fetch('/api/status', {cache: 'no-store', signal: AbortSignal.timeout(25000)});
        if (!response.ok) throw new Error('Status request failed');
        const data = await response.json();
        if (!vaults.length) {
          const available = data.vaults.findIndex(vault => !vault.unavailable);
          selected = Math.max(0, available);
        }
        vaults = data.vaults;
        selected = Math.min(selected, Math.max(0, vaults.length - 1));
        overview.innerHTML = vaults.map(vaultSummary).join('');
        renderActivity();
        updated.textContent = 'Bijgewerkt om ' + clockFormat.format(new Date(data.generated));
        error.hidden = true;
      } catch {
        error.textContent = vaults.length
          ? 'Vernieuwen mislukt. Je ziet de laatst opgehaalde gegevens.'
          : 'Dashboardgegevens zijn niet bereikbaar. Probeer opnieuw met Vernieuwen.';
        error.hidden = false;
        if (!vaults.length) updated.textContent = 'Status onbekend';
      } finally {
        overview.setAttribute('aria-busy', 'false');
        refresh.removeAttribute('aria-disabled');
        pending = false;
      }
    }

    refresh.addEventListener('click', load);
    load();
    setInterval(load, 30000);
  </script>
</body>
</html>`;
http.createServer((req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');if(req.method!=='GET'){res.writeHead(405);return res.end();} if(req.url==='/api/status'){res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(JSON.stringify({generated:new Date().toISOString(),vaults:vaults.map(getVault)}));}if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page);}res.writeHead(404);res.end();}).listen(8795,'0.0.0.0');
