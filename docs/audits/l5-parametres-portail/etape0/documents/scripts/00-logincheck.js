const L = require('./lib');
(async () => {
  for (const r of ['anon_admin','anon_resp','anon_commercial','anon_tech']) {
    const res = await fetch(L.BASE+'/api/django/token/', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username:r, password:L.users[r]})});
    const t = await res.text();
    console.log(r, res.status, res.status>=400 ? t.slice(0,300) : 'ok');
  }
})();
