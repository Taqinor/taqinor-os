import { useEffect } from 'react'

/* Au téléphone, la zone de note est SOUS toutes les sections : ce qu'une lecture
   tardive ajoute au-dessus d'elle (cadence, journal, arbre du suivi) la poussait
   hors de l'écran. Tant que la note est à l'écran, on rend au défilement ce que
   le contenu a gagné (ou perdu) au-dessus. Là où le navigateur ancre déjà le
   défilement, l'écart mesuré est nul et rien ne bouge deux fois. Un clic hors du
   rail de droite (la personne déplie une section) arrête le recalage. */
export default function useNoteStable(body, actif, cle) {
  useEffect(() => {
    if (!body || !actif || typeof ResizeObserver === 'undefined') return undefined
    let repere = null
    let arrete = false
    const position = () => {
      const note = body.querySelector('textarea.chatter-note-input')
      if (!note) return null
      const cadre = body.getBoundingClientRect()
      const r = note.getBoundingClientRect()
      return { haut: r.top - cadre.top, visible: r.bottom > cadre.top && r.top < cadre.bottom }
    }
    const noter = () => { repere = position() }
    const recaler = () => {
      const p = position()
      if (!arrete && p && repere?.visible && p.haut !== repere.haut) {
        body.scrollTop += p.haut - repere.haut
      }
      noter()
    }
    const clic = (e) => { if (!e.target.closest('.lw-rail-context')) arrete = true }
    const observateur = new ResizeObserver(recaler)
    Array.from(body.children).forEach((zone) => observateur.observe(zone))
    body.addEventListener('scroll', noter, { passive: true })
    body.addEventListener('click', clic, true)
    return () => {
      observateur.disconnect()
      body.removeEventListener('scroll', noter)
      body.removeEventListener('click', clic, true)
    }
  }, [body, actif, cle])
}
