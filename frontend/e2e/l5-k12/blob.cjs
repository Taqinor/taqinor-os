const c = require('./commun.cjs')
;(async () => {
  const { ctx, p } = await c.ouvrir('C:/Users/kasri/AppData/Local/Temp/claude/s/303959322912/scratchpad/k12/prof-blob')
  await p.goto('/login'); await p.waitForTimeout(2000)
  console.log('estimate', JSON.stringify(await p.evaluate(async () => navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : 'absent')))
  console.log('persisted', await p.evaluate(async () => navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : 'absent'))
  console.log(await p.evaluate(async () => {
    const db = await new Promise((ok, ko) => { const r = indexedDB.open('k12-blob', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })
    const out = {}
    for (const [n, v] of [['blob', new Blob(['abc'], { type: 'image/png' })], ['file', new File(['abc'], 'a.png', { type: 'image/png' })], ['arraybuffer', new ArrayBuffer(3)]]) {
      out[n] = await new Promise((ok) => { try { const t = db.transaction('s', 'readwrite'); t.objectStore('s').put(v, n); t.oncomplete = () => ok('ok'); t.onerror = () => ok('ERR ' + t.error); t.onabort = () => ok('ABORT ' + t.error) } catch (e) { ok('THROW ' + e) } })
    }
    return out
  }))
  await ctx.close()
})()
