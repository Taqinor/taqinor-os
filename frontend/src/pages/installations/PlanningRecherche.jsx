// Planning (PLA4-M1) — une recherche sans résultat dans la période affichée le DIT, et cherche
// le chantier dans toute la liste : posé une autre semaine, on y va d'un geste. Lecture seule.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import installationsApi from '../../api/installationsApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { dateLongue } from './PlanningSemaine.helpers'

const MONTRES = 3
const PAUSE_MS = 300

export default function RechercheAilleurs({ saisie, trouve, periode, dansLaPeriode, annee, onAller }) {
  const [reponse, setReponse] = useState(null)
  const texte = saisie.trim()
  const absent = Boolean(texte) && !trouve
  useEffect(() => {
    if (!absent || texte.length < 2) return undefined
    let vivant = true
    // Filtré par le serveur (`search`), et toutes les pages de la réponse : jamais la première seule.
    const lire = async () => ({ texte, liste: await lireToutesLesPages((p) => installationsApi.getInstallations({ search: texte, annule: 'sans', ...p })) })
    // Une pause : on ne demande pas au serveur chaque lettre tapée.
    const attente = setTimeout(() => {
      lire().catch(() => ({ texte, erreur: true })).then((r) => { if (vivant) setReponse(r) })
    }, PAUSE_MS)
    return () => { vivant = false; clearTimeout(attente) }
  }, [absent, texte])
  if (!absent) return null
  const lue = reponse?.texte === texte ? reponse : null
  const liste = (lue?.liste ?? []).slice(0, MONTRES)
  const reste = (lue?.liste?.length ?? 0) - liste.length
  const quand = (d) => `${dateLongue(d)}${Number(d.slice(0, 4)) === annee ? '' : ` ${d.slice(0, 4)}`}`
  return (
    <div className="pl-placee pl-ailleurs" role="status">
      <span>{`Aucun résultat ${periode} pour « ${texte} ».`}{lue?.erreur ? ' Les autres semaines n’ont pas pu être lues.' : lue && liste.length === 0 ? ' Aucun autre chantier ne correspond.' : ''}</span>
      {liste.map((c) => {
        const date = c.date_pose ?? c.date_pose_prevue
        const nom = c.client_nom || c.reference
        return date && !dansLaPeriode(date)
          ? <button key={c.id} type="button" className="pl-bouton pl-bouton--doux" onClick={() => onAller(date)}>{`${nom} : ${quand(date)}, y aller`}</button>
          : <Link key={c.id} className="pl-lien" to={`/chantiers?id=${c.id}`}>{`${nom} : ${date ? quand(date) : 'pas de date de pose'}, ouvrir la fiche`}</Link>
      })}
      {reste > 0 && <span>{`Et ${reste} ${reste > 1 ? 'autres' : 'autre'} : précisez la recherche.`}</span>}
    </div>
  )
}
