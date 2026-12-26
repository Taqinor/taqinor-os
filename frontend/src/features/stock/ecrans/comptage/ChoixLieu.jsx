import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { todayLocalIso } from '../../../../lib/dateLocale'
import Icone from '../../dessin/Icone'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatLecture, TeteTelephone } from '../../commun/Pieces'
import { heure, lieu } from '../../commun/mots'
import { textesLieu } from './regles'
import useCreation from './useCreation'

/* Avant de compter : le lieu. Un comptage déjà ouvert se reprend, sinon il est créé. */
export default function ChoixLieu({ onComptage }) {
  const lire = useCallback(() => lectures.lieux(), [])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const { creer, envoi, refus, aReprendre, horsLigne } = useCreation()
  const auj = todayLocalIso()

  // `peut_compter` absent : le lieu reste proposé, le serveur tranche.
  const lieux = donnees?.filter((l) => l.peut_compter !== false)

  const choisir = async (l) => {
    const id = l.comptage_en_cours?.id ?? await creer(l)
    if (id) onComptage(id)
  }

  return (
    <div className="st-tc st-tc--choix">
      <TeteTelephone titre="Compter quel lieu ?" retour="/stock/aujourdhui" />
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire} vide={lieux && !lieux.length ? 'Aucun lieu à compter.' : null} />
      {refus && <p className="st-tc__refus" role="alert">{refus}</p>}
      {aReprendre && <Link className="st-bouton st-bouton--contour" to={`/stock/inventaire?comptage=${aReprendre}`}>Reprendre ce comptage</Link>}
      {horsLigne && <p className="st-tc__refus" role="status">Sans réseau : seuls les comptages déjà ouverts se reprennent.</p>}
      {(lieux ?? []).map((l) => {
        const [etat, sous] = textesLieu(l, auj, heure)
        return (
          <button key={l.id} type="button" className="st-tc__lieu" disabled={envoi || (horsLigne && !l.comptage_en_cours)} onClick={() => choisir(l)}>
            <Icone nom={l.est_camionnette ? 'camion' : 'depot'} taille={20} />
            <span><strong>{lieu(l.nom)}</strong><span>{[etat, sous].filter(Boolean).join(' · ')}</span></span>
          </button>
        )
      })}
    </div>
  )
}
