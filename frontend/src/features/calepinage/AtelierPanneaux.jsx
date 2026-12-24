import { useCallback, useEffect, useState } from 'react'
import { panneauxDuModule } from './atelier/cibleAuModule'
import { estAtelierPompage, libelleSourceCible } from './atelier/contexteAtelier' // T4-X8-012 (une cible) — UNE table de mots pour la source de la cible
import { createPortal } from 'react-dom'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import calepinageApi from '../../api/calepinageApi'
import { formatNumber } from '../../lib/format'
/* CALX27 — le droit d'ÉCRITURE métier du module. Même code que la garde
   serveur de l'action (`PeutGererCalepinage`, `services/verrou.py`) : l'écran ne
   propose pas un geste que l'API refusera. */
/* CAL17 (moitié écran) — la FICHE de l'agrégat de détail. Le serveur publiait
   vingt et une clés que personne ne lisait. */
import FicheCalepinage from './FicheCalepinage'
// CAL38 — la SORTIE vers le devis (générer / resynchroniser). Elle se pose ici,
// dans l'emplacement enregistré par CAL37 : l'atelier n'est pas rouvert.
import BoutonDevis from './BoutonDevis'
import useRestaurerDossier from './commun/useRestaurerDossier'
import { redireSuccesDevis } from './commun/succesDevis'
import { LienDevisAgricole } from './commun/OutilPosePompage'
import { libellePasseOutreDevisFige, phraseDevisFige } from './atelier/coque/projet'
/* CAL101 — les raccourcis clavier de l'atelier et leur aide-mémoire (« ? »).
   Ils se posent ICI, dans l'emplacement enregistré par CAL37 : un composant de
   raccourcis monté nulle part serait exactement l'oubli du 03/08/2026 — et un
   raccourci qui n'est branché sur aucun écran ne rend jamais personne rapide.
   Les gestes concrets (outil tracé, obstacle, zone…) viendront de `builderApi`
   au fur et à mesure que l'atelier les expose : tant qu'un geste n'existe pas,
   son raccourci ne mange PAS la frappe (comportement déclaré du composant). */
import RaccourcisAtelier from './RaccourcisAtelier'
/* CAL79 — le remplissage branché sur la porte moteur CAL22/CAL23, avec son
   RÉGIME DE PREUVE affiché honnêtement. Il se pose ICI plutôt que sur une
   route à lui : un panneau de remplissage sans la géométrie de l'atelier
   n'aurait aucune surface à remplir — ce serait un écran mort. L'entrée du
   moteur et l'application du plan viennent de `builderApi` ; tant que
   l'atelier ne les expose pas, le panneau le DIT (« dessinez d'abord un pan de
   toit ») au lieu de faire semblant. */
import RemplissageProuve from './RemplissageProuve'
/* CAL70 — les allées/passages de maintenance : le moteur sait DÉJÀ chercher
   la plus grande allée à compte constant (`allee_gratuite.py`, AOF50) et la
   publie dans `suggestions[]` de `moteur/calculer` ; ce panneau se pose ICI
   (emplacement CAL37) plutôt que sur une route à lui, pour la même raison
   que CAL79 : sans la géométrie de l'atelier, il n'y aurait rien à analyser. */
import PanneauAllees from './PanneauAllees'
// CAL188 — le badge « calepinage périmé », lu du MÊME champ serveur.
import BadgePerime from './BadgePerime'
import { RAISON_SANS_DROIT_MODIFIER } from './conflitEcriture'
import { CLASSES_PASTILLE_PERIMEE } from './BadgePerime.helpers'
/* CALX1 — LE RAIL D'ONGLETS. Treize écrans du module étaient servis par le
   routeur (`module.config.jsx`) sans qu'aucun lien du dépôt n'y mène : livrés
   et introuvables. Ils se parcourent désormais depuis ICI, par `?onglet=<cle>`,
   et leurs routes profondes restent servies comme liens profonds. Ajouter un
   panneau = UNE ligne en fin de `atelier/onglets.js` ; ce fichier-ci n'est plus
   rouvert (décision D-CALX 3 et 13). */
