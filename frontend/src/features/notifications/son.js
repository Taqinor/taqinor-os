const CLE = 'taqinor.notifications.son'

/* NT-54 — le son de la cloche, application ouverte : l’urgent seulement, et au
   choix de la personne sur cet appareil. */
export function sonActif() {
  try {
    return window.localStorage.getItem(CLE) !== 'non'
  } catch (err) {
    console.warn('sonActif : choix illisible', err)
    return true
  }
}

export function choisirSon(actif) {
  try {
    window.localStorage.setItem(CLE, actif ? 'oui' : 'non')
  } catch (err) {
    console.warn('choisirSon : choix non gardé', err)
  }
}

/* Une ligne remontée par un nouvel événement change de date : elle compte
   comme une arrivée. */
export const cle = (n) => `${n.id}|${n.created_at}`
export const clesDe = (lignes) => new Set(lignes.map(cle))
export const urgentArrive = (lignes, connues) => connues !== null && lignes.some(
  (n) => !n.read && n.severity === 'critique' && !connues.has(cle(n)))

/* Un bip court, sans fichier son. Le navigateur peut le refuser tant que la
   personne n’a rien touché. */
export function sonner() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return
  try {
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45)
    osc.onended = () => ctx.close()
    osc.start()
    osc.stop(ctx.currentTime + 0.45)
  } catch (err) {
    console.warn('sonner : son refusé', err)
  }
}
