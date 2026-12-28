// ACAL1347, K3 (lot 93) — la charge du banc, écrite avec chaque mesure de fluidité. `os.loadavg()` rend toujours 0 sous
// Windows : la spec y imprimait « charge 0.00 » sur un poste à 100 %. Là où la charge moyenne n'existe pas, elle est
// calculée sur le temps des processeurs (`os.cpus()`) de la dernière minute, dans la même unité (cœurs occupés).
import * as os from 'node:os'

const MINUTE = 60_000

/** Relève la charge ; rend `() => ({ connue, texte })`. `systeme` et `maintenant` : remplacés dans les tests. */
export function suivreCharge({ systeme = os, maintenant = Date.now, releverToutes = 5_000 } = {}) {
  const coeurs = systeme.cpus().length
  const windows = systeme.platform() === 'win32'
  const releves = []
  const relever = () => {
    const temps = systeme.cpus().map((c) => c.times)
    releves.push({
      a: maintenant(),
      total: temps.reduce((s, t) => s + t.user + t.nice + t.sys + t.idle + t.irq, 0),
      libre: temps.reduce((s, t) => s + t.idle, 0),
    })
    // Le plus ancien relevé gardé a au moins une minute dès qu'il en existe un.
    while (releves.length > 2 && releves[1].a <= maintenant() - MINUTE) releves.shift()
  }
  if (windows) {
    relever()
    if (releverToutes) setInterval(relever, releverToutes).unref()
  }
  const dire = (charge) => ({ connue: true, texte: `banc : charge ${charge.toFixed(2)} sur ${coeurs} cœurs` })
  return () => {
    if (!windows) return dire(systeme.loadavg()[0])
    relever()
    const [debut, fin] = [releves[0], releves.at(-1)]
    const total = fin.total - debut.total
    if (!(total > 0)) return { connue: false, texte: `banc : charge inconnue sur ${coeurs} cœurs` }
    return dire((1 - (fin.libre - debut.libre) / total) * coeurs)
  }
}