import Rail from './atelier/Rail'
// ACAL600 — le niveau expert, tenu ICI (un seul état) ; « Comparer d'autres modules ».
import { PARAM_MODE, useModeExpert } from './atelier/modeExpert'
import ComparerModules from './ComparerModules'
// ACAL415 — outils et onglets cherchables dans ⌘K.
import { useCommandesAtelier } from './atelier/useCommandesAtelier'
// ACAL421 — « Conception automatique » : l'emprise OSM du lead épinglé devient le pan.
import { aDejaUnPan, conceptionAuto, MSG_EN_COURS } from './atelier/conceptionAuto'

/* ============================================================================
   CAL37 — L'UNIQUE EMPLACEMENT DES PANNEAUX DE L'ATELIER, mode `calepinage`.
   ----------------------------------------------------------------------------
   POURQUOI UN SEUL ENDROIT : `pages/ventes/ToitureDesign.jsx` est l'écran le
   plus chargé du dépôt (quatre modes sur le MÊME builder). Si chaque tâche du
   Groupe CAL y ajoutait son bouton, elles se marcheraient toutes dessus — et
   deux lanes file-disjointes qui rouvrent le même fichier, c'est un conflit de
   fold garanti. Les tâches suivantes (CAL38 « Générer le devis », CAL180
   l'export image) posent donc leur panneau ICI, et n'ont jamais à rouvrir
   l'atelier.

   CE COMPOSANT N'ENREGISTRE RIEN et ne calcule RIEN : il AFFICHE ce que le
   serveur a déjà servi (contrat `calepinage_design_context.json`) et délègue
   toute écriture à l'atelier ou aux boutons qui portent leur propre appel. La
   cible en particulier n'est JAMAIS devinée : `cible` vaut `null` quand le
   calepinage n'a ni devis lié ni facture exploitable, et l'écran écrit alors
   « non renseignée » — jamais une puissance fabriquée (règle fondateur « zéro
   chiffre inventé »).
   ========================================================================== */

/** Une grandeur du serveur, ou le tiret — jamais un zéro de remplacement. */
function valeur(brut, suffixe = '') {
  if (brut === null || brut === undefined || brut === '') return '—'
  return `${brut}${suffixe}`
}


/* ============================================================================
   ACAL42 — LE BANDEAU DE LECTURE SEULE : LE MOTIF DU SERVEUR, AUCUNE PORTE.
   ----------------------------------------------------------------------------
   Le verrou du calepinage EST le verdict ventes du geste CALEPINAGE (un devis
   envoyé se corrige ; accepté, refusé, expiré ou remplacé se RÉVISE). Il n'y a
   plus de « Déverrouiller » (CALX27 retiré) : le seul geste qui rouvre une
   conception figée est « Réviser (v2) », porté par `BoutonDevis` (même
   `reviserEtOuvrir`, jamais un second). Le motif est `contexte.raison_lecture_seule`,
   la phrase du serveur reprise MOT POUR MOT — aucun état local.
   ========================================================================== */
/* Recette V1-01 — ce que « Resynchroniser » fera du devis lié, selon son statut (règle QJR5, miroir
   de `ventes/domain/resynchronisation.py`) : le brouillon se corrige sur place ; accepté, refusé,
   expiré se révisent (V2), jamais modifiés.
   Lot 69 (D-ACAL-73) — l'envoyé : ce qui change est montré AVANT, puis une version 2 est créée et
   porte la mise à jour ; le devis déjà reçu par le client ne change pas — la phrase dit les deux. */
const LIBELLES_DEVIS_FIGES = { accepte: 'accepté', refuse: 'refusé', expire: 'expiré' }
const LIBELLE_DEVIS_ENVOYE_PERIME = 'Devis envoyé : « Resynchroniser le devis » montre d’abord ce qui change, '
  + 'puis crée une nouvelle version ; le devis déjà reçu par le client ne change pas'
