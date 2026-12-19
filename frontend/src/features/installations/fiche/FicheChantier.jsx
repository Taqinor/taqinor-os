import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import { waHref } from '../../../lib/contactLinks'
import BandeauChantier from '../coque/BandeauChantier'
import FriseEtapes from '../coque/FriseEtapes'
import ProchaineAction from '../coque/ProchaineAction'
import FilChantier from './FilChantier'
import PretAPoser from './PretAPoser'
import ArgentChantier from './ArgentChantier'
import ClientChantier from './ClientChantier'

/* ACHT1200 — fiche chantier v2 (maquette Fiche) rendue DANS le dialogue de
   InstallationDetail, au-dessus de « Tout le détail » (les 7 onglets) : rien
   d'existant ne disparaît. Conteneur seul : il charge `argent` et `fil`, lit
   le détail servi (entete, retard, frise, prochaine_action, pret_a_poser) et
   délègue l'affichage. Une donnée absente reste « à renseigner » côté
   composants ; un 403 sur `argent` (technicien) = le bloc n'est pas rendu. */

// Codes servis branchés sur une commande EXISTANTE de la fiche ; un code non
// branché n'affiche aucun bouton (ProchaineAction).
function tableGestes({ installation, ouvrirOnglet, navigate }) {
  const planning = { libelle: 'Ouvrir le planning', onClick: () => navigate('/planification') }
  const materiel = { libelle: 'Ouvrir le matériel', onClick: () => ouvrirOnglet?.('materiel') }
  const lienWa = waHref(installation.contact_site_telephone, '')
  const whatsapp = lienWa && { libelle: 'Écrire sur WhatsApp', onClick: () => window.open(lienWa, '_blank', 'noopener') }
  return Object.fromEntries(Object.entries({
    ouvrir_planning: planning,
    fixer_date_pose: planning,
    replanifier_prevenir: planning,
    commander_manques: materiel,
    preparer_commande: materiel,
    fixer_reception: { libelle: 'Ouvrir les jalons', onClick: () => ouvrirOnglet?.('jalons') },
    envoyer_rappel_whatsapp: whatsapp,
    donner_nouvelles: whatsapp,
  }).filter(([, g]) => g))
}

export default function FicheChantier({ installation, alertes = null, fermer, ouvrirOnglet }) {
  const navigate = useNavigate()
  const id = installation.id
  const [argent, setArgent] = useState({ etat: 'chargement', data: null })
  const [fil, setFil] = useState(null)
  const [filtre, setFiltre] = useState(null)

  const chargerFil = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getChantierFil(id, 1))
    .then((r) => setFil(r?.data ?? null))
    .catch(() => setFil(null)), [id])

  useEffect(() => {
    let vivant = true
    Promise.resolve().then(() => installationsApi.getChantierArgent(id))
      .then((r) => { if (vivant) setArgent({ etat: 'pret', data: r?.data ?? null }) })
      .catch((e) => { if (vivant) setArgent({ etat: e?.response?.status === 403 ? 'refus' : 'pret', data: null }) })
    chargerFil()
    return () => { vivant = false }
  }, [id, chargerFil])

  const onNoter = (texte) => Promise.resolve()
    .then(() => installationsApi.noter(id, texte)).then(chargerFil)

  // Le retour du bandeau ferme le dialogue (garde « modifications non
  // enregistrées » comprise) au lieu de naviguer sous un dialogue resté ouvert.
  const retour = (e) => {
    if (fermer && e.target.closest?.('.ch-bandeau__retour')) { e.preventDefault(); fermer() }
  }

  const entete = installation.entete
    ?? { client: installation.client_nom || null, ville: installation.site_ville || null }

  // ACHT1205 — pastilles vers l'onglet d'aujourd'hui qui porte le détail ;
  // compteurs lus dans `fil.compteurs` servi, omis s'ils manquent.
  const c = fil?.compteurs
  const pastilles = [
    ['materiel', 'Matériel', c?.materiel ? `${c.materiel.recu}/${c.materiel.total}` : null],
    ['photos', 'Photos', c?.photos ?? null],
    ['documents', 'Documents', c?.documents ?? null],
    ['apercu', 'Plan de pose', null], // CalepinageRetenuCard est dans l'Aperçu
    ['apercu', 'Tout le détail', null],
  ]

  return (
    <div className="ch-fiche" onClickCapture={retour}>
      <BandeauChantier entete={entete} reference={installation.reference ?? null}
        retard={installation.retard ?? null} annule={Boolean(installation.annule)} />
      {alertes}
      <div className="ch-fiche__haut">
        <FriseEtapes statut={installation.statut} frise={installation.frise ?? []}
          annule={Boolean(installation.annule)} complement={installation.equipe_pose?.equipe_nom ?? null} />
        <ProchaineAction action={installation.prochaine_action ?? null}
          gestes={tableGestes({ installation, ouvrirOnglet, navigate })} />
      </div>
      <div className="ch-fiche__bas">
        <div className="ch-fiche__fil">
          <nav className="ch-fiche__pastilles" aria-label="Aller au détail du chantier">
            {pastilles.map(([cle, libelle, compte]) => (
              <button key={libelle} type="button" className="ch-fiche__pastille" onClick={() => ouvrirOnglet?.(cle)}>
                {libelle}{compte != null && <> <span className="ch-fiche__pastille-compte">{compte}</span></>}
              </button>
            ))}
          </nav>
          <FilChantier fil={fil} onNoter={onNoter} filtre={filtre} onFiltre={setFiltre} />
        </div>
        <div className="ch-fiche__colonne">
          <PretAPoser pretAPoser={installation.pret_a_poser ?? null} />
          {argent.etat === 'pret' && <ArgentChantier argent={argent.data} />}
          <ClientChantier installation={installation} />
        </div>
      </div>
    </div>
  )
}
