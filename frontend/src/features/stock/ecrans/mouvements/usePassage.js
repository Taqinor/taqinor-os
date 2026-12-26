/* Le suivi, clé par clé, des envois gardés : gardé → passé | refusé. Le bandeau lit les siennes (`useIssues`) ; une
   liste à l'écran qui date d'avant le passage garde son bouton éteint jusqu'à sa relecture (`usePassage`). */
import { useEffect, useRef, useState } from 'react'
import useEnvois from '../../commun/useEnvois'

const laisserRepondre = () => new Promise((fin) => setTimeout(fin, 300))
const refusDe = (refuses, cle) => refuses.find((r) => r.cle === cle)?.raison

/** Où en sont ces envois (`[{ cle, lieu }]`) : `attend`, `passe`, ou `refus` avec sa raison, qui ne s'oublie pas. */
export function useIssues(suivis = []) {
  const { gardes = [], refuses = [] } = useEnvois()
  const [vus, setVus] = useState(() => new Map())
  const neufs = suivis.filter(({ cle }) => refusDe(refuses, cle) && vus.get(cle) !== refusDe(refuses, cle))
  if (neufs.length) setVus(new Map([...vus, ...neufs.map(({ cle }) => [cle, refusDe(refuses, cle)])]))
  return suivis.map((s) => {
    if (gardes.some((g) => g.cle === s.cle)) return { ...s, etat: 'attend' }
    const raison = refusDe(refuses, s.cle) ?? vus.get(s.cle)
    return { ...s, etat: raison ? 'refus' : 'passe', raison }
  })
}

/** `suivi` : { concerne(garde), occupe, tenues (clés déjà dites par le bandeau), nom?(garde), relire() → vrai si lu,
 *  apres?(garde), passe, refuse }. Seul ce qui concerne la liste montrée compte : changer de chantier change l'état. */
export default function usePassage(suivi) {
  const { gardes = [], refuses = [] } = useEnvois()
  const [vus, setVus] = useState(() => new Map()) // clé → { garde, nom }
  const [issues, setIssues] = useState(() => new Map()) // clé → { raison, lu }
  const enFile = (cle) => gardes.some((g) => g.cle === cle)
  const nouveaux = suivi.occupe ? [] : gardes.filter((g) => suivi.concerne(g) && (!vus.has(g.cle) || issues.has(g.cle)))
  if (nouveaux.length) {
    setVus(new Map([...vus, ...nouveaux.map((g) => [g.cle, { garde: g, nom: suivi.nom?.(g) }])]))
    // Un nouvel envoi efface les « passé » ; un refus, lui, reste.
    setIssues(new Map([...issues].filter(([c, i]) => i.raison && !nouveaux.some((g) => g.cle === c))))
  }
  const sortis = [...vus].filter(([c, v]) => !enFile(c) && suivi.concerne(v.garde))
  const partis = sortis.filter(([c]) => !issues.get(c)?.lu)
  const marque = partis.map(([c]) => c).join(' ')
  const dernier = useRef(null)
  useEffect(() => { dernier.current = { suivi, refuses, partis } })

  const relire = async () => {
    const lot = dernier.current.partis
    const [lu] = await Promise.all([dernier.current.suivi.relire(), laisserRepondre()])
    const { suivi: s, refuses: ranges } = dernier.current
    const issue = ([c]) => [c, { raison: refusDe(ranges, c), lu: Boolean(lu) }]
    if (lu) lot.filter(([c]) => !refusDe(ranges, c)).forEach(([, v]) => s.apres?.(v.garde))
    setIssues((i) => new Map([...i, ...lot.map(issue)]))
  }
  useEffect(() => { if (marque) Promise.resolve().then(relire) }, [marque])

  const dits = sortis.filter(([c]) => issues.has(c) && !suivi.tenues?.has(c))
  const phrases = dits.map(([c, v]) => {
    const { raison, lu } = issues.get(c)
    const phrase = `${raison ? `${suivi.refuse} : ${raison}` : suivi.passe}${lu ? '' : ' La liste n’a pas pu être relue.'}`
    return dits.length > 1 && v.nom ? `${v.nom} : ${phrase}` : phrase
  })
  return {
    bloque: partis.length > 0,
    phrases: [...new Set(phrases)],
    reessayer: partis.some(([c]) => issues.has(c)) ? relire : null,
    /** La personne envoie à nouveau : ce qui a été dit s'efface. */
    oublier: () => setVus((v) => new Map([...v].filter(([c]) => !issues.get(c)?.lu))),
  }
}
