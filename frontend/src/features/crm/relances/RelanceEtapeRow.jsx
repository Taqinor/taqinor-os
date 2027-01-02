import { enregistrerAppel } from './appelPasse'
import { useEffect, useRef, useState } from 'react'
import { toastInfo } from '../../../lib/toast'
import { aujourdhuiCasa } from './datesSuivi'
import { CANAL_LABELS } from './libellesSuivi'
import {
  messageRefus, messageProchaineTouche, joursEntre,
  lireBrouillon, ecrireBrouillon, effacerBrouillon, composerBrouillon, heureTraite,
} from './brouillonTouche'
import { TexteDeTouche } from './TexteDeTouche'
import {
  VEILLE_PROPOSEE_APRES_JOURS, composerPayload, envoyerFait,
  confirmerReporter, confirmerSauter, confirmerPiece,
} from './envoiFait'
import { erreursDuRefus, estRefusNomme, nommerErreurs, nommerRefus, repartirRefus } from './refusGeste'
import BarreGestes from './BarreGestes'
import EnteteEtape from './EnteteEtape'
import PanneauFait from './PanneauFait'
import PanneauPiece from './PanneauPiece'
import PanneauReporter, { PanneauSauter } from './PanneauReporter'
import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import PanneauProposerVisite from './PanneauProposerVisite'
import PanneauScriptAppel from './PanneauScriptAppel'
import PlanifierVisiteModal from './PlanifierVisiteModal'
import { creneauxDemandeClient } from './visiteGuidance'
import {
  typeEtape, reponsesDeLEtape, estTache, estTacheSansAppel as estTacheSansAppel_,
  organiserReponses, proposerDarija, confirmationMessageExigee,
  AIDE_FREIN_DECISION, REFUS_FREIN_DECISION,
} from './parcours'
import { ChoixSobres, SansDore } from './marqueSuivi'
import { recouvrirEcran, useCarteDoree } from '../../onboarding/priseEnMain/commun'
import WhatsAppLigneExemple from '../../onboarding/priseEnMain/WhatsAppLigneExemple'

/* ============================================================================
   MRY31 — `RelanceEtapeRow` EXTRAIT de `pages/crm/RelancesDuJourWidget.jsx`
   (MRY14), à l'IDENTIQUE (comportement/markup préservés — les tests existants
   du widget restent verts), pour être PARTAGÉ par trois écrans qui en ont
   chacun besoin dans un contexte différent :
     - le widget Cockpit « Relances du jour » (liste multi-leads, format
       complet) ;
     - l'écran « Suivi des relances » (MRY31, `RelancesSuiviPage.jsx` — liste
       multi-leads + statut, tous jours/tous statuts) ;
     - la frise de la fiche lead (MRY32, `CadenceFrise.jsx` — un seul lead
       déjà visible à l'écran, format compact).

   Props ajoutées par cette extraction (au-delà de celles du widget d'origine) :
     - `compact`    : masque l'en-tête (nom du lead, sous-titre libellé,
                      ScoreBadge, badge de priorité) — la fiche lead sait déjà
                      de qui/quoi il s'agit, et la frise affiche déjà juste
                      au-dessus sa propre ligne cadence/canal/libellé/date ;
                      RÉAFFICHER le libellé ici dupliquerait ce texte (deux
                      correspondances pour `getByText`) — le mode compact
                      va donc directement aux badges + boutons d'action ;
     - `readOnly`   : aucun bouton d'action — une ligne qui se LIT seulement
                      (historique de l'écran de suivi). CAD44 : les jours
                      FUTURS du widget ne sont plus en lecture seule, ils
                      passent `enAvance` (Appeler/WhatsApp/Reporter ouverts,
                      Fait/Sauter verrouillés) ;
     - `showStatut` : ajoute un badge de statut (Fait à HH:MM + auteur /
                      Sautée / À faire / En retard) — l'écran de suivi (MRY31)
                      affiche TOUS les statuts, pas seulement les étapes à
                      faire du widget/de la frise — et la note serveur le cas
                      échéant.
   ========================================================================== */

// Libellés FR des canaux SUGGÉRÉS de la cadence — jamais un envoi, juste
// l'indication du prochain geste attendu (appel/WhatsApp/e-mail/visite).
// Non exportés — react-refresh/only-export-components interdit de mélanger
// composant et constantes dans un fichier de composant (fast-refresh Vite) ;
// aucun autre fichier n'en a besoin (`CadenceFrise.jsx` garde sa PROPRE copie
// locale, motif déjà en place avant cette extraction : page → section, sens
// d'import inverse).

// SUIVI-PARCOURS (30/09/2026) — les questions et les réponses de CHAQUE
// étape viennent de la table `parcours_suivi.json`, lue par `./parcours.js`
// (`typeEtape`, `reponsesDeLEtape`). Plus aucune liste écrite ici par
// cadence : la même table est rejouée par la garde de parcours du serveur et
// génère le guide de la GED. CAD17 reste vrai : la phrase affichée sous une
// réponse choisie vient du SERVEUR (`etape.suites`, dérivée du moteur) et se
// traduit dans `./suite.js` ; `precision` (table) ne porte qu'un geste
// d'ÉCRAN, jamais un effet moteur.
//
// Ce que chaque réponse de la table peut porter :
//   · `outcome` (issue serveur) OU `reponse` (clé de réponse du client) ;
//   · `note` : précision typée envoyée avec l'issue (Répondeur, Occupé…) ;
//   · `date` : la date « Rappeler le » est OBLIGATOIRE ;
//   · `junk` : propose « perdu, motif junk » en un clic (CAD11) ;
//   · `motif_perte` : le motif de perte est OBLIGATOIRE (« Perdu ») ;
//   · `motif_refus` : le motif de refus est PROPOSÉ (CAD10) ;
//   · `geste` : `planification` (visite acceptée — la modale s'ouvre AVANT
//     tout enregistrement), `planification_seule` (« la date est calée » sur
//     l'étape planifier), `replanification` (déplacer la visite existante) ;
//   · `message` : l'accusé PROPOSÉ juste après (aperçu + clic humain, D5).