function libelleDevisPerime(statut) {
  if (statut === 'envoye') return LIBELLE_DEVIS_ENVOYE_PERIME
  if (LIBELLES_DEVIS_FIGES[statut]) {
    return `Devis ${LIBELLES_DEVIS_FIGES[statut]} : il ne sera pas modifié — créez une révision`
  }
  return 'Devis périmé — à resynchroniser'
}

/* Dossier archivé : « Réviser » y est impossible, le seul geste est la restauration. */
function VerrouArchive({ raison, calepinageId, onRestaure = null }) {
  const { restaurer, enCours, refus } = useRestaurerDossier(calepinageId, onRestaure)
  return (
    <div className="mt-4 border border-brass-400/40 p-3" data-testid="cal-bandeau-lecture-seule">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Dossier archivé</p>
      <p className="mt-1 text-sm text-foreground" data-testid="cal-bandeau-lecture-seule-raison">
        {raison || 'Dossier archivé : restaurez-le pour le modifier.'}
      </p>
      {refus && <p className="mt-1 text-sm text-destructive" role="alert">{refus}</p>}
      <button type="button" onClick={restaurer} disabled={enCours}
        className="mt-2 min-h-11 text-sm font-semibold text-primary-text underline">
        {enCours ? 'Restauration…' : 'Restaurer le dossier'}
      </button>
    </div>
  )
}

function BandeauVerrou({ raison, sansDroit = false }) {
  // P89-3 — le compte n'a pas le droit de modifier : ni « figée », ni « Réviser » (il n'y a pas droit non plus).
  if (sansDroit) {
    return (
      <div className="mt-4 border border-brass-400/40 p-3" data-testid="cal-bandeau-lecture-seule">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Lecture seule</p>
        <p className="mt-1 text-sm text-foreground" data-testid="cal-bandeau-lecture-seule-raison">
          {raison || RAISON_SANS_DROIT_MODIFIER}
        </p>
      </div>
    )
  }
  return (
    <div className="mt-4 border border-brass-400/40 p-3" data-testid="cal-bandeau-lecture-seule">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Conception figée</p>
      <p className="mt-1 text-sm text-foreground" data-testid="cal-bandeau-lecture-seule-raison">
        {raison || 'Cet atelier est en lecture seule : le devis lié ne se modifie plus.'}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Pour changer cette conception, utilisez « Réviser (nouvelle version) » : une nouvelle
        version du devis rouvre l’écriture.
      </p>
    </div>
  )
}

