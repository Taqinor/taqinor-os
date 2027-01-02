// Nouvel essai espace (3 essais au plus, un seul compte) pour ne pas déclencher de verrouillage.
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const [u, , p] = fs.readFileSync('C:/dev/taqinor-pile-revue/comptes.txt','utf8').split(/\r?\n/)[0].split('|').map(s => s.trim());
  for (let i = 1; i <= 3; i++) {
    await sleep(180000);
    const r = await fetch('http://127.0.0.1:5260/api/django/token/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) }).catch(e => ({ status: 'ERR ' + e.message, json: async () => ({}) }));
    const j = await r.json().catch(() => ({}));
    console.log(new Date().toISOString(), 'essai', i, u, r.status, j.detail || Object.keys(j).join(','));
    if (r.status === 200) return;
  }
})();
