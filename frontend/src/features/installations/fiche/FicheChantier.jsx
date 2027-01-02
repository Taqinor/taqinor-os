import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import installationsApi from '../../../api/installationsApi'
import recordsApi from '../../../api/recordsApi'
import BoutonTachesIci from '../../taches/presence/BoutonTachesIci'
import TachesPresence from '../../taches/presence/TachesPresence'
import BandeauChantier from '../coque/BandeauChantier'
import RailChantiers from '../coque/RailChantiers'
import { useCoqueChantiers } from '../coque/contexteCoque'
import FriseEtapes from '../coque/FriseEtapes'
import ProchaineAction from '../coque/ProchaineAction'
import FilChantier from './FilChantier'
import PretAPoser from './PretAPoser'
import ArgentChantier from './ArgentChantier'
import ClientChantier from './ClientChantier'
import GesteClient from './GesteClient'
import ApercuClient from './ApercuClient'
import PhotosDuClient from './PhotosDuClient'
import ProchaineNouvelle from './ProchaineNouvelle'
import { dateCourte, dateLongue } from './dates'
import useConfirmationPose from './useConfirmationPose'
import useRappelPose from './useRappelPose'
import usePoseADeplacer from './usePoseADeplacer'
import { detailAvecMessage } from './messageClient'
import { journeeAFaire } from './journeeAFaire'
import ReplanifierTelephone from './ReplanifierTelephone'
import { useHasPermission } from '../../../hooks/useHasPermission'
import { cheminPlanning } from '../cheminPlanning'
import usePeutOuvrirPlanning from './usePeutOuvrirPlanning'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { todayLocalIso } from '../../../lib/dateLocale'
import { MessageCircle } from 'lucide-react'
import usePeutLireVentes from '../usePeutLireVentes'
import { canonicalStatus } from '../statuses'
import { ecritureOuverte } from '../ecritures'
import { EtatCarte } from '../../../pages/installations/views/KanbanView'
import { GestePlanifier } from '../../../pages/installations/PlanificationPage'

/* ACHT1200 — fiche chantier v2 (maquette Fiche) rendue DANS le dialogue de
   InstallationDetail, au-dessus de « Tout le détail » (les 7 onglets) : rien
   d'existant ne disparaît. Conteneur seul : il charge `argent` et `fil`, lit
   le détail servi (entete, retard, frise, prochaine_action, pret_a_poser) et
   délègue l'affichage. Une donnée absente reste « à renseigner » côté
   composants ; un 403 sur `argent` (technicien) = le bloc n'est pas rendu. */

// Codes servis branchés sur une commande EXISTANTE de la fiche ; un code non
// branché n'affiche aucun bouton (ProchaineAction).
// Un chantier fini n'a plus de prochaine action : le bloc dit qu'il l'est.
const finDuChantier = (inst) => {
  if (inst.annule) return 'Chantier annulé'
  if (canonicalStatus(inst.statut) !== 'cloture') return null
  // Clôturé avec un reste dû : l'état servi le dit (« Clôturé, 4 800 DH dus »), jamais « rien à faire ».
  const etat = inst.etat_fiche ?? inst.etat_carte
  return etat?.niveau === 'a_surveiller' && etat.libelle ? etat.libelle : 'Chantier clôturé'
}
const RAPPELS = ['confirmer_pose', 'envoyer_rappel_whatsapp']
const GESTES_CONTACT = [...RAPPELS, 'donner_nouvelles']

function tableGestes({ action, installation, ouvrirOnglet, navigate, peutLireVentes, peutPlanning, rappeler, contact }) {
  // C2 — acompte / étape à facturer : la vente du devis lié (même lien que
  // « Voir le devis » du détail), pour qui lit les ventes seulement.
  const vente = peutLireVentes && installation.devis
    && { libelle: 'Ouvrir la vente', onClick: () => navigate(`/ventes/devis?devis=${installation.devis}`) }
  const planning = peutPlanning && { libelle: 'Ouvrir le planning', onClick: () => navigate(cheminPlanning(action?.jour, installation.id)) }
  const materiel = { libelle: 'Ouvrir le matériel', onClick: () => ouvrirOnglet?.('materiel') }
  // Ouvert par la garde servie (`client_site.peut_appeler`), jamais par le numéro seul.
  const whatsapp = contact?.whatsapp && { libelle: 'Écrire sur WhatsApp', onClick: contact.whatsapp }
  // Maquette : « Confirmer la pose avec M. Bennani », bouton « Envoyer le rappel par WhatsApp ».
  // Sans le droit d'obtenir ce lien (`ecritures.lien_whatsapp`), pas de bouton : la phrase d'état dit qui agit.
  const rappel = ecritureOuverte(installation, 'lien_whatsapp') && !contact?.refus && { libelle: 'Envoyer le rappel par WhatsApp', onClick: rappeler, icone: <MessageCircle aria-hidden="true" /> }
  return Object.fromEntries(Object.entries({
    ouvrir_planning: planning,
    fixer_date_pose: planning,
    replanifier_prevenir: planning,
    commander_manques: materiel,
    envoyer_commande: materiel,
    preparer_commande: materiel,
    fixer_reception: { libelle: 'Ouvrir les jalons', onClick: () => ouvrirOnglet?.('jalons') },
    confirmer_pose: rappel,
    envoyer_rappel_whatsapp: rappel,
    donner_nouvelles: whatsapp,
    renseigner_dossier: { libelle: 'Ouvrir le dossier réseau', onClick: () => ouvrirOnglet?.('dossier') },
    demander_acompte: vente,
    facturer_etape: vente,
  }).filter(([, g]) => g))
}

