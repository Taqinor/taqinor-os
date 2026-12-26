import { useCallback, useState } from 'react'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { frenchError } from '../../../../lib/frenchError'
import Icone from '../../dessin/Icone'
import { adresses, lectures } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { EtatLecture, TeteTelephone } from '../../commun/Pieces'
import { heure, lieu } from '../../commun/mots'
import { textesLieu } from './regles'

/* Avant de compter : le lieu. Un comptage déjà ouvert se reprend, sinon il est créé. */
export default function ChoixLieu({ onComptage }) {
  const lire = useCallback(() => lectures.lieux(), [])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const { envoyer } = useEnvois()
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const auj = todayLocalIso()

  const choisir = async (l) => {
    if (l.comptage_en_cours) return onComptage(l.comptage_en_cours.id)
    setEnvoi(true)
    setRefus(null)
    try {
      const rendu = await envoyer({ titre: `Comptage : ${lieu(l.nom)}`, url: adresses.comptages, corps: { emplacement: l.id, intitule: lieu(l.nom) } })
      if (rendu.etat === 'garde') setRefus('Sans réseau : la feuille sera créée au retour du réseau.')
      else onComptage(rendu.donnees.id)
    } catch (e) {
      setRefus(frenchError(e, "Le comptage n'a pas été créé."))
    }
    setEnvoi(false)
  }

  return (
    <div className="st-tc st-tc--choix">
      <TeteTelephone titre="Compter quel lieu ?" retour="/stock" />
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire} vide={donnees && !donnees.length ? 'Aucun lieu à compter.' : null} />
      {refus && <p className="st-tc__refus" role="alert">{refus}</p>}
      {(donnees ?? []).map((l) => {
        const [etat, sous] = textesLieu(l, auj, heure)
        return (
          <button key={l.id} type="button" className="st-tc__lieu" disabled={envoi} onClick={() => choisir(l)}>
            <Icone nom={l.est_camionnette ? 'camion' : 'depot'} taille={20} />
            <span><strong>{lieu(l.nom)}</strong><span>{[etat, sous].filter(Boolean).join(' · ')}</span></span>
          </button>
        )
      })}
    </div>
  )
}
