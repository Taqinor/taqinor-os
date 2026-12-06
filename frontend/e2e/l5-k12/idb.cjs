const c = require('./commun.cjs')
;(async () => {
  const { ctx, p } = await c.ouvrir(process.argv[2])
  await p.goto('/visites'); await p.waitForTimeout(4000)
  const out = await p.evaluate(async () => {
    const dbs = indexedDB.databases ? await indexedDB.databases() : []
    const res = {}
    for (const d of dbs) {
      const db = await new Promise((ok, ko) => { const r = indexedDB.open(d.name); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })
      for (const s of db.objectStoreNames) {
        const all = await new Promise((ok) => { const t = db.transaction(s).objectStore(s).getAll(); t.onsuccess = () => ok(t.result); t.onerror = () => ok('ERR') })
        res[d.name + '/' + s] = Array.isArray(all) ? all.map((x) => JSON.stringify(x, (k, v) => (v instanceof Blob ? `Blob(${v.size})` : v)).slice(0, 300)) : all
      }
    }
    return { sw: !!navigator.serviceWorker && !!navigator.serviceWorker.controller, res }
  })
  console.log(JSON.stringify(out, null, 1))
  await ctx.close()
})()