// RLC3 (relevé fondateur du 08/09/2026) — les canaux dont la touche consiste à
// ÉCRIRE : c'est là, et seulement là, que la question « le message a-t-il été
// ouvert ? » a un sens. Un appel a déjà son issue obligatoire (CKP2/CKP4).
const CANAUX_MESSAGE = ['whatsapp', 'email']

export default function RelanceEtapeRow({
  etape, onFait, onSauter, onReporter, onReporterLigne = null, onOuvrirMessage, busyId, navigate,
  compact = false, readOnly = false, showStatut = false,
  // CAD44 (TRANCHÉ 21/09/2026, MRY32 rouverte) — une touche À VENIR n'est
  // plus en lecture seule : Appeler, WhatsApp et Reporter (et le panneau de
  // coaching qui accompagne l'appel) sont actionnables dès maintenant ;
  // « Fait » (et « Sauter ») restent verrouillés jusqu'à l'échéance. Le
  // cockpit ET la frise passent ce même drapeau : les deux écrans ne
  // désignent jamais deux gestes différents (règle CADX).
  enAvance = false,
  // VISCAD6 — appelé après qu'une visite a été planifiée depuis CETTE ligne
  // (panneau de coaching OU issue « Visite acceptée ») pour laisser le
  // parent rafraîchir (même callback que Fait/Sauter/Reporter, ex.
  // `CadenceFrise.onChanged`) — optionnel, une ligne readOnly n'en a pas besoin.
  onVisiteChanged,
  // N5 — les jours travaillés servis : la suite annoncée dit le vrai jour.
  joursOuvres,
  // CAD101 — appelé après une « pièce reçue » enregistrée (la touche est
  // close, une étape « préparer le devis » est née) pour que le parent relise
  // sa file ; à défaut, `onVisiteChanged` (même rôle : « rafraîchis-toi »).
  onPieceRecue,
  // CAD152 — appelé après une réponse enregistrée sur la FICHE depuis le
  // panneau d'appel (le score du lead a été recalculé par le serveur) ; à
  // défaut, `onVisiteChanged` (même rôle : « rafraîchis-toi »).
  onLeadEcrit,
  // SUIVI-BLOCAGE — la ligne se monte avec son panneau d'appel DÉJÀ ouvert
  // (la fenêtre « Appeler » de la fiche lead : script, questions, puis
  // l'issue, sans quitter la fenêtre).
  panneauAppelInitial = false,
  // PEM16 — une SEULE ligne par écran porte les ancres de la prise en main.
  porteAncres = false,
  // K20 — ligne d'EXEMPLE déjà faite, geste WhatsApp encore à faire : elle garde ce bouton.
  whatsappExemple = false,
  // Dépliée sous une ligne de la file : le nom, la phrase et le score y sont déjà dits.
  dansLigne = false,
  // L5S-286 — dans la file : les codes des gestes que la ligne ouverte montre déjà au-dessus.
  gestesSurLigne,
  // L5S-155 — la file sait quand le panneau d'appel est ouvert, et y pose les issues de l'étape.
  onPanneauAppel = null, issuesAppel,
  // L5S-212 — dans la file : vrai quand une autre ligne ouverte tient le doré.
  sansDore = false,
}) {
  const ancre = (cle) => (porteAncres ? `geste-${cle}` : undefined)
  // CAD80 — un brouillon laissé (page rechargée au retour d'appel, ligne
  // refermée) rouvre le panneau « Fait » avec SA saisie, jamais une page vide.
  // Lu UNE fois, au montage (initialiseur paresseux).
  const [brouillon] = useState(() => (readOnly ? null : lireBrouillon(etape.id)))
  // '' | 'sauter' | 'fait' | 'reporter' — un seul panneau ouvert à la fois.
  const [panel, setPanel] = useState(brouillon ? 'fait' : '')
  // D6 — l'issue est saisie depuis le panneau d'appel : c'est un appel.
  const [parAppel, setParAppel] = useState(Boolean(brouillon?.parAppel))
  const [note, setNote] = useState(brouillon?.note ?? '')
  // 17/11/2026 — la réponse choisie est retenue par son IDENTIFIANT (le modèle
  // de la table), jamais par sa position : un nouveau filtrage de la liste
  // panneau ouvert (visite planifiée, touche relue…) décalait les positions et
  // pouvait faire « choisir » une autre réponse que celle cliquée.
  const [reponseId, setReponseId] = useState(brouillon?.reponse ?? null)
  const [rappelLe, setRappelLe] = useState(brouillon?.rappelLe ?? '')
  const [rappelHeure, setRappelHeure] = useState(brouillon?.rappelHeure ?? '')
  const [reportDate, setReportDate] = useState('')
  const [reportHeure, setReportHeure] = useState('')
  // CAD26 — '' = le geste PROPOSÉ selon la date ; 'decaler' | 'veille' = le
  // choix explicite de la commerciale, qui prime toujours.
  const [reportMode, setReportMode] = useState('')
  // CKP4 — erreur DE CHAMP renvoyée par le serveur (400
  // `{erreurs: {outcome: "…"}}` pour un canal APPEL clôturé sans issue) :
  // s'affiche SOUS le contrôle concerné, jamais un toast générique qui
  // masquerait le champ fautif (règle « le champ fautif, message exact »).
  const [erreurOutcome, setErreurOutcome] = useState('')
  // CAD27 — erreur SERVEUR sur la date de rappel (`{erreurs: {rappel_le}}`).
  const [erreurRappel, setErreurRappel] = useState('')
  // CAD10 — le motif de refus FACULTATIF : la liste paramétrée (Paramètres →
  // CRM) n'est chargée qu'au premier refus choisi (`null` = pas encore lue),
  // jamais pour chaque ligne de la file.
  const [motifs, setMotifs] = useState(null)
  // AERR122 — lecture des motifs en ÉCHEC (distincte d'une liste vide).
  const [motifsIllisibles, setMotifsIllisibles] = useState(false)
  const [motifRefus, setMotifRefus] = useState(brouillon?.motifRefus ?? '')
  const [erreurMotif, setErreurMotif] = useState('')
  // CAD11 — la proposition « perdu, motif junk » (case à cocher : le clic
  // humain décide) et le motif junk choisi ('' = celui proposé par défaut).
  const [perduJunk, setPerduJunk] = useState(Boolean(brouillon?.perduJunk))
  const [motifJunk, setMotifJunk] = useState(brouillon?.motifJunk ?? '')
  // VISCAD6 — modale de planification de la visite, PARTAGÉE par le panneau
  // de coaching (ci-dessous) et l'issue « Visite acceptée » du Fait.
  const [planifierOuvert, setPlanifierOuvert] = useState(false)
  // SUIVI-BLOCAGE (30/09/2026) — le GESTE de planification en cours
  // (`planification` : « Visite acceptée » ; `planification_seule` : « la date
  // est calée » ; `replanification` : « reportée ») tant que la modale est
  // ouverte, '' sinon. Avant, la réponse partait D'ABORD et la modale s'ouvrait
  // ensuite — or le succès fait retirer (cockpit) ou recharger (fiche, suivi)
  // la ligne, qui emportait sa modale avec elle : la planification ne
  // s'affichait jamais, et l'étape « Planifier la visite » se re-posait.
  const [gestePlanification, setGestePlanification] = useState('')
  // « Perdu — clore le dossier » : le motif de perte choisi (obligatoire).
  const [motifPerte, setMotifPerte] = useState(brouillon?.motifPerte ?? '')
  // CIQ509 — « En attente d'un accord » : la RAISON de l'attente (liste de la
  // table du parcours, obligatoire) et le refus du serveur sous son champ.
  const [raisonAttente, setRaisonAttente] = useState(brouillon?.raisonAttente ?? '')
  const [erreurRaison, setErreurRaison] = useState('')
  // CADV119 — appel de décision, « Client joint » : le FREIN principal (obligatoire)
  // et le refus 409 du serveur sous son champ.
  const [frein, setFrein] = useState(brouillon?.frein ?? '')
  const [erreurFrein, setErreurFrein] = useState('')
  // Le GROUPE de réponses déplié (« Pas joint », « Plus tard… », « Autre réponse »)
  // : sa clé, '' quand aucune seconde rangée n'est ouverte. Présentation seule —
  // la réponse choisie reste `reponseId`, avec sa clé serveur.
  const [groupeOuvert, setGroupeOuvert] = useState(brouillon?.groupe ?? '')
  // RLC3 — la confirmation explicite « marquer faite sans avoir ouvert le
  // message ? ». Jamais un blocage : la case est TOUJOURS disponible (la
  // commerciale peut avoir écrit depuis son téléphone) — elle rend seulement le geste
  // conscient, et le dit dans le chatter.
  const [sansOuverture, setSansOuverture] = useState(false)
  // 17/11/2026 — la case de CONFIRMATION déclarée par la table sur la réponse
  // choisie (`confirmation` : « Ne plus me contacter » → « Le client me l’a
  // demandé lui-même ») : « Confirmer » reste grisé tant qu'elle n'est pas
  // cochée. 74 des 101 oppositions de la prod avaient été posées par erreur.
  const [confirmationCochee, setConfirmationCochee] = useState(false)
  // CAD63 — la réponse « ne parle que darija », saisie AU MOMENT où le client
  // le dit : elle pose la langue sur la fiche une fois pour toutes (champ
  // `langue` du « Fait », seulement si la touche est bien enregistrée).
  const [queDarija, setQueDarija] = useState(brouillon?.queDarija ?? false)
  const [erreurLangue, setErreurLangue] = useState('')
  // CAD78 — la bulle du TEXTE de la touche (texte e-mail).
  const [texteOuvert, setTexteOuvert] = useState(false)
  // CAD152 — le panneau d'appel guidé (script + questions + issue) : déplié
  // par sa bascule ou par « Appeler », qui l'ouvre AVANT de composer.
  const [panneauAppelOuvert, setPanneauAppelOuvert] = useState(panneauAppelInitial)
  // A2-02 — une seule action dorée par écran (K17) : au repos celle de la carte « Ma prise en
  // main », dès qu'une réponse est ouverte ici, la sienne.
  const carteDoree = useCarteDoree()
  const reponseOuverte = panel !== '' || Boolean(panneauAppelOuvert)
  useEffect(() => {
    if (!reponseOuverte) return undefined
    recouvrirEcran(true)
    return () => recouvrirEcran(false)
  }, [reponseOuverte])
  // CAD101 — le geste « pièce reçue » : quelle pièce, le fichier éventuel,
  // l'envoi en cours et l'erreur de CHAMP renvoyée par le serveur.
  const [typePiece, setTypePiece] = useState('')
  const [fichierPiece, setFichierPiece] = useState(null)
  const [envoiPiece, setEnvoiPiece] = useState(false)
  const [erreurPiece, setErreurPiece] = useState('')
  const busy = busyId === etape.id
  // CAD78/CAD152 — une touche d'APPEL a son panneau d'appel guidé (le script
  // du fondateur quand elle porte un gabarit, et les questions encore à
  // poser) ; une touche E-MAIL a son texte. Ni l'une ni l'autre ne passe par
  // la modale WhatsApp.
  const toucheAppel = etape.canal === 'appel'
  const toucheEmail = etape.canal === 'email'

  // CAD80 — la saisie du panneau « Fait » est gardée à chaque changement (elle
  // survit à un rechargement), effacée quand le panneau se ferme ou que tout
  // est vidé. Aucun setState ici : l'effet n'écrit que le stockage.
  // N3 — une réponse refusée par le serveur ne se garde pas : rechargé, rien n'est choisi.
  const [refusee, setRefusee] = useState(false)
  const saisie = JSON.stringify(composerBrouillon({
    note, parAppel, reponse: refusee ? '' : reponseId, groupe: refusee ? '' : groupeOuvert, rappelLe, rappelHeure,
    motifRefus, motifPerte, perduJunk, motifJunk, raisonAttente, frein, queDarija,
  }))
  useEffect(() => {
    if (readOnly) return
    if (panel === 'fait' && saisie !== 'null') ecrireBrouillon(etape.id, JSON.parse(saisie))
    else if (panel === '' || panel === 'fait') effacerBrouillon(etape.id)
  }, [panel, saisie, etape.id, readOnly])

  // CAD80 — « Appeler » : le brouillon est écrit AVANT de céder la main au
  // téléphone (la page peut être déchargée dans la foulée).
  // CAD178 — compteur BEST-EFFORT du geste, par famille d'appareil : lancé
  // AVANT `tel:` (best-effort — la page peut se décharger dans la foulée),
  // jamais attendu, jamais bloquant pour l'appel lui-même.
  const appeler = () => {
    if (!etape.lead_telephone) return
    if (panel === 'fait' && saisie !== 'null') ecrireBrouillon(etape.id, JSON.parse(saisie))
    enregistrerAppel(etape.id)
    window.location.href = `tel:${etape.lead_telephone}`
  }

  useEffect(() => {
    onPanneauAppel?.(Boolean(panneauAppelOuvert))
    return () => onPanneauAppel?.(false)
  }, [onPanneauAppel, panneauAppelOuvert])

  // CAD152 — « Appeler » ouvre le panneau d'appel AVANT de composer : le
  // script et les questions sont sous les yeux quand le client décroche ;
  // « Composer le numéro » (dans le panneau) passe par `appeler` ci-dessus.
  const ouvrirPanneauAppel = () => {
    if (!etape.lead_telephone) return
    setPanneauAppelOuvert(true)
  }

  const fermer = () => {
    setPanel('')
    setNote(''); setReponseId(null); setRappelLe(''); setRappelHeure('')
    setReportDate(''); setReportHeure(''); setErreurOutcome('')
    setSansOuverture(false); setConfirmationCochee(false); setReportMode(''); setErreurRappel('')
    setMotifRefus(''); setErreurMotif(''); setMotifPerte('')
    setRaisonAttente(''); setErreurRaison(''); setFrein(''); setErreurFrein(''); setGroupeOuvert('')
    setPerduJunk(false); setMotifJunk('')
    setQueDarija(false); setErreurLangue('')
    setTypePiece(''); setFichierPiece(null); setErreurPiece('')
    setParAppel(false)
  }

  // L5S-282 — « Annuler » d'un panneau rend le focus au geste qui l'avait ouvert (`data-geste` de la
  // barre) : le bouton « Annuler » disparaît avec son panneau, le focus ne doit pas retomber sur la page.
  const racine = useRef(null)
  const gesteARendre = useRef('')
  const annulerPanneau = () => { gesteARendre.current = panel; fermer() }
  useEffect(() => {
    if (!gesteARendre.current || panel) return
    // Le geste est peut-être sur la ligne, au-dessus : c'est alors lui qui reçoit le focus.
    const surLigne = gestesSurLigne?.includes(gesteARendre.current)
    ;(surLigne
      ? racine.current?.closest('.cs-ligne')?.querySelector(`[data-code="${gesteARendre.current}"]`)
      : racine.current?.querySelector(`[data-geste="${gesteARendre.current}"]`))?.focus()
    gesteARendre.current = ''
  })

  // CAD10 — lecture paresseuse des motifs, au geste (jamais dans un effet) :
  // un échec laisse simplement la liste vide — le motif est FACULTATIF.
  // Vérification réelle du 30/09/2026 (fenêtre « Appeler », mobile) : la liste
  // restait `[]` pendant la lecture et l'écran affichait « Aucun motif de perte
  // n'est paramétré » avant même la réponse du serveur. `motifs` reste `null`
  // tant que rien n'est lu ; la garde anti-double-lecture est une ref.
  const motifsDemandes = useRef(false)
  const chargerMotifs = () => {
    if (motifsDemandes.current) return
    motifsDemandes.current = true
    setMotifsIllisibles(false)
    Promise.resolve()
      .then(() => fetchAllPages((page, { page_size: pageSize } = {}) =>
        crmApi.getMotifsPerte({ page, page_size: pageSize }).then((r) => r.data)))
      .then((rows) => setMotifs(
        (Array.isArray(rows) ? rows : (rows?.results ?? [])).filter((m) => !m.archived)))
      .catch(() => { motifsDemandes.current = false; setMotifsIllisibles(true) })
  }
  // Une réponse reprise du brouillon relit les motifs, comme au clic.
  useEffect(() => { if (brouillon?.reponse) queueMicrotask(chargerMotifs) }, [brouillon])

  // SUIVI-PARCOURS — le TYPE d'étape et ses réponses viennent de la table
  // (`./parcours.js`) : par clé d'abord (une société renomme ses barreaux,
  // PARAM-CADENCE E8), puis libellé par défaut, puis cadence + canal.
  const type = typeEtape(etape)
  const questionsTouche = { question: type.question, aide: type.aide }
  // SUIVI-BLOCAGE — une TÂCHE (préparer le devis, décider la suite, planifier
  // la visite, devis modifié, question de prix) n'est jamais verrouillée « à
  // venir » et ne se « saute » pas ; celles qui ne sont PAS un appel au client
  // n'affichent ni script d'appel d'office, ni Répondeur / Occupé.
  const estTacheLibre = estTache(type)
  const estTacheSansAppel = estTacheSansAppel_(type)
  const reponsesDisponibles = reponsesDeLEtape(type, etape)
  const reponseChoisie = reponseId == null
    ? null : (reponsesDisponibles.find((r) => r.id === reponseId) ?? null)
  // Les réponses telles que l'écran les PROPOSE : pastilles ordinaires, groupes
  // (« Pas joint », « Plus tard… ») et « Autre réponse » (`parcours.js`).
  const affichageReponses = organiserReponses(reponsesDisponibles)
  const groupeActif = affichageReponses.find(
    (it) => it.genre !== 'reponse' && it.cle === groupeOuvert) ?? null
  // CAD10/CAD11 — choisir une réponse charge les motifs quand elle en demande.
  const choisirReponse = (idx, basculer = true) => {
    const r = reponsesDisponibles[idx]
    if (!r) return
    setReponseId((cur) => (basculer && cur === r.id ? null : r.id)); setErreurOutcome(''); setRefusee(false)
    setErreurMotif(''); setErreurRaison(''); setErreurFrein(''); setConfirmationCochee(false)
    if (r && (r.outcome === 'refuse' || r.junk || r.motif_perte)) chargerMotifs()
  }
  // Un groupe se déplie avec son PREMIER membre déjà choisi (Confirmer marche
  // tout de suite) ; « Autre réponse » ne choisit rien d'avance. Re-cliquer le
  // groupe le referme et vide le choix.
  const cliquerGroupe = (item) => {
    if (groupeOuvert === item.cle) {
      setGroupeOuvert(''); setReponseId(null); setErreurOutcome('')
      return
    }
    setGroupeOuvert(item.cle)
    if (item.genre === 'autre') {
      setReponseId(null); setErreurOutcome(''); setErreurMotif(''); setErreurRaison('')
      return
    }
    choisirReponse(item.membres[0].idx, false)
  }
  // RLC3 — cette touche consiste-t-elle à écrire, et le message a-t-il été
  // ouvert ? `message_ouvert_le` vient du SERVEUR (activité « WhatsApp
  // ouvert », contrat `relance_etape_v2`) — jamais une mémoire d'écran, qui
  // aurait tout oublié au rechargement de la page.
  const toucheMessage = CANAUX_MESSAGE.includes(etape.canal)
  const messageOuvertLe = toucheMessage
    ? heureTraite(etape.message_ouvert_le) : null
  // SUIVI-PARCOURS — la question « avez-vous ouvert le message ? » ne vaut
  // que pour une réponse qui parle du MESSAGE : « Client joint au téléphone »
  // dit justement qu'on a appelé à la place.
  // « Oui — pièce reçue » (geste `piece`) n'envoie rien : le client a écrit de lui-même.
  // D6 — sur une touche message, l'issue d'un appel part comme un APPEL.
  const issueAppel = parAppel && toucheMessage
    && Boolean(reponseChoisie?.outcome || reponseChoisie?.reponse)
  const reponseParTelephone = reponseChoisie?.id === 'joint_telephone'
    || reponseChoisie?.geste === 'piece' || issueAppel
  // La case ne bloque pas non plus un REFUS ni un « Ne plus me contacter » : le
  // client ne demande rien d'un message qu'on aurait dû ouvrir.
  const confirmationOuvertureRequise = (
    toucheMessage && !messageOuvertLe && !sansOuverture
    && !issueAppel && confirmationMessageExigee(reponseChoisie))
  // Le libellé de la case — la raison grisée de « Confirmer » le CITE tel quel.
  const libelleSansOuverture = `Vous n’avez pas ouvert de message ${CANAL_LABELS[etape.canal] ?? etape.canal} pour cette étape — c’est normal si vous avez appelé à la place.`
  // La case « ne parle que darija » : seulement une fois le client JOINT, jamais
  // sur une tâche (`parcours.js`).
  const afficherDarija = etape.lead_langue !== 'darija' && proposerDarija(type, reponseChoisie)
  // SUIVI-BLOCAGE (30/09/2026) — le verrou « à venir » (CAD44 : on ne coche
  // pas un geste qui n'a pas eu lieu) ne doit jamais empêcher de DIRE un geste
  // qui A eu lieu. Trois cas ouvrent donc « Fait » avant l'échéance :
  //   · une TÂCHE — la faire tôt est le but ;
  //   · un MESSAGE déjà ouvert depuis l'ERP (trace serveur RLC3) ;
  //   · un APPEL passé en avance : son issue se saisit depuis le panneau
  //     d'appel (« Saisir l'issue de l'appel »), jamais verrouillé.
  // Le bouton « Fait » nu reste caché sur une touche du protocole à venir.
  const faitVerrouille = enAvance && !estTacheLibre
    && !(toucheMessage && messageOuvertLe)
  const sauterVerrouille = estTacheLibre || (enAvance && !estTacheLibre)

  // CAD27 — une date de rappel/report dans le PASSÉ tirait tout le plan en
  // arrière (plusieurs touches « en retard » d'un coup, pour une faute de
  // frappe sur l'année). L'écran la REFUSE : champ borné à aujourd'hui
  // (Casablanca), message sous le champ qui le NOMME, Confirmer désactivé.
  // Le serveur refuse aussi (400 `{erreurs: {rappel_le}}`) — ceinture.
  const aujourdhui = aujourdhuiCasa()
  const rappelPasse = Boolean(rappelLe) && rappelLe < aujourdhui
  const reportPasse = Boolean(reportDate) && reportDate < aujourdhui
  const messageRappel = erreurRappel || (rappelPasse
    ? '« Rappeler le » : cette date est déjà passée — choisissez aujourd’hui ou une date à venir.'
    : '')
  // CIQ509 — le message SOUS le champ « Raison de l'attente » : le refus du
  // serveur, sinon l'invite tant qu'aucune raison n'est choisie.
  // Une seule raison possible pour ce segment : elle est déjà choisie.
  const raisonsDuSegment = reponseChoisie?.raisons ?? []
  const raisonEffective = raisonAttente
    || (raisonsDuSegment.length === 1 ? raisonsDuSegment[0].valeur : '')
  const messageRaison = erreurRaison || (reponseChoisie?.raison && !raisonEffective
    ? '« Raison de l’attente » : choisissez la raison de l’attente.'
    : '')
  // CADV119 — le frein n'est exigé que sur l'appel de décision, « Client joint ».
  const exigeFrein = Boolean(etape.appel_decision) && reponseChoisie?.outcome === 'joint'
  // T5-01 — le frein DÉJÀ posé sur le lead (servi) est présélectionné ; la commerciale peut le changer.
  const freinEffectif = frein || etape.lead_frein_principal || ''
  // T5-03 — en rouge seulement après un refus ; avant tout geste, une aide neutre.
  const messageFrein = erreurFrein
  const aideFrein = exigeFrein && !freinEffectif && !erreurFrein ? AIDE_FREIN_DECISION : ''
  // CAD11 — les motifs JUNK de la société ; celui proposé par défaut est le
  // motif nommé par la réponse s'il existe, sinon le premier de la liste.
  const motifsJunk = (motifs ?? []).filter((m) => m.est_junk)
  const motifJunkEffectif = motifJunk
    || (motifsJunk.find((m) => m.nom === reponseChoisie?.junk) ?? motifsJunk[0])?.nom
    || ''

  // SUIVI-BLOCAGE — ce que le serveur a refusé, SOUS le champ fautif (règle
  // fondateur « le champ fautif, le message exact ») ; un refus qui n'est pas
  // une erreur de champ (403 rôle, 400 « déjà traitée », réseau) s'affiche
  // sous les réponses, en clair — jamais un toast générique.
  // ERR-ENF11-FUZZ-CRM — un refus d'ÉTAT (touche déjà traitée, issue d'appel
  // manquante, réponse sans valeur sur cette touche…) répond 409 avec le MÊME
  // corps `{erreurs: {champ: message}}` qu'un 400 : on lit les deux.
  const afficherRefus = (err) => {
    const erreurs = nommerErreurs(erreursDuRefus(err),
      panel === 'reporter' ? 'Reporter au' : 'Rappeler le')
    // Chaque champ sous SON champ (date, motifs, raison, frein, langue) ; le
    // reste sous le geste. Un refus NOMMÉ n'a pas de toast : jamais muet.
    const refus = repartirRefus(erreurs, panel, reponseChoisie)
    if (refus.rappel) setErreurRappel(refus.rappel)
    if (refus.motif) setErreurMotif(refus.motif)
    if (refus.raison) setErreurRaison(refus.raison)
    // CADV119 — le frein refusé (409) garde le choix et dit sa phrase d'écran.
    if (refus.frein) setErreurFrein(nommerRefus('Frein principal', REFUS_FREIN_DECISION))
    if (refus.langue) setErreurLangue(refus.langue)
    // Sans aucun champ à corriger, la réponse se dé-choisit tout de suite ; son message reste sous les réponses.
    const nomme = estRefusNomme(err)
    setRefusee(nomme)
    if (refus.general || refus.muet) {
      setErreurOutcome(refus.general || messageRefus(err))
      if (nomme && Object.keys(refus).every((cle) => cle === 'general' || cle === 'muet')) { setReponseId(null); setGroupeOuvert('') }
    }
  }

  // L'envoi lui-même vit dans `envoiFait.js` ; la ligne lui passe son état.
  const contexteFait = { etape, onFait, fermer, onOuvrirMessage, afficherRefus, annoncer: !dansLigne }
  const payloadFait = () => composerPayload({
    reponseChoisie, note, issueAppel, rappelLe, rappelHeure, motifRefus, motifPerte,
    raisonEffective, exigeFrein, freinEffectif, perduJunk, motifJunkEffectif,
    toucheMessage, messageOuvertLe, reponseParTelephone, queDarija, afficherDarija,
    setErreurOutcome, setErreurLangue,
  })

  // SUIVI-BLOCAGE — pourquoi « Confirmer » est grisé, DIT à côté du bouton
  // (avant, un bouton mort sans cause : pas de réponse choisie, date absente,
  // motif absent, case du message non cochée).
  const raisonConfirmerGrise = (() => {
    if (!reponseChoisie) return 'Choisissez une réponse.'
    if (reponseChoisie.date && !rappelLe) return 'Indiquez la date convenue.'
    if (reponseChoisie.date && rappelPasse) return 'La date est déjà passée.'
    if (reponseChoisie.motif_perte && !motifPerte) return 'Choisissez le motif de perte.'
    if (reponseChoisie.raison && !raisonEffective) return 'Choisissez la raison de l’attente.'
    if (exigeFrein && !freinEffectif) return 'Choisissez le frein principal.'
    if (reponseChoisie.confirmation && !confirmationCochee) {
      return `Cochez la case « ${reponseChoisie.confirmation} » ci-dessus.`
    }
    if (confirmationOuvertureRequise) return `Cochez la case « ${libelleSansOuverture} » ci-dessus.`
    return ''
  })()

  const confirmerFait = () => {
    if (raisonConfirmerGrise) return
    // SUIVI-PARCOURS — les trois gestes de planification n'envoient rien
    // d'eux-mêmes : la modale s'ouvre, et c'est la planification RÉUSSIE qui
    // enregistre (le serveur clôt la touche qui l'a demandée, `etape`).
    //   · planification (« Visite acceptée ») : date saisie → visite créée
    //     ET réponse enregistrée ; « Date pas encore fixée » → la réponse part
    //     seule et le serveur pose « Planifier la visite » ; Annuler → rien ;
    //   · planification_seule (« la date est calée ») : seule la date clôt
    //     l'étape planifier ;
    //   · replanification : la visite existante est déplacée, la touche reste.
    //   · piece (« Oui — pièce reçue », étape « Relancer le client pour ses
    //     pièces ») : le panneau « Pièce reçue » s'ouvre, rien ne part d'ici.
    if (reponseChoisie.geste === 'piece') {
      setPanel('piece')
      return
    }
    if (reponseChoisie.geste) {
      setGestePlanification(reponseChoisie.geste)
      setPlanifierOuvert(true)
      return
    }
    envoyerFait(payloadFait(), reponseChoisie.message, contexteFait)
  }

  // SUIVI-BLOCAGE — la visite vient d'être planifiée (ou déplacée) depuis la
  // modale : le serveur a déjà clos la touche qui l'a demandée (`etape` du
  // corps) quand il y avait une réponse en attente. Ici : brouillon effacé,
  // panneau refermé, prochaine étape annoncée, parent prévenu (il relit sa
  // file : la planification a fermé, annulé ou décalé des étapes).
  const visitePlanifiee = (data) => {
    if (gestePlanification) effacerBrouillon(etape.id)
    fermer()
    const message = messageProchaineTouche(data?.prochaine_touche)
    if (message) toastInfo(message)
    onVisiteChanged?.(etape.id, data)
  }

  // SUIVI-BLOCAGE — « Date pas encore fixée » : la réponse « Visite acceptée »
  // part seule, le serveur pose « Planifier la visite technique convenue »
  // (aujourd'hui).
  const enregistrerSansDate = () => {
    envoyerFait(payloadFait(), undefined, contexteFait)
  }

  // CAD26 — le geste de report : décaler (historique) ou mettre en veille.
  const veilleProposee = Boolean(reportDate)
    && joursEntre(aujourdhuiCasa(), reportDate) > VEILLE_PROPOSEE_APRES_JOURS
  const modeReport = reportMode || (veilleProposee ? 'veille' : 'decaler')

  // Les envois de « Reporter », « Sauter » et « Pièce reçue » : `envoiFait.js`.
  const envoyerReporter = (noteReport) => confirmerReporter({
    annoncer: !dansLigne, note: noteReport,
    etape, reportDate, reportHeure: reportHeure || (dansLigne ? '' : '09:00'), reportPasse, modeReport,
    onReporter, fermer, afficherRefus, setErreurOutcome, setErreurRappel,
  })
  const envoyerSauter = () => confirmerSauter({
    etape, note, onSauter, fermer, afficherRefus, setErreurOutcome,
  })
  const envoyerPiece = () => confirmerPiece({
    etape, typePiece, envoiPiece, note, fichierPiece, fermer, onPieceRecue, onVisiteChanged,
    setEnvoiPiece, setErreurPiece,
  })

  // L5S-212 — dans la file, aucun bouton doré pendant un appel, ni quand une autre ligne tient le doré.
  const eteint = dansLigne && (sansDore || Boolean(panneauAppelOuvert))

  return (
    <ChoixSobres.Provider value={dansLigne}><SansDore.Provider value={eteint}>
    <li className="rounded-md border border-border p-2" data-testid="relance-etape-row" ref={racine}>
      <EnteteEtape
        etape={etape} type={type} estTacheLibre={estTacheLibre}
        compact={compact} dansLigne={dansLigne} showStatut={showStatut} navigate={navigate}
      />
      {/* VISCAD — le panneau de coaching se gate lui-même sur cadence ===
          'apres_devis' ; ici on ne gate que sur `readOnly` (une ligne qui se
          LIT seulement — historique du suivi — n'a pas d'action à proposer).
          CAD44 : une touche À VENIR (`enAvance`) le garde — il accompagne
          l'appel passé en avance. Rendu dans les DEUX modes (compact ET
          cockpit), jamais seulement compact. T5-02 : plus proposée une fois la
          visite planifiée ou faite (`lead_visite_prevue_ou_faite`, servi). */}
      {!readOnly && !etape.lead_visite_prevue_ou_faite && (
        // Dans la file, le doré de la ligne est « Fait » : proposer la visite ne le prend pas.
        <SansDore.Provider value={dansLigne}>
          <PanneauProposerVisite etape={etape} onPlanifier={() => setPlanifierOuvert(true)} />
        </SansDore.Provider>
      )}
      {/* CAD152 — le panneau d'appel guidé, FRÈRE du coaching visite : gaté
          sur une touche d'APPEL (ou ouvert par « Appeler » sur une autre
          touche), AU-DESSUS du bouton, sans modale ni POST « WhatsApp
          ouvert ». Il remplace la bulle « Script d'appel » de CAD78 (même
          lecture du script, plus les questions). Une touche À VENIR le garde
          (CAD44) : seule l'issue attend l'échéance. */}
      {/* SUIVI-BLOCAGE (30/09/2026) — deux corrections : (1) une TÂCHE qui
          n'est pas un appel (préparer le devis, décider la suite) n'affiche
          plus le script d'appel d'office — juste après l'appel, la ligne
          suivante rouvrait le même script et laissait croire qu'il fallait
          rappeler ; « Appeler » l'ouvre toujours à la demande ; (2) l'issue
          d'un appel PASSÉ EN AVANCE se saisit : elle n'est plus verrouillée
          jusqu'à l'échéance (`enAvance` ne sert plus qu'à le DIRE). */}
      {!readOnly && ((toucheAppel && !estTacheSansAppel) || panneauAppelOuvert) && (
        <PanneauScriptAppel
          leadId={etape.lead}
          etape={etape}
          ouvert={panneauAppelOuvert}
          onBasculer={() => setPanneauAppelOuvert((v) => !v)}
          telephone={etape.lead_telephone}
          onComposer={appeler}
          // SUIVI-REFUS — ce raccourci ouvre « Fait » SANS passer par `fermer` :
          // le refus d'un « Sauter » / « Reporter » resté à l'écran ne doit pas
          // se retrouver sous une autre question.
          onSaisirIssue={() => { setErreurOutcome(''); setErreurRappel(''); setParAppel(true); setPanel('fait') }}
          issueEnAvance={enAvance}
          dansFile={dansLigne && !etape.exemple} issues={issuesAppel}
          onLeadEcrit={() => (onLeadEcrit ?? onVisiteChanged)?.(etape.id)}
        />
      )}
      {/* CAD78 — une touche e-mail montre son texte au même endroit, sans
          ouvrir de modale ni émettre de POST. */}
      {!readOnly && toucheEmail && (
        <TexteDeTouche
          etape={etape}
          titre="Texte de l’e-mail"
          ouvert={texteOuvert}
          onBasculer={() => setTexteOuvert((v) => !v)}
          destinataire={etape.lead_email}
        />
      )}
      {!readOnly && panel === '' && (
        <BarreGestes
          etape={etape} type={type} busy={busy} navigate={navigate} ancre={ancre}
          carteDoree={carteDoree || eteint}
          toucheEmail={toucheEmail} toucheMessage={toucheMessage}
          faitVerrouille={faitVerrouille} sauterVerrouille={sauterVerrouille} gestesSurLigne={gestesSurLigne}
          ouvrirPanneauAppel={ouvrirPanneauAppel} onOuvrirMessage={onOuvrirMessage}
          setTexteOuvert={setTexteOuvert} setPanel={(p) => (p === 'reporter' && onReporterLigne ? onReporterLigne() : setPanel(p))} setParAppel={setParAppel}
        />
      )}
      {readOnly && whatsappExemple && (
        <WhatsAppLigneExemple leadId={etape.lead} telephone={etape.lead_telephone} ancre={ancre('envoyer-whatsapp')} />
      )}
      {!readOnly && !sauterVerrouille && panel === 'sauter' && (
        <PanneauSauter
          etape={etape} busy={busy} note={note} setNote={setNote} erreurOutcome={erreurOutcome}
          onAnnuler={annulerPanneau} onConfirmer={envoyerSauter}
        />
      )}
      {!readOnly && panel === 'fait' && (
        <PanneauFait
          etape={etape} busy={busy} navigate={navigate} enAvance={enAvance} joursOuvres={joursOuvres}
          valeurs={{
            questionsTouche, toucheMessage, messageOuvertLe, issueAppel, sansOuverture, libelleSansOuverture,
            affichageReponses, reponseId, groupeOuvert, groupeActif, reponseChoisie, confirmationCochee,
            perduJunk, erreurOutcome, aujourdhui, messageRappel, rappelLe, rappelHeure, estTacheLibre,
            messageRaison, raisonEffective, exigeFrein, messageFrein, freinEffectif, aideFrein,
            erreurMotif, motifRefus, motifs, motifPerte, motifsIllisibles, motifsJunk, motifJunkEffectif,
            afficherDarija, queDarija, erreurLangue, note, raisonConfirmerGrise,
          }}
          gestes={{
            setSansOuverture, setGroupeOuvert, choisirReponse, cliquerGroupe, setConfirmationCochee,
            setRappelLe, setRappelHeure, setErreurRappel, setRaisonAttente, setErreurRaison, setFrein,
            setErreurFrein, setMotifRefus, setErreurMotif, setMotifPerte, chargerMotifs, setPerduJunk,
            setMotifJunk, setQueDarija, setErreurLangue, setNote, appeler, fermer, confirmerFait,
          }}
        />
      )}
      {!readOnly && panel === 'piece' && (
        <PanneauPiece
          etape={etape} typePiece={typePiece} setTypePiece={setTypePiece} setFichierPiece={setFichierPiece}
          note={note} setNote={setNote} envoiPiece={envoiPiece}
          erreurPiece={erreurPiece} setErreurPiece={setErreurPiece}
          onAnnuler={annulerPanneau} onConfirmer={envoyerPiece}
        />
      )}
      {!readOnly && panel === 'reporter' && (
        <PanneauReporter
          etape={etape} busy={busy} aujourdhui={aujourdhui}
          modeReport={modeReport} reportMode={reportMode} setReportMode={setReportMode}
          veilleProposee={veilleProposee} reportPasse={reportPasse}
          reportDate={reportDate} setReportDate={setReportDate}
          reportHeure={reportHeure} setReportHeure={setReportHeure}
          erreurRappel={erreurRappel} setErreurRappel={setErreurRappel} erreurOutcome={erreurOutcome}
          onAnnuler={annulerPanneau} onConfirmer={envoyerReporter}
        />
      )}
      {/* VISCAD6 — PARTAGÉE par le CTA du panneau de coaching ci-dessus ET
          l'issue « Visite acceptée » de `confirmerFait` — une seule modale,
          un seul appel serveur. `etape.lead` porte l'id du lead (contrat
          `relance_etape_v2.json`) : jamais un second prop à faire remonter
          par les trois appelants de `RelanceEtapeRow`. */}
      {/* SUIVI-BLOCAGE — la modale s'ouvre AVANT tout enregistrement
          (`gestePlanification`) : la ligne est encore montée, la modale ne
          peut plus disparaître sous elle. C'est le serveur qui, à la
          planification réussie, clôt la touche qui l'a demandée (`etape`) ;
          « Date pas encore fixée » (visite acceptée seulement) envoie la
          réponse seule ; « Annuler » ne laisse rien. Une re-planification
          déplace la visite existante et laisse la touche ouverte. */}
      <PlanifierVisiteModal
        leadId={etape.lead}
        exemple={!!etape.exemple}
        open={planifierOuvert}
        onOpenChange={(o) => { setPlanifierOuvert(o); if (!o) setGestePlanification('') }}
        onPlanifie={visitePlanifiee}
        etapeId={gestePlanification && gestePlanification !== 'replanification' ? etape.id : undefined}
        noteEtape={gestePlanification && gestePlanification !== 'replanification' ? note.trim() : undefined}
        replanifier={gestePlanification === 'replanification'}
        creneauxClient={creneauxDemandeClient(etape) || undefined}
        onSansDate={gestePlanification === 'planification' ? enregistrerSansDate : undefined}
      />
    </li>
    </SansDore.Provider></ChoixSobres.Provider>
  )
}
