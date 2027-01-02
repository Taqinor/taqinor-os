import { useEffect, useState } from 'react'
import suiviApi from './suiviApi'

/* L5S-137 — ce qui est arrivé depuis la dernière lecture de la file, sans la relire : les demandes, comptées par le
   serveur au retour sur l'onglet ; les rappels promis, à l'heure servie sur leur ligne. Rien ne bouge avant un clic. */
const ATTENTE_MAX = 2 ** 31 - 1

// `prochain` : la première heure promise de la file entière, quand `etapes` n'en est que le début (L5S-227).
export default function useNouveautes({ actif, etapes, instant, prochain = null }) {
  const [vu, setVu] = useState({ instant: null, nouvelles: 0, heure: 0 })
  useEffect(() => {
    if (!actif || !instant) return undefined
    let vivant = true
    let minuterie
    const dire = (lu) => { if (vivant) setVu((v) => ({ nouvelles: 0, ...(v.instant === instant && v), instant, heure: Date.now(), ...lu })) }
    const armer = () => {
      clearTimeout(minuterie)
      const prochaine = Math.min(...[...etapes.map((e) => e.promis_le), prochain].map((le) => Date.parse(le)).filter((t) => t > Date.now()))
      if (Number.isFinite(prochaine)) {
        minuterie = setTimeout(() => { dire(); armer() }, Math.min(prochaine - Date.now() + 20, ATTENTE_MAX))
      }
    }
    const auRetour = () => {
      if (document.visibilityState !== 'visible') return
      dire()
      armer()
      // Une lecture ratée ne dit rien : la prochaine fois qu'on revient, elle repart.
      suiviApi.depuisLaLecture(instant).then(({ data }) => dire({ nouvelles: data?.nouvelles ?? 0 })).catch(() => {})
    }
    armer()
    document.addEventListener('visibilitychange', auRetour)
    return () => {
      vivant = false
      clearTimeout(minuterie)
      document.removeEventListener('visibilitychange', auRetour)
    }
  }, [actif, etapes, instant, prochain])

  // Une file relue repart de zéro : ce qui était dit de la lecture d'avant ne vaut plus.
  if (!actif || !instant || vu.instant !== instant) return { nouvelles: 0, promis: [] }
  const du = (le) => Date.parse(le) > Date.parse(instant) && Date.parse(le) <= vu.heure
  const promis = etapes.filter((e) => (!e.statut || e.statut === 'a_faire') && du(e.promis_le))
  // Dû plus loin que la partie lue : l'heure est servie, pas le nom.
  if (du(prochain) && !promis.some((e) => Date.parse(e.promis_le) === Date.parse(prochain))) promis.push({ promis_le: prochain })
  return { nouvelles: vu.nouvelles, promis }
}
