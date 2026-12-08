// PACO credentials panel for the HTML testers: values come ONLY from the merchant's credentials file
// (customer/credentials.env, or the Node template's .env). Nothing is typed into the page and nothing
// secret is written into the HTML file itself.
//   [Open credentials.env]  pick the file (Chrome/Edge remember it: next time one click on "Reload")
//   [Edit]                  notepad-style editor for the file; Save writes it back (Chrome/Edge) or downloads it
//   [Generate my key pairs] inside the editor: two RSA-4096 pairs for JOSE; private keys go into the file,
//                           public keys are shown to upload to the PACO Portal
// Needs PacoJose (paco-jose-browser.js) for key generation and key checks.
const PacoCreds = (() => {
  const TEMPLATE = `# PACO credentials (UAT). Keep this file private: never share, commit or upload it.
PACO_ENV=UAT
PACO_API_KEY=
PACO_OFFICE_ID=
PACO_CURRENCY=THB

# JOSE. PACO's key ID and public keys: leave empty in UAT, this page uses PACO's public UAT keys
# from the Dev Zone Integration page (2C2P-JOSE-Key-UAT.zip). Production keys: from 2C2P.
PACO_KEY_ID=
PACO_ENCRYPTION_PUBLIC_KEY=
PACO_SIGNING_PUBLIC_KEY=
# Your private keys for UAT tests (one line, Base64 or PEM with \\n). Production keys stay on your server only.
MERCHANT_SIGNING_PRIVATE_KEY=
MERCHANT_ENCRYPTION_PRIVATE_KEY=

# true = plain JSON in UAT; false = JOSE (HTTP 415 with plain JSON means your UAT account needs JOSE). Production: always JOSE.
PACO_UAT_PLAIN_JSON=true
`;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const canPick = typeof window !== 'undefined' && 'showOpenFilePicker' in window;

  function parseEnv(text) {
    const env = {}; const lines = String(text).split(/\r?\n/);
    let last = null;
    for (let i = 0; i < lines.length; i++) {
      // A key pasted as several lines of Base64 (no quotes, no PEM header): join the lines to the key above.
      // Base64 has no "_" and "=" only at the very end, so these lines can't be mistaken for NAME=value lines.
      const line = lines[i].trim();
      if (last && /^[A-Za-z0-9+/]+={0,2}$/.test(line) && (/^[A-Za-z0-9+/]{40,}$/.test(env[last]) || (env[last] === '' && line.length >= 40))) { env[last] += line; continue; }
      const m = lines[i].match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/); if (!m) { last = null; continue; }
      let v = m[2];
      if (/^"/.test(v) && !/^".*"$/.test(v)) { while (++i < lines.length) { v += '\n' + lines[i]; if (/"\s*$/.test(lines[i])) break; } }
      else if (/^-----BEGIN [A-Z ]+-----$/.test(v)) { while (++i < lines.length) { v += '\n' + lines[i].trim(); if (/^-----END /.test(lines[i].trim())) break; } } // PEM pasted over several lines
      env[m[1]] = v.replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/\\n/g, '\n').trim();
      last = m[1];
    }
    return env;
  }
  function setLine(text, name, value) {
    const re = new RegExp(`^\\s*${name}\\s*=.*$`, 'm');
    return re.test(text) ? text.replace(re, `${name}=${value}`) : text.replace(/\s*$/, '\n') + `${name}=${value}\n`;
  }

  // remember the picked file between visits (Chrome/Edge): IndexedDB holds the file handle, never its contents
  const idb = (mode, fn) => new Promise((res) => {
    try {
      const r = indexedDB.open('paco-creds', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('h');
      r.onsuccess = () => { try { const tx = r.result.transaction('h', mode); const q = fn(tx.objectStore('h')); tx.oncomplete = () => res(q?.result); tx.onerror = () => res(null); } catch { res(null); } };
      r.onerror = () => res(null);
    } catch { res(null); }
  });

  function mount(root, { onChange }) {
    let handle = null, name = '', text = '', env = {}, reveal = false;
    root.innerHTML = `
      <div class="row" style="margin-top:0">
        <button class="small" type="button" data-c="open">📂 Open credentials.env</button>
        <button class="small hidden" type="button" data-c="reload">↻ Reload</button>
        <button class="small" type="button" data-c="edit">✎ Edit</button>
        <span class="hint" data-c="file">No file loaded yet.</span>
      </div>
      <div data-c="table" style="margin-top:10px"></div>
      <input type="file" accept=".env,text/plain" class="hidden" data-c="input">
      <dialog data-c="dlg" style="width:min(760px,94vw);border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);padding:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b data-c="dlgTitle">credentials.env</b>
          <span><button class="small" type="button" data-c="gen">🔑 Generate my 2 key pairs</button></span></div>
        <p class="hint" style="margin:6px 0">One setting per line: <code>NAME=value</code>. Private keys on one line (Base64, or PEM with <code>\\n</code>).</p>
        <textarea data-c="editor" spellcheck="false" style="min-height:340px;width:100%"></textarea>
        <div data-c="genOut" class="hidden" style="margin-top:8px">
          <p class="hint" style="margin:0 0 4px"><b>Upload these two public keys to the PACO Portal (UAT).</b> Their private keys were put into the file above: press Save.</p>
          <label>Your signing public key (Base64)</label><textarea readonly data-c="pubSig" style="min-height:60px"></textarea>
          <label style="margin-top:6px">Your encryption public key (Base64)</label><textarea readonly data-c="pubEnc" style="min-height:60px"></textarea>
        </div>
        <div class="row"><button class="primary" type="button" data-c="save" style="padding:9px 16px">Save</button>
          <button class="small" type="button" data-c="cancel">Close</button><span class="hint" data-c="saveNote"></span></div>
      </dialog>`;
    const q = (k) => root.querySelector(`[data-c="${k}"]`);

    function show() {
      const k = env.PACO_API_KEY || '', o = env.PACO_OFFICE_ID || '';
      const mask = (v) => !v ? '<span style="color:var(--err)">missing</span>' : reveal ? `<code>${esc(v)}</code>` : `<code>${'•'.repeat(Math.max(0, v.length - 4))}${esc(v.slice(-4))}</code>`;
      const has = (v) => v ? '✓' : '<span style="color:var(--err)">missing</span>';
      const keyNote = k && !/^[0-9a-fA-F]{32}$/.test(k) ? ' <span style="color:var(--warn)">⚠ not 32 hex characters: check it</span>' : '';
      q('table').innerHTML = !name ? '' : `
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0;width:44%">Environment</td><td>${esc(env.PACO_ENV || 'UAT')}</td></tr>
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0">API key</td><td>${mask(k)}${keyNote} <button class="small" type="button" data-c="eye" style="padding:1px 8px">${reveal ? 'Hide' : 'Show'}</button></td></tr>
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0">Office ID</td><td>${mask(o)}</td></tr>
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0">PACO key ID (kid)</td><td>${env.PACO_KEY_ID ? `<code>${esc(env.PACO_KEY_ID)}</code>` : has('')}</td></tr>
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0">PACO public keys (encryption · signing)</td><td>${has(env.PACO_ENCRYPTION_PUBLIC_KEY)} · ${has(env.PACO_SIGNING_PUBLIC_KEY)}${env.__builtin?.includes('PACO_ENCRYPTION_PUBLIC_KEY') ? ' <span class="hint">(built-in UAT keys from Dev Zone)</span>' : ''}</td></tr>
          <tr><td style="color:var(--muted);padding:3px 8px 3px 0">Your private keys (signing · encryption)</td><td>${has(env.MERCHANT_SIGNING_PRIVATE_KEY)} · ${has(env.MERCHANT_ENCRYPTION_PRIVATE_KEY)}</td></tr>
        </table>`;
      const eye = q('eye'); if (eye) eye.onclick = () => { reveal = !reveal; show(); };
      q('file').textContent = name ? `Loaded: ${name}${handle ? '' : ' (read-only copy: Save downloads a new file)'}` : 'No file loaded yet.';
    }
    // UAT: PACO's public keys and key ID are published on Dev Zone, so they are built in when the file leaves them empty
  function withDefaults(e) {
    e.__builtin = [];
    if ((e.PACO_ENV || 'UAT').toUpperCase() !== 'UAT') return e;
    const d = PacoJose.UAT_PACO_KEYS;
    for (const [k, v] of [['PACO_KEY_ID', d.kid], ['PACO_ENCRYPTION_PUBLIC_KEY', d.encryption], ['PACO_SIGNING_PUBLIC_KEY', d.signing]]) if (!e[k]) { e[k] = v; e.__builtin.push(k); }
    return e;
  }
  function apply(newText, newName) { text = newText; name = newName; env = withDefaults(parseEnv(text)); show(); onChange(env, name); }

    async function openFile() {
      if (canPick) {
        try {
          [handle] = await window.showOpenFilePicker({ types: [{ description: 'credentials.env', accept: { 'text/plain': ['.env', '.txt'] } }], excludeAcceptAllOption: false });
          await idb('readwrite', (s) => s.put(handle, 'file'));
          apply(await (await handle.getFile()).text(), handle.name);
        } catch (e) { if (e.name !== 'AbortError') q('file').textContent = '✗ ' + e.message; }
      } else q('input').click();
    }
    q('input').onchange = async (e) => { const f = e.target.files[0]; if (f) { handle = null; apply(await f.text(), f.name); } e.target.value = ''; };
    q('open').onclick = openFile;
    q('reload').onclick = async () => {
      try {
        if ((await handle.queryPermission({ mode: 'read' })) !== 'granted' && (await handle.requestPermission({ mode: 'read' })) !== 'granted') return;
        apply(await (await handle.getFile()).text(), handle.name);
      } catch (e) { q('file').textContent = '✗ ' + e.message + ' Use Open instead.'; }
    };
    q('edit').onclick = () => {
      q('editor').value = name ? text : TEMPLATE; q('dlgTitle').textContent = name || 'credentials.env (new)';
      q('genOut').classList.add('hidden'); q('saveNote').textContent = ''; q('dlg').showModal();
    };
    q('cancel').onclick = () => q('dlg').close();
    q('gen').onclick = async () => {
      const cur = parseEnv(q('editor').value);
      if ((cur.MERCHANT_SIGNING_PRIVATE_KEY || cur.MERCHANT_ENCRYPTION_PRIVATE_KEY) && !confirm('Replace the private keys already in the file? Only do this if the old public keys are not in use.')) return;
      q('saveNote').textContent = 'Generating two RSA-4096 key pairs… (a few seconds)';
      const s = await PacoJose.generateKeyPair(), en = await PacoJose.generateKeyPair();
      const oneLine = (pem) => pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
      let t = q('editor').value;
      t = setLine(t, 'MERCHANT_SIGNING_PRIVATE_KEY', oneLine(s.privatePem));
      t = setLine(t, 'MERCHANT_ENCRYPTION_PRIVATE_KEY', oneLine(en.privatePem));
      q('editor').value = t; q('pubSig').value = s.publicBase64; q('pubEnc').value = en.publicBase64;
      q('genOut').classList.remove('hidden'); q('saveNote').textContent = 'Keys added to the file. Press Save.';
    };
    q('save').onclick = async () => {
      const t = q('editor').value;
      try {
        if (!handle && canPick) handle = await window.showSaveFilePicker({ suggestedName: 'credentials.env', types: [{ description: 'credentials.env', accept: { 'text/plain': ['.env'] } }] });
        if (handle) {
          if ((await handle.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('No permission to write the file.');
          const w = await handle.createWritable(); await w.write(t); await w.close();
          await idb('readwrite', (s) => s.put(handle, 'file'));
          apply(t, handle.name); q('saveNote').textContent = 'Saved ✓'; setTimeout(() => q('dlg').close(), 600);
        } else {
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = 'credentials.env'; a.click(); URL.revokeObjectURL(a.href);
          apply(t, 'credentials.env (downloaded)');
          q('saveNote').textContent = 'Downloaded. Move it to paco-integration/customer/credentials.env (replace the old one).';
        }
      } catch (e) { if (e.name !== 'AbortError') q('saveNote').textContent = '✗ ' + e.message; }
    };
    // a file picked on an earlier visit: one click on Reload (the browser asks permission again)
    if (canPick) idb('readonly', (s) => s.get('file')).then((h) => { if (h) { handle = h; q('reload').classList.remove('hidden'); q('reload').textContent = `↻ Reload ${h.name}`; } });
    show();
    return { loadText: (t, n = 'credentials.env') => { handle = null; apply(t, n); }, env: () => env };
  }
  return { mount, parseEnv, setLine, TEMPLATE };
})();
