const fs = require('fs');
(async () => {
  for (const l of fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt','utf8').split(/\r?\n/)) {
    const [u, role, p] = l.split('|').map(s => (s||'').trim());
    if (!['anon_resp','anon_commercial','anon_tech'].includes(u)) continue;
    const r = await fetch('http://127.0.0.1:5260/api/django/token/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
    const j = await r.json().catch(() => ({}));
    console.log(u, role, r.status, j.detail || Object.keys(j).join(','));
  }
})();
