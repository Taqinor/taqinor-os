import { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import { lectures } from '../commun/api'
import useEnvois from '../commun/useEnvois'
import useLecture from '../commun/useLecture'
import { chiffresDe } from '../commun/mots'
import { EtatEnvoi, EtatLecture } from '../commun/Pieces'
import Magasin from './accueiltelephone/Magasin'
import Technicien from './accueiltelephone/Technicien'
import { AU_MAGASIN, AU_TECHNICIEN } from './aujourdhui/textes'

/* Stock L5 — l'accueil du téléphone (planches TelAccueil et TelAccueilTech). Le dessin suit le droit
   `gerer_le_magasin` SERVI par la lecture, jamais le nom d'un rôle. */
export default function AccueilTelephone() {
  const prenom = useSelector((s) => s.auth.user?.first_name)
  const { donnees, erreur, chargement, relire } = useLecture(lectures.aujourdhui)
  // Un geste gardé vient de partir : les lignes de l'accueil datent d'avant lui, elles sont relues.
  const { aEnvoyer } = useEnvois()
  const avant = useRef(aEnvoyer)
  useEffect(() => {
    if (aEnvoyer < avant.current) relire()
    avant.current = aEnvoyer
  }, [aEnvoyer, relire])
  const gere = donnees?.droits?.gerer_le_magasin
  const Corps = gere ? Magasin : Technicien
  // Le bandeau ne reste que pour une panne que l'accueil ne dit pas à sa place.
  const nonDites = donnees?.sections_en_erreur?.some((s) => !(gere ? AU_MAGASIN : AU_TECHNICIEN).includes(s))
  return (
    <div className="st-at">
      <header className="st-at-tete">
        <h1>{prenom ? `Bonjour ${prenom}` : 'Bonjour'}</h1>
        <EtatEnvoi apres={chiffresDe(donnees?.genere_le)} />
      </header>
      <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />
      {nonDites ? (
        <div className="st-at-partiel" role="alert">
          <p>Une partie des chiffres manque.</p>
          <button type="button" className="st-bouton st-bouton--contour" onClick={relire}>Réessayer</button>
        </div>
      ) : null}
      {donnees ? <Corps donnees={donnees} relire={relire} /> : null}
    </div>
  )
}