// ACHT1205 — pastille du fil → onglet d'aujourd'hui qui porte le détail.
// « plan » est transmis tel quel : le détail ouvre l'Aperçu ET défile jusqu'à
// l'encart du plan de pose (CalepinageRetenuCard), focus posé dessus.
const ONGLET_DE_LA_PASTILLE = {
  materiel: 'materiel', photos: 'photos', documents: 'documents', plan: 'plan', detail: 'apercu',
}

export default function FicheChantier({ installation, alertes = null, fermer, retourVers, ouvrirOnglet, rafraichir, gestesRares = [], chargement = false, onSaisie, contact = null, versionPhotos = 0 }) {
  const navigate = useNavigate()
  const peutLireVentes = usePeutLireVentes()
  const peutPlanning = usePeutOuvrirPlanning(installation)
  const coque = useCoqueChantiers()
  const id = installation.id
  const [argent, setArgent] = useState({ etat: 'chargement', data: null })
  const [fil, setFil] = useState(null)
  const [etatFil, setEtatFil] = useState('chargement')
  const [apercu, setApercu] = useState(false)
  const [redate, setRedate] = useState(false)
  const isMobile = useIsMobile()
  const [gerer, intervenir] = [useHasPermission('installation_gerer'), useHasPermission('intervention_gerer')]

  const chargerFil = useCallback(() => Promise.resolve()
    .then(() => installationsApi.getChantierFil(id, 1))
    .then((r) => { if (!r?.data) throw new Error('fil vide'); setFil(r.data); setEtatFil('pret') })
    // En panne : le fil déjà lu reste affiché, l'erreur est dite avec « Réessayer ».
    .catch(() => setEtatFil('erreur')), [id])
  const reessayerFil = () => { setEtatFil('chargement'); chargerFil() }

  useEffect(() => {
    let vivant = true
    // Rejeu 4 R7 — sans le droit de lire les ventes, le serveur répond 403 : on n'appelle pas.
    if (peutLireVentes) Promise.resolve().then(() => installationsApi.getChantierArgent(id))
      .then((r) => { if (vivant) setArgent({ etat: 'pret', data: r?.data ?? null }) })
      .catch((e) => { if (vivant) setArgent({ etat: e?.response?.status === 403 ? 'refus' : 'pret', data: null }) })
    chargerFil()
    return () => { vivant = false }
  }, [id, chargerFil, peutLireVentes])
  // Photo ajoutée ou retirée depuis l'onglet : la pastille « Photos N » et le fil se relisent.
  useEffect(() => { if (versionPhotos) chargerFil() }, [versionPhotos, chargerFil])

  // « Voir les N entrées plus anciennes » : page suivante du fil (clé `suite`),
  // ajoutée sous les entrées déjà là (une entrée déjà reçue n'est pas doublée).
  const voirPlus = (page) => Promise.resolve()
    .then(() => installationsApi.getChantierFil(id, page))
    .then((r) => {
      const suite = r?.data
      if (!suite) return
      setFil((avant) => {
        if (!avant) return suite
        const deja = new Set((avant.entrees || []).map((e) => e.id))
        return {
          ...avant,
          entrees: [...(avant.entrees || []), ...(suite.entrees || []).filter((e) => !deja.has(e.id))],
          suite: suite.suite,
          page: suite.page ?? page,
        }
      })
    })

  const onNoter = (texte) => Promise.resolve()
    .then(() => installationsApi.noter(id, texte)).then(chargerFil)
  // Dépôt sur la zone de note : pièces jointes du chantier (même flux que la
  // galerie : records/attachments), puis relecture du fil.
  const onDeposer = (fichiers) => Promise.all(fichiers.map((f) => recordsApi
    .uploadAttachment('installations.installation', id, f))).then(chargerFil)
  // « à facturer » mène à la vente du devis lié (même lien que la prochaine action).
  const facturer = installation.devis
    ? { href: `/ventes/devis?devis=${installation.devis}`, onClick: () => navigate(`/ventes/devis?devis=${installation.devis}`) }
    : null

  // Le retour du bandeau ferme le dialogue (garde « modifications non
  // enregistrées » comprise) au lieu de naviguer sous un dialogue resté ouvert.
  const retour = (e) => {
    if (fermer && e.target.closest?.('.ch-bandeau__retour')) { e.preventDefault(); fermer() }
  }

  // « pose le mercredi 23 décembre, Équipe Hamza » : date et équipe SERVIES
  // (equipe_pose) ; une donnée absente n'est simplement pas dite.
  // Sans `equipe_pose` (fiche minimale), la date vient du champ existant
  // `date_pose_prevue` (« Pose prévue le » du détail).
  const pose = installation.equipe_pose
  const jourPose = chargement ? null : (dateLongue(pose?.date_debut) || dateLongue(installation.date_pose_prevue))
  const equipe = pose?.equipe_nom || null
  // Détail illisible : l'état de la ligne de liste (`etat_carte`), jamais « À l'heure » par défaut.
  const etatServi = installation.etat_fiche ?? installation.etat_carte
  // La coche change aussi la prochaine action servie : la fiche est relue avec le fil.
  // T1 — la confirmation se lit comme la fiche (technicien affecté compris) : même
  // compte « N sur M » pour tous ; la coche reste au bureau (`peut_confirmer` servi).
  // La relecture des photos reste un geste du bureau.
  const bureau = !chargement && installation.peut_modifier !== false
  // T6-2 — le serveur nomme le manque sans geste : pour qui peut l'écrire, un bouton mène au champ.
  const servie = installation.prochaine_action ?? null
  const actionServie = servie?.cle === 'dossier_82_21' && !servie.geste && bureau && gerer
    ? { ...servie, geste: 'renseigner_dossier' } : servie
  // FID6-3 — pose à déplacer (dite par Aujourd'hui) : le rappel de la date n'est pas offert.
  const deplacer = usePoseADeplacer({ id, actif: !chargement && servie?.cle === 'confirmer_pose' && RAPPELS.includes(servie.geste) })
  const action = deplacer.action ?? (actionServie && { ...actionServie, detail: detailAvecMessage(actionServie.detail, fil) })
  const rappel = useRappelPose({ installation, date: pose?.date_debut || installation.date_pose_prevue })
  const confirmationPose = useConfirmationPose({ id, jourPose, actif: !chargement && installation.peut_lire_confirmation === true, onFait: () => { chargerFil(); rafraichir?.() } })
  // Pose commencée (servi) : son premier jour et « jour 2 sur 4 », jamais la prochaine journée comme date de pose.
  const commencee = Boolean(pose?.commencee && pose.date_debut)
  const journee = journeeAFaire(installation.interventions)
  const aVenir = journee?.date_prevue ?? ''
  const rangDuJour = commencee && pose.jour?.n && pose.jour?.total ? ` · jour ${pose.jour.n} sur ${pose.jour.total}` : null
  const complement = jourPose || equipe ? (
    <>{jourPose ? <>{commencee ? 'pose depuis le ' : 'pose le '}<strong>{commencee ? dateCourte(pose.date_debut) : jourPose}</strong>{rangDuJour}</> : null}{jourPose && equipe ? ', ' : null}{equipe}</>
  ) : null

  // Sans `entete` servi : le nom du client et la ville du site, la ville
  // n'étant pas redite quand le nom la porte déjà (« Villa Bennani — Casablanca »).
  const enPose = !installation.annule && canonicalStatus(installation.statut) === 'en_cours'
  const peutReplanifier = enPose && ecritureOuverte(installation, 'planifier_pose')
  // Au téléphone, le bouton de l'en-tête s'efface (dialogue du planning fermé) : le geste vit dans « … ».
  const peutRedater = isMobile && peutReplanifier && bureau && gerer && intervenir && Boolean(journee) && journee.peut_redater !== false
  const nomClient = installation.client_nom || null
  const ville = installation.site_ville || null
  const entete = installation.entete ?? {
    client: nomClient,
    ville: ville && !(nomClient || '').toLowerCase().includes(ville.toLowerCase()) ? ville : null,
  }

  return (
    <><TachesPresence dansFenetre /><div className="ch-fiche" onClickCapture={retour}>
      <BandeauChantier entete={entete} reference={installation.reference ?? null}
        retard={installation.retard ?? null} annule={Boolean(installation.annule)}
        etat={chargement ? <span className="ch-bandeau__delai" data-ton="neutre">Chargement…</span> : etatServi?.libelle && (
          // Pendant le chargement, aucun verdict : la ligne de liste n'a pas l'état servi du chantier.
          // ACHT1512 — la ligne d'état de la CARTE elle-même : même phrase, même niveau, même forme.
          <span className="ch-bandeau__etat">
            <EtatCarte carte inst={{ ...installation, etat_carte: etatServi, equipe_nom: equipe, date_pose: pose?.date_debut }} />
          </span>
        )} retourVers={retourVers || undefined}
        onApercuClient={() => setApercu(true)} gestes={[...(peutRedater ? [{ cle: 'replanifier', libelle: 'Replanifier la pose', onClick: () => setRedate(true) }] : []), ...gestesRares]}
        action={<><BoutonTachesIci />{peutReplanifier && !chargement && (
          // Rejeu lot 2 R6 — la pose a commencé : « Replanifier la pose », pour qui planifie, dans la
          // rangée d'actions de l'en-tête (seul sur une rangée, il coupait la carte du client).
          // Rejeu 2 N3 — le dialogue part de la date que l'en-tête affiche (date de pose servie).
          <GestePlanifier sansRepli libelle="Replanifier la pose" className="ch-bandeau__bouton" onFait={chargerFil}
            cible={{ installation_id: id, reference: installation.reference ?? null, client: entete.client || nomClient,
              // Pose commencée : le premier jour est passé, on part de la journée encore à faire.
              date: commencee ? (aVenir >= todayLocalIso() ? aVenir : '') : (pose?.date_debut || installation.date_pose_prevue || ''), replanifier: true }} />
        )}</>} />
      {redate && journee && <ReplanifierTelephone id={id} journee={journee} client={entete.client || nomClient}
        onFermer={() => setRedate(false)} onFait={() => { setRedate(false); chargerFil(); rafraichir?.() }} />}
      {apercu && <ApercuClient id={id} onFermer={() => setApercu(false)} />}
      {alertes}
      {/* Même rail que la coque (vues + « Plus »), lu dans son contexte. */}
      <div className="ch-coque ch-fiche__corps">
        {coque?.config ? <RailChantiers config={coque.config} badgeMateriel={coque.badgeMateriel} /> : null}
        <div className="ch-coque__ecran ch-fiche__principal">
          {chargement ? (
            <div className="ch-fiche__squelette" role="status" aria-busy="true"
              style={{ padding: 16, color: 'var(--ch-texte-3)' }}>Chargement de la fiche…</div>
          ) : (<>
          <div className="ch-fiche__haut">
            <FriseEtapes statut={installation.statut} frise={installation.frise ?? []}
              annule={Boolean(installation.annule)} complement={complement} />
            <ProchaineAction action={action} fin={finDuChantier(installation)}
              gestes={tableGestes({ action, installation, ouvrirOnglet, navigate, peutLireVentes, peutPlanning, rappeler: rappel.rappeler, contact })}
              occupe={rappel.occupe || deplacer.enCours} refus={rappel.refus || (GESTES_CONTACT.includes(action?.geste) ? contact?.refus : null)} />
            {rappel.dialogue}
          </div>
          <div className="ch-fiche__bas">
            <FilChantier fil={fil} vendeur={installation.client_site?.suivi_par ?? null} etat={etatFil} onReessayer={reessayerFil} onNoter={ecritureOuverte(installation, 'noter') ? onNoter : undefined} onDeposer={ecritureOuverte(installation, 'joindre') ? onDeposer : undefined} onVoirPlus={voirPlus} onSaisie={onSaisie}
              materielPret={(installation.pret_a_poser?.points ?? []).find((p) => p?.cle === 'materiel')?.valeur ?? null}
              enTete={<PhotosDuClient id={id} actif={bureau} refusContact={contact?.refus ?? null} client={installation.client_site?.nom || nomClient} />}
              onPastille={(code) => ouvrirOnglet?.(ONGLET_DE_LA_PASTILLE[code])} />
            <div className="ch-fiche__colonne">
              <PretAPoser pretAPoser={installation.pret_a_poser ?? null} confirmation={confirmationPose.confirmation}
                onDossier={bureau && gerer && ouvrirOnglet ? () => ouvrirOnglet('dossier') : undefined}
                onConfirmer={confirmationPose.confirmer} occupe={confirmationPose.occupe} refus={confirmationPose.refus} />
              {peutLireVentes && argent.etat === 'pret' && <ArgentChantier argent={argent.data} facturer={facturer} />}
              {/* D-CHL5-94 — à tout statut : le bureau avant la clôture, le Directeur (passe-outre) après. */}
              <ClientChantier installation={installation} contact={contact}
                nouvelle={bureau && !installation.annule && installation.peut_lire_confirmation === true ? <ProchaineNouvelle id={id} /> : null}
                geste={bureau ? <GesteClient installation={installation} onFait={() => { rafraichir?.(); chargerFil() }} /> : null} />
            </div>
          </div>
          </>)}
        </div>
      </div>
    </div></>
  )
}