export default function AtelierPanneaux({
  calepinageId, contexte, builderApi, lectureSeule = false,
  onRecharger, documentVivant = null, enregistrerAvant = null, aDesRetouches = null, atelierPret = true,
  onRafraichir = null, // lot 69 — relire le dossier de l'atelier sans recharger la page
  onEtape = null, // ACAL868 — relayé au rail
  // Coque (22/11) — monté dans le volet « Avancé » de la coque : le niveau expert et le parcours
  // sont TENUS par la coque (un seul état), et à l'étape Documents guidée le bouton de devis part
  // dans l'emplacement que l'écran de l'étape lui ouvre (`portailDevis`, un nœud DOM) — une instance.
  dansCoque = false, expert: expertImpose = null, onBasculerExpert = null, parcours = null,
  portailDevis = null,
  children,
}) {
  const cible = contexte?.cible ?? null
  const calepinage = contexte?.calepinage ?? null

  /* ACAL42 — la lecture seule est relue du SERVEUR (design-context) à chaque
     montage : aucun état local de déverrouillage. */
  const enLectureSeule = lectureSeule
  useCommandesAtelier({ builderApi, lectureSeule: enLectureSeule })
  const [parametres] = useSearchParams()
  const pathDepart = useLocation().pathname // ACAL1319 — « Terminer le relevé » y revient (page devis ou atelier)
  const [expertLocal, basculerLocal] = useModeExpert(parametres.get(PARAM_MODE) === 'expert')
  const expert = expertImpose ?? expertLocal
  const basculerExpert = onBasculerExpert ?? basculerLocal

  /* UNE SEULE LECTURE DE L'AGRÉGAT (CAL17), partagée. La fiche et le bouton
     devis parlent de la MÊME vérité : deux lectures, ce serait deux états le
     jour où l'un des deux serait périmé. `relecture` est incrémentée par les
     gestes qui changent cet état (resynchronisation, import de contour) —
     jamais un `setState` posé dans le corps de l'effet (react-hooks v7). */
  const [detail, setDetail] = useState(null)
  const [echecDetail, setEchecDetail] = useState(false) // Lot 69 — la dernière lecture du détail a échoué
  const [relecture, setRelecture] = useState(0)
  /* ACAL942 — l'empreinte du document change à chaque enregistrement : la fiche
     (« Conception enregistrée : Oui ») se relit sans F5. */
  const empreinteDocument = contexte?.geometrie?.empreinte_document ?? null
  // P98-06 — l'atelier rechargé après « Resynchroniser » redit le succès.
  useEffect(() => { redireSuccesDevis(calepinageId) }, [calepinageId])
  useEffect(() => {
    if (!calepinageId) return undefined
    let annule = false
    // `Promise.resolve` : un client qui ne rendrait pas de promesse ne doit pas
    // faire exploser l'effet — l'écran n'affiche alors simplement pas la fiche.
    Promise.resolve(calepinageApi.calepinages.get(calepinageId))
      .then((res) => { if (!annule) { setDetail(res?.data ?? null); setEchecDetail(false) } })
      // Lot 69 — le détail déjà lu de CE calepinage reste à l'écran, marqué « pas à jour » ; jamais celui d'un autre.
      .catch(() => {
        if (annule) return
        setDetail((d) => (d && String(d.id) === String(calepinageId) ? d : null))
        setEchecDetail(true)
      })
    return () => { annule = true }
  }, [calepinageId, relecture, empreinteDocument])
  const relire = () => setRelecture((n) => n + 1)
  // ACAL421 — conception automatique : message du serveur ou du builder, jamais un pan sur refus.
  const [messageAuto, setMessageAuto] = useState('')
  const [rechercheAuto, setRechercheAuto] = useState(false)
  const leadId = calepinage?.lead ?? null
  /* ACAL867 — à l'étape Documents GUIDÉE, « Générer le devis » quitte `cal-atelier-actions` : le rail le
     monte dans l'écran de l'étape (UNE instance visible). L'étape et le mode viennent du rappel `onEtape`. */
  const [etapeVue, setEtapeVue] = useState(null)
  const surEtape = useCallback((vue) => {
    setEtapeVue((avant) => (avant?.etape === vue?.etape && avant?.expert === vue?.expert
      ? avant : { etape: vue?.etape, expert: vue?.expert }))
    onEtape?.(vue)
  }, [onEtape])
  const devisAuRail = etapeVue?.etape === 'documents' && !etapeVue.expert
  // Lot 69 (agricole-atelier) — un lead agricole : le serveur refuse « Générer le devis » (409) ; le bouton principal
  // renvoie au devis agricole (servi : `cible.devis_agricole`), ou à sa création.
  const boutonDevis = estAtelierPompage(contexte) ? <LienDevisAgricole contexte={contexte} className="cal-bouton-or" /> : (
    <BoutonDevis
      calepinageId={calepinageId}
      detail={detail}
      parcours={parcours}
      lectureSeule={enLectureSeule}
      onRecharger={onRecharger}
      onRelire={relire}
      onRafraichir={onRafraichir}
      enregistrerAvant={enregistrerAvant}
      aDesRetouches={aDesRetouches}
      atelierPret={atelierPret}
      actionEtape={devisAuRail}
      // ACAL93 — le verdict SERVEUR (design-context, ACAL36).
      revisionPossible={!!contexte?.revision_possible && contexte?.permissions?.peut_modifier !== false}
      // R41-8 — le devis lié que le serveur dit à jour (design-context, `devis_lie.a_jour`) : l'état se dit, sans inviter.
      devisAJourId={contexte?.calepinage?.devis_lie?.a_jour === true ? contexte.calepinage.devis_lie.id ?? null : null}
      // ACAL351 S-H — devis lié figé (`devis_lie.statut`) : la MÊME phrase que le haut (`phraseDevisFige`), sinon `null`.
      devisFige={phraseDevisFige(contexte)}
      // Lot 55 (point 2) — le geste « Passer outre » du Directeur sur ce devis figé (`conception_franchissable`), sinon `null`.
      passeOutreFige={libellePasseOutreDevisFige(contexte)}
    />
  )
  const lancerConceptionAuto = async () => {
    setRechercheAuto(true)
    setMessageAuto(MSG_EN_COURS)
    const r = await conceptionAuto(leadId, builderApi)
    setRechercheAuto(false)
    setMessageAuto(r.message)
    if (r.ok) relire()
  }

  return (
    <div className="rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-atelier-panneaux">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <span className="flex items-baseline gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Calepinage</p>
          {/* CAL188 — l'en-tête de l'atelier, lu du MÊME champ serveur que la
              fiche devis et la liste (CAL189), jamais recalculé ici. */}
          {/* R2-13 — le devis lié ne suit plus la conception : dit tout de suite (le détail est relu
              à chaque enregistrement) ce que la resynchronisation en fera, selon le statut. */}
          {detail?.layout_stale === true
            ? (
              <span data-testid="cal-devis-perime"
                title="Les chiffres du devis ne correspondent plus à cette conception."
                className={CLASSES_PASTILLE_PERIMEE}>
                {libelleDevisPerime(calepinage?.devis_lie?.statut)}
              </span>
            )
            : (
              <BadgePerime layoutStale={detail?.layout_stale}
                layoutNbPanneaux={detail?.layout_nb_panneaux} />
            )}
        </span>
        {/* Le comparatif des variantes est CONTEXTUEL à ce calepinage : il
            s'ouvre depuis son atelier, jamais depuis une entrée de menu
            permanente qui n'aurait aucun calepinage à désigner. */}
        <Link
          to={`/calepinage/${calepinageId}?onglet=variantes`}
          data-testid="cal-lien-variantes"
          className="text-sm font-semibold text-primary-text underline"
        >
          Comparer les variantes
        </Link>
        {/* CAL53 — la photo de site (CAL52) se cale depuis ici : un item de
            menu permanent n'aurait aucun calepinage à désigner. */}
        <Link
          to={`/calepinage/${calepinageId}?onglet=photos`}
          data-testid="cal-lien-photos-calage"
          className="text-sm font-semibold text-primary-text underline"
        >
          Photos du site
        </Link>
        {/* Coque (22/11) — les écrans de téléphone et le démarrage rapide des réglages, depuis l'atelier. */}
        <Link to={`/calepinage/${calepinageId}/releve`} state={{ depuis: pathDepart }} className="text-sm font-semibold text-primary-text underline">
          Relevé de visite
        </Link>
        <Link to={`/calepinage/${calepinageId}/client`} className="text-sm font-semibold text-primary-text underline">
          Montrer au client
        </Link>
        <Link to="/calepinage/reglages/demarrage-rapide" className="text-sm font-semibold text-primary-text underline">
          Démarrage rapide des réglages
        </Link>
      </div>
      {/* ACAL600 — étape Panneaux, niveau expert seulement ; jamais en lecture seule. */}
      {expert && !enLectureSeule && calepinageId && <ComparerModules calepinageId={calepinageId} />}

      {/* ACAL42 — le bandeau de lecture seule : le motif du serveur. */}
      {enLectureSeule && (contexte?.archive === true && contexte?.permissions?.peut_modifier !== false
        ? (
          <VerrouArchive raison={contexte?.raison_lecture_seule ?? ''} calepinageId={calepinageId}
            onRestaure={onRafraichir ?? onRecharger} />
        )
        : <BandeauVerrou raison={contexte?.raison_lecture_seule ?? ''} sansDroit={contexte?.permissions?.peut_modifier === false} />
      )}

      {/* LA CIBLE, TELLE QUE LE SERVEUR LA SERT. `source` dit d'où elle vient
          (devis lié, factures du lead) : sans elle, personne ne peut savoir si
          le chiffre affiché engage un devis ou n'est qu'une estimation. */}
      {/* ACAL1746 (K-COLONNE-ETROITE, règle d'ACAL1519) — colonnes automatiques : deux lignes de deux dans la colonne
          de ~340 px, quatre côte à côte quand la place y est ; jamais un point de rupture de la fenêtre. */}
      <dl className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-6 gap-y-4 break-words">
        <div>
          <dd className="fig text-lg text-foreground" data-testid="cal-cible-panneaux">
            {/* T4-X3-009 — le compte de la conception NOMME son panneau (« 8 panneaux de 550 W »), jamais un « 8 » nu. */}
            {cible ? valeur(cible.panneaux === null || cible.panneaux === undefined ? null : panneauxDuModule(cible.panneaux, cible.panel_watt)) : 'non renseignée'}
          </dd>
          <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Cible — panneaux</dt>
        </div>
        <div>
          <dd className="fig text-lg text-foreground">{cible ? valeur(cible.kwc === null || cible.kwc === undefined ? null : formatNumber(cible.kwc, { decimals: 2 }), ' kWc') : '—'}</dd>
          <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Cible — puissance</dt>
        </div>
        <div>
          <dd className="fig text-lg text-foreground">{valeur(libelleSourceCible(cible?.source))}</dd>
          <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Source de la cible</dt>
        </div>
        <div>
          {/* ACAL115 — le statut DÉRIVÉ de l'approbation, par son libellé
              servi (agrégat), à défaut le code du contexte. */}
          <dd className="fig text-lg text-foreground" data-testid="cal-atelier-statut">
            {valeur(detail?.statut_libelle ?? calepinage?.statut)}
          </dd>
          <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Statut</dt>
        </div>
      </dl>

      {/* CAL17 — TOUT ce que le serveur publie sur ce calepinage, lu et rendu.
          Silencieuse tant que l'agrégat n'est pas arrivé : jamais une fiche de
          tirets qui aurait l'air de dire « rien à afficher ». */}
      {echecDetail && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 text-xs text-destructive"
          data-testid="cal-fiche-pas-a-jour">
          <span>{detail
            ? 'La fiche affichée n’est pas à jour : la relecture a échoué.'
            : 'La fiche du calepinage n’a pas pu être lue.'}</span>
          <button type="button" onClick={relire}
            className="min-h-11 rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground">
            Réessayer
          </button>
        </div>
      )}
      <FicheCalepinage detail={detail} onRelire={relire}
        archiveServie={contexte?.archive === true} onArchivage={onRafraichir} />

      {!cible && (
        <p className="mt-2 text-xs text-muted-foreground" role="status">
          Aucune cible de puissance connue pour ce calepinage : rattachez un
          devis, ou dessinez librement — rien n'est deviné à votre place.
        </p>
      )}

      {/* CALX1 — LE RAIL D'ONGLETS, sous la fiche : les treize panneaux
          contextuels de ce calepinage, à un clic. Sans `?onglet=` aucun
          panneau n'est ouvert — l'atelier rend ce qu'il rendait hier.
          CALX222 — `builderApi` descend avec lui : c'est le seul chemin par
          lequel un panneau d'onglet peut piloter la scène 3D (« Armer la
          pose »). Hors de la scène, elle vaut `undefined` et le panneau le
          DIT plutôt que d'armer dans le vide. */}
      {/* ACAL23 — le Rail relaie aussi `onRecharger` (l'UNIQUE rechargement de
          l'atelier), la lecture seule effective et `documentVivant` (jeton
          d'écriture + application d'une section à la scène). */}
      <Rail
        calepinageId={calepinageId}
        builderApi={builderApi}
        onRecharger={onRecharger}
        lectureSeule={enLectureSeule}
        documentVivant={documentVivant}
        expert={expert}
        onBasculerExpert={basculerExpert}
        onEtape={surEtape}
        actionDevis={devisAuRail && !dansCoque ? boutonDevis : null}
        dansCoque={dansCoque}
        parcours={parcours}
        contexte={contexte}
      />
      {devisAuRail && dansCoque && portailDevis ? createPortal(boutonDevis, portailDevis) : null}

      {/* L'EMPLACEMENT des panneaux des tâches suivantes. `builderApi`,
          `onRecharger` et `lectureSeule` leur sont passés par l'atelier, pour
          qu'aucune n'ait à aller les rechercher elle-même. */}
      {/* CAL79 — le remplissage prouvé, et son régime annoncé sans flatterie.
          CALX8 — `entreeMoteur` est une FONCTION (CALX3) qui compose le
          document DEPUIS la scène vivante à chaque appel : `RemplissageProuve`
          et `PanneauAllees` attendent un DOCUMENT dans `entree` (ils le postent
          tel quel à `calepinageApi.moteur.calculer`), jamais la fonction elle-
          même. Elle est donc appelée ICI, au rendu de ce panneau — jamais
          mémoïsée au montage — pour que le document reflète la scène la plus
          récente que ce rendu ait vue. */}
      <RemplissageProuve
        entree={builderApi?.entreeMoteur?.() ?? null}
        onAppliquer={builderApi?.appliquerPlan ?? null}
        lectureSeule={enLectureSeule}
      />

      {/* CAL70 — les allées de maintenance et le plateau gratuit du moteur.
          Même appel de `entreeMoteur()` que ci-dessus, même raison. */}
      <PanneauAllees
        entree={builderApi?.entreeMoteur?.() ?? null}
        lectureSeule={enLectureSeule}
        calepinageId={calepinageId}
        builderApi={builderApi}
        documentVivant={documentVivant}
        contraintesSite={detail ? (detail.contraintes_site ?? null) : undefined}
        onContraintesEnregistrees={relire}
      />

      {/* CAL101 — l'aide-mémoire des raccourcis, à portée de « ? ». */}
      <div className="mt-4">
        <RaccourcisAtelier actions={builderApi?.raccourcis ?? {}} annoncer={builderApi?.ecranDesRaccourcis ?? null} />
      </div>

      <div className="mt-5 flex flex-wrap items-start gap-4" data-testid="cal-atelier-actions">
        {devisAuRail ? null : boutonDevis}
        {/* SOLMVP15 — le bouton « Reprendre le contour de l'affaire » (CAL242)
            était posé ici. Son endpoint est parti avec l'app d'appels d'offres,
            qui sort du produit : il n'y a plus d'affaire dont reprendre le
            contour. Le contour de l'atelier n'a pas changé d'un champ
            (`roof_layout.outline`, v2) et le tracé sur carte reste la voie de
            le poser. */}
        {/* ACAL421 — absent en lecture seule, sans lead lié, sans builder, ou si un pan est déjà tracé. */}
        {!enLectureSeule && leadId && builderApi?.ajouterPanDepuisContour && !aDejaUnPan(builderApi) && (
          <button type="button" onClick={lancerConceptionAuto} data-testid="cal-conception-auto"
            disabled={rechercheAuto} aria-busy={rechercheAuto}
            className="text-sm font-semibold text-primary-text underline">
            Conception automatique
          </button>
        )}
        {messageAuto && <p className="text-sm text-muted-foreground" role="status" data-testid="cal-conception-auto-message">{messageAuto}</p>}
        {typeof children === 'function'
          ? children({ calepinageId, contexte, builderApi, lectureSeule: enLectureSeule, onRecharger })
          : children}
      </div>
    </div>
  )
}
