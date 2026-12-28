import { Fragment, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { barreAcces, couleurAccesActive } from '@rooflib/shadingEngine'
import { plageDesAcces } from '@roofpro/legendeAcces'
import { MODULE_PAR_DEFAUT_ATELIER } from '@roofpro/moduleSelect'
import { phraseTaillesDuChiffrage } from '@roofpro/affichageErp' // R26-5 — LE prédicat des deux tailles
import calepinageApi from '../../../../../api/calepinageApi'
import useResource from '../../../../../hooks/useResource'
import { formatKwc, formatNumber, formatPercent } from '../../../../../lib/format'
import { cibleAuModule } from '../../cibleAuModule'
import { estAtelierPompage, libelleApresSourceCible, libelleSourceCible } from '../../contexteAtelier' // T4-X8-012 (une cible) — UNE table de mots pour la source de la cible
import { kwh } from '../../../production/ResultatHeros.helpers'
import { DansPanneau, SurCarte } from '../emplacements'
import { ContexteCoque } from '../contexteCoque'
import { BoutonMarine, CarteFlottante, Icone, Indicateur, Segmente } from '../primitives'
import useTablette from '../useTablette'
import { BESOIN_MAX, chiffreMaxEnAttente, contextePan, garderOmbre, gestes, ombreGardee, phraseTaillesDeLaBande, poseHorsDuDocument, useAttenteBornee, useConstructeur, usePoseVivante } from './panneaux/constructeur'
import ToitTerrasse from './panneaux/ToitTerrasse'
import { jourMois, ligneModule } from './panneaux/formats'
import { useCibleFactures, useCouvertureALaTaille } from './panneaux/lectures'
import ValeurUnite from './panneaux/ValeurUnite'
import { PHRASE_SIMULATION_EN_COURS, PHRASE_SIMULATION_NON_SUIVIE, declarerSource, ecouterResultat, relireResultatPartage, useRelectureTantQueSimulation, usePoseModifiee } from '../../simulationFraiche' // Lot 23 / O-2, O-7
import { mentionDuPlus, partDeLaPosePubliee, partSimuleeALaTaille } from './panneaux/partPubliee' // Rejeu 24 (ACAL2028), lot 60
import { fmtKwc, modulesServis, partNonLue, partSelonLaSimulation, partServie, productionPubliee, productionSelonLaSimulation, publieePourLaPose, simulationARefaire, simulationIncomplete } from './panneaux/sources'
import { SIMULATION_A_REFAIRE, phraseSimulationARefaire } from '../../../production/BandeauProvenanceProduction.helpers' // T4-X2-002
import { partDeLaConceptionDite } from '../../../production/chiffresServis' // Lot 23 — la même lecture que la vue client
import { GESTE_PRODUCTION_NULLE, TITRE_PRODUCTION_NULLE, causesProductionNulle, raisonsProductionNulle } from '../../../production/productionNulle' // Lot 59 (rejeu 25)
import Pourquoi from '../../../commun/Pourquoi' // ACAL1728 — le « ? » unique des chiffres
import { RefusReplie } from '../../../commun/GroupesPretAEnvoyer' // Lot 69 (parcours-suite) — le détail replié d'un refus long
import { useConfirmDialog } from '../../../../../ui/confirm' // ACAL2091 — le cadre de confirmation de l'application
import { Outil } from './EtapeToit'
import { GESTES, estCalepinageAuSol, lireOutils } from './EtapeToit.helpers' // ACAL1728 — Annuler / Rétablir de la barre de carte
import { useCarteSoleilALEntree } from '../../carteSoleilALEntree' // ACAL1981 / ACAL1984
import { PARAM_ONGLET } from '../../onglets'
import PrixARenseigner from '../../../commun/PrixARenseigner'
import CorrectionFiche from '../../../commun/CorrectionFiche'
import { phrasePrixARenseigner, postesDuMotif } from '../../../commun/prixARenseigner.helpers'
import { raisonLectureSeule } from '../../../conflitEcriture'
import { phraseSansTrou } from '../../../commun/phraseServie'

/* Lot 69 (parcours-suite) — le code servi par `cible-factures/` quand un prix de prestation manque
   (`apps/ventes/domain/etude_ci.py::CODE_PRIX_A_RENSEIGNER`) et la ligne courte que la carte dit à sa place. */
const REFUS_PRIX_A_RENSEIGNER = 'prix_a_renseigner'
const LIGNE_PRIX_A_RENSEIGNER = 'Chiffrage indisponible : un prix manque dans les paramètres (à régler par un administrateur)'

/* ============================================================================
   COQUE — L'ÉCRAN DE L'ÉTAPE « PANNEAUX » (maquettes Panneaux et Tablette).
   ----------------------------------------------------------------------------
   Panneau de droite : le modèle de panneau (liste déroulante), « Combien de
   panneaux ? » (deux cartes), le sens de pose, et l'alerte d'ombrage quand le
   constructeur la sert. Sur la carte : la puce des quatre chiffres, la légende
   d'ensoleillement et le lecteur du soleil. Le pied « Raccorder les panneaux → »
   est celui de la coque (prop `action`) : cet écran ne rend aucun second bouton.

   UNE SOURCE PAR CHIFFRE. La pose affichée est lue sur les contrôles du
   constructeur (`panneaux/constructeur.js`) ; « Couvrir la facture » (taille
   tirée des factures, `cible_factures` du design-context), la production
   publiée (`resultat/`) et le module de l'étude électrique
   (`entree-electrique/`) viennent de `panneaux/sources.js`. Un chiffre absent n'est pas affiché ; chaque geste est
   renvoyé au VRAI contrôle (`rp9-*`), qui reste monté et fait foi.
   ========================================================================== */

// La palette bleu nuit → or de la carte d'accès solaire est posée au DÉMARRAGE de l'atelier (useAtelierBoot,
// ACAL1340), jamais ici : l'étape ne fait que la lire (couleurAccesActive) pour sa légende.


// ACAL1807 — un dossier non simulé : la phrase entière (carte, lecteur d'écran) tient sur la poignée en trois mots.
const NON_SIMULEE = /pas encore simulée/

/** ACAL1829 — la ligne d'une carte de taille (« 12 panneaux · 6,96 kWc · ≈ 82 % de la consommation ») : le nombre de chaque
    morceau est dessiné en gras (Archivo), le texte reste celui de la lecture ; le « · » ne se voit pas (l'écart le remplace). */
function Seg({ texte, entier }) {
  const m = /^(≈\s*)?(\d(?:[\d\u00a0\u202f ,.]*\d)?(?:\s%)?)(.*)$/.exec(texte)
  // Un morceau sans chiffre est une PHRASE (« Aucun panneau ne tient… ») : elle se replie, jamais coupée (les chiffres restent d'un bloc).
  if (!m) return <span className="cal-pan-seg-phrase">{texte}</span>
  // ACAL1829 — « de la consommation » s'abrège à l'œil (« de la conso. ») pour que la carte reste à 78 px ; le mot reste entier.
  // L93 — à la tablette la part a sa propre ligne (maquette) : écrite en entier.
  const fin = !entier && m[3] === ' de la consommation'
    ? <>{' de la conso'}<span className="sr-only">mmation</span><span className="cal-pan-abrege" aria-hidden="true" /></> : m[3]
  return <span>{m[1]}<b>{m[2]}</b>{fin}</span>
}
function Ligne({ texte, cache, entier = false }) {
  return texte.split(' · ').map((seg, i) => (
    <Fragment key={seg}>
      {i > 0 && <span className="cal-pan-sep"> · </span>}
      {seg === cache ? <span className="sr-only">{seg}</span> : <Seg texte={seg} entier={entier} />}
    </Fragment>
  ))
}

/** ACAL1829 — la vignette du panneau de la liste (maquette Panneaux) : un module vertical générique, peint aux jetons. */
function Vignette() {
  return (
    <svg className="cal-pan-vignette" width="26" height="44" viewBox="0 0 30 56" aria-hidden="true">
      <rect className="cal-vig-cadre" width="30" height="56" rx="1.5" />
      <rect className="cal-vig-cellules" x="1.4" y="1.4" width="27.2" height="53.2" rx="0.6" />
      <path className="cal-vig-grille" d="M6 1.4v53.2M10.5 1.4v53.2M15 1.4v53.2M19.5 1.4v53.2M24 1.4v53.2M1.4 10h27.2M1.4 19h27.2M1.4 37h27.2M1.4 46h27.2" />
      <path className="cal-vig-barre" d="M1.4 28h27.2" />
      <path className="cal-vig-reflet" d="M1.4 1.4h14L1.4 26z" />
    </svg>
  )
}

const compte = (n) => (n === 1 ? '1 panneau' : `${n} panneaux`)

/** ACAL1749 — des panneaux posés dont la puissance LUE sur le constructeur est nulle (document sans `modules[]`, aucun module
    sur le pan) : jamais « 0,00 kWc » à côté de « 148 panneaux » — la puissance dit « module à choisir » (le choix est
    « Panneau » ci-dessus) ; aucune puissance n'est recalculée ici. */
const PUISSANCE_NULLE = /^0(?:[.,]0+)?\s*kWc$/
const MODULE_A_CHOISIR = 'module à choisir'
function sansPuissanceNulle(figures, site = null) {
  const nulle = PUISSANCE_NULLE.test((figures?.kwc ?? '').trim())
  // La carte du constructeur ne compte que les PANS : un site posé au sol / sous ombrière lit « 0 panneaux · 0,00 kWc »
  // alors que le document en porte (`site`, `totalPose`). Puissance omise, phrase des deux tailles retirée (elle citait 0,00).
  const posee = figures?.panneaux > 0 || site?.panneaux > 0
  if (!figures || !nulle || !posee) return figures
  const tailles = /(?:^|[^\d.,])0(?:[.,]0+)?\s*kWc/.test(figures.tailles ?? '') ? null : figures.tailles
  return { ...figures, tailles, kwc: figures.panneaux > 0 ? MODULE_A_CHOISIR : null }
}
const selectData = { select: (r) => r?.data ?? null }
const sansParenthese = (t) => (t ?? '').replace(/\s*\([^)]*\)\s*$/, '')

/** Les lectures servies de l'écran, par l'outil commun `useResource` (une lecture chacune ; résultat relu à
    chaque enregistrement). */
function useServi(calepinageId, enregistreLe, servi = null, attendre = false) {
  // La taille des factures : l'accesseur PARTAGÉ avec l'étape Toit (trois états ; le design-context de l'atelier,
  // `ecranProps.contexte`, prime — relu ici seulement sans lui, REP-995).
  const facture = useCibleFactures(calepinageId, servi, { attendre })
  // Lot 61 (R26-1, cause 2) — la liste et sa table `panneaux_selon_watt` (vide sans conception) : relue quand la conception
  // PARAÎT ou change (`conceptionLue`, la version servie) ; l'ancienne liste reste affichée pendant la relecture.
  const lu = useResource((p) => calepinageApi.calepinages.modulesDisponibles(p.id)
    .then((r) => ({ data: r?.data, conception: p.conception })), { id: calepinageId, conception: facture.conceptionLue }).data
  const catalogue = lu?.data
  const tableEnRelecture = facture.conceptionLue != null && lu?.conception !== facture.conceptionLue
  const entree = useResource((id) => calepinageApi.calepinages.entreeElectrique(id), calepinageId, selectData).data
  const lectureResultat = useResource((p) => calepinageApi.calepinages.resultat(p.id), { id: calepinageId, enregistreLe },
    selectData)
  const sourceResultat = `${calepinageId ?? ''}|${enregistreLe ?? ''}`
  // Lot 24 / O-7 — la relecture commune (publiée aux autres écrans) remplace la lecture du chargement dès qu'elle a servi.
  const [relu, setRelu] = useState(null)
  const resultat = relu?.source === sourceResultat ? relu.data : lectureResultat.data
  // Lot 23 / O-7 — la simulation partie seule à l'enregistrement est DITE en file par le serveur : la bande le dit (jamais
  // « à refaire ») et relit `resultat/` d'elle-même, tant que le serveur la dit en cours.
  const simulationEnCours = resultat?.simulation_automatique?.en_cours === true
  // La version de la pose que cette bande affiche devient celle que toutes les relectures servent (le Total du constructeur
  // en donne une autre chaîne pour la même pose : `declarerSource` ne les départage qu'à CHAQUE changement).
  const sourceRef = useRef(sourceResultat)
  useEffect(() => { sourceRef.current = sourceResultat })
  useEffect(() => { declarerSource(calepinageId, sourceResultat) }, [calepinageId, sourceResultat])
  // Un résultat relu par un autre écran (le Total du constructeur) est celui de la pose affichée ici : la bande l'écoute.
  useEffect(() => ecouterResultat(calepinageId, (data) => setRelu({ source: sourceRef.current, data })), [calepinageId])
  const relireResultat = useCallback(async () => {
    const rep = await relireResultatPartage(calepinageId)
    // Une réponse reçue après un enregistrement (version de la pose dépassée) porte l'ancienne simulation : jamais rangée.
    if (sourceRef.current !== sourceResultat) return
    setRelu({ source: sourceResultat, data: rep?.data ?? null })
  }, [calepinageId, sourceResultat])
  const relectureArretee = useRelectureTantQueSimulation(simulationEnCours, relireResultat, sourceResultat)
  return {
    leadId: facture.leadId,
    facture,
    cible: facture.cible,
    couvertureDevis: facture.couvertureDevis, // ACAL1613
    motifFacture: facture.refus || facture.motif,
    refusFacture: facture.refus,
    refusCode: facture.refusCode, // Lot 69 (parcours-suite)
    prixManquants: facture.prixManquants ?? [], // Lot 73 (P87-1)
    refusChamp: facture.refusChamp, refusObjet: facture.refusObjet, // Lot 73 (P87-4)
    tailleSouhaitee: facture.tailleSouhaitee, // R6-N4
    factureSaisie: facture.factureSaisie,
    entrees: Array.isArray(catalogue?.modules) ? catalogue.modules : [],
    // D-ACAL-169 (rejeu 2) — pourquoi un pan neuf ne part pas du panneau « Par défaut » : la phrase servie, telle quelle.
    departExplication: catalogue?.module_de_depart?.explication ?? null,
    // Lane E9 — la taille de la conception comptée dans chaque puissance de la liste (`modules-disponibles/`).
    panneauxSelonWatt: catalogue?.panneaux_selon_watt ?? {},
    tableEnRelecture, // R26-1 — la carte dit « calcul en cours », jamais muette
    kwcSelonWatt: catalogue?.kwc_selon_watt ?? {}, // T4-X8-011 — le kWc de ce compte dans ce module, servi
    servis: modulesServis(entree),
    publiee: productionPubliee(resultat),
    // D-ACAL-86 — un seul chiffre de production : tant que `resultat/` n'a pas répondu, celui de la conception va changer.
    resultatEnAttente: !!lectureResultat.loading && resultat == null,
    // Lot 69 (tablette) — la lecture a ÉCHOUÉ (et aucune relecture n'a servi) : « Calcul en cours » retombe, la puce dit l'échec et
    // offre « Réessayer » (la même lecture), jamais un calcul qui ne finit pas.
    resultatEchec: !lectureResultat.loading && !!lectureResultat.error && resultat == null,
    relireResultatEchoue: lectureResultat.refetch,
    resultat, // ACAL1728 — les valeurs des « ? » de la production publiée
    aRefaire: simulationARefaire(resultat), // T4-X2-002
    simulationEnCours, // Lot 23 / O-7
    relectureArretee, // la relecture s'est arrêtée (erreur définitive) : la bande le dit
    incomplete: simulationIncomplete(resultat), // ACAL1914 — la simulation dit son chiffre à côté de l'estimation
    // T4-X7-002 — la simulation de la pose a trouvé un ÉCART RÉEL avec la conception (`taux_source: 'autre_installation'` :
    // autre puissance, ou batterie d'un seul côté) : sa part de la consommation ne se lit plus à côté de cette pose. Seul ce
    // signal la tait (`'pose'` = aucun taux de conception, résultat rangé sans clé : comme avant).
    // R77 — idem quand la simulation SERT la part « non calculée » (taux null et motif) : la carte ne dit pas « ≈ N % » à côté.
    // Lot 23 — lu par LE sélecteur partagé avec « Montrer au client » (`chiffresServis.js`).
    partDeLaConception: partDeLaConceptionDite(resultat),
  }
}

/** R104-2 — des panneaux sont POSÉS mais aucun module n'est écrit sur le pan : la carte dit le module de la pose, celui que le
    serveur donne à ce pan (`modules_par_pan`, le même que l'étude électrique et le schéma), jamais « Module par défaut ».
    Un pan ouvert parmi plusieurs ne lit que SA ligne. Rien de servi (ou pas encore lu) : le modèle est dit non choisi. */
function modulePose(panneaux, fiche, servis, pan) {
  const poses = pan ? servis.filter((x) => x.pans.includes(pan.nom)) : servis
  if (poses.length === 1) {
    const f = poses[0].produitId == null ? null : fiche(`produit-${poses[0].produitId}`)
    return { nom: poses[0].designation, ligne: f ? ligneModule(f) : '' }
  }
  if (poses.length > 1) return { nom: `${poses.length} modèles`, ligne: poses.map((x) => x.designation).join(' · ') }
  return { nom: 'Modèle des panneaux posés non choisi', ligne: `${compte(panneaux)} ${panneaux > 1 ? 'posés' : 'posé'}`, aucun: true }
}

/** Ce que la carte du modèle affiche : le choix vivant du constructeur (le module écrit sur le pan). Sans module sur
    le pan ni panneau posé (posé : `modulePose`) : l'état honnête, LE MÊME sur toutes les tailles et quel que soit l'état des lectures (« Aucun panneau
    choisi sur ce toit » + le module par défaut AVEC LEQUEL l'atelier calcule — c'est lui qui fait la puissance de la
    puce) ; ce que l'étude électrique utilise est dit à part, sous la liste (`noteEtude`), quand il est servi — jamais
    le défaut présenté comme le panneau du projet, jamais une phrase qui change selon la vitesse du réseau (H2). */
function moduleAffiche(module, fiches, servis, pan = null, panneaux = 0) {
  const fiche = (id) => fiches.get(id)?.module ?? null
  if (module.valeur) {
    const o = module.options.find((x) => x.valeur === module.valeur)
    return { nom: fiche(module.valeur)?.libelle ?? o?.libelle ?? '', ligne: ligneModule(fiche(module.valeur)), enStock: fiches.get(module.valeur)?.en_stock === true }
  }
  if (panneaux > 0) return modulePose(panneaux, fiche, servis, pan)
  const defaut = ligneModule(MODULE_PAR_DEFAUT_ATELIER)
  const utilise = servis.length > 1
    ? `${servis.length} modèles (${servis.map((x) => x.designation).join(' · ')})` : (servis[0]?.designation ?? '')
  // M1 — un autre pan porte la pose : la carte nomme le pan ouvert et dit le module posé là-bas (quand sa fiche est lue),
  // jamais « Module par défaut · 720 W » seul à côté de panneaux de 715 W posés.
  const ailleurs = (pan?.autres ?? []).map((a) => [`${compte(a.panneaux)} sur ${a.nom}`, fiche(a.moduleId)?.libelle].filter(Boolean).join(' : '))
  return {
    nom: pan ? `Aucun panneau choisi sur ${pan.designation}` : 'Aucun panneau choisi sur ce toit',
    ligne: ailleurs.length > 0 ? ailleurs.join(' · ') : ['Module par défaut', defaut].filter(Boolean).join(' · '),
    noteEtude: utilise ? `L’étude électrique utilise : ${utilise}.` : '',
    aucun: true,
  }
}

function ChoixModule({ etat, entrees, servis, lectureSeule, raisonLecture = null, g }) {
  const [ouvert, setOuvert] = useState(false)
  const tablette = useTablette()
  const { module } = etat
  const fiches = new Map(entrees.map((e) => [e.module.id, e]))
  const options = module.present ? module.options
    : [{ valeur: '', libelle: MODULE_PAR_DEFAUT_ATELIER.libelle, grise: false }]
  const fiche = (valeur) => (valeur ? fiches.get(valeur)?.module : MODULE_PAR_DEFAUT_ATELIER)
  const nom = (o) => fiches.get(o.valeur)?.module.libelle ?? sansParenthese(o.libelle)
  const affiche = moduleAffiche(module, fiches, servis, etat.pan, etat.figures?.panneaux)
  // La mention du script qui répète le module par défaut n'est pas redite ; « à confirmer » et la synthèse le sont.
  // Lot 64 (ACAL1829) — « Module posé : X. » quand X est le nom de la carte ne redit rien (maquette v2 : aucune ligne).
  // Lot 69 (ACAL2159) — aucun pan sélectionné sur la carte : la carte reste visible, désactivée, et dit le geste.
  const sansPan = module.present && module.panActif === false
  const redite = module.mention === `Module posé : ${affiche.nom}.`
  const mention = module.mention && !redite && !module.mention.startsWith(MODULE_PAR_DEFAUT_ATELIER.libelle) ? module.mention : ''
  const choisir = (valeur) => {
    g.module(valeur)
    setOuvert(false)
  }
  return (
    <div className="cal-pan-section" data-testid="cal-panneaux-module">
      <span id="cal-pan-module-etiquette" className="cal-pan-titre">Panneau</span>
      <div className="cal-pan-liste-hote">
        <button id="cal-pan-module" type="button" className="cal-pan-module" aria-haspopup="listbox" aria-labelledby="cal-pan-module-etiquette cal-pan-module"
          aria-expanded={ouvert} disabled={lectureSeule || !module.present || sansPan} title={raisonLecture ?? affiche.nom}
          onClick={() => setOuvert((o) => !o)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOuvert(false) }}>
          <Vignette />
          <span className="cal-pan-module-texte">
            <span className="cal-pan-module-nom">{affiche.nom}</span>
            {/* ACAL1298 — maquette v2 : point vert et « En stock » devant la ligne, seulement quand le stock SERVI le dit (D-ACAL-71). */}
            {affiche.ligne && (
              <span className="cal-pan-module-ligne" data-en-stock={affiche.enStock ? '1' : undefined}>
                {[affiche.enStock ? 'En stock' : '', affiche.ligne].filter(Boolean).join(' · ')}
              </span>
            )}
          </span>
          <Icone nom="chevron" taille={18} epaisseur={2} />
        </button>
        {ouvert && (
          <ul role="listbox" aria-label="Modèles de panneaux" className="cal-pan-options"
            onKeyDown={(e) => { if (e.key === 'Escape') setOuvert(false) }}>
            {options.map((o) => {
              const entree = fiches.get(o.valeur)
              const intitule = <span className="cal-pan-module-nom">{nom(o)}</span>
              return (
                <li key={o.valeur || 'defaut'} role="option" aria-selected={o.valeur === module.valeur}>
                  <button type="button" disabled={o.grise} onClick={() => choisir(o.valeur)}
                    className="cal-pan-option">
                    {/* D-ACAL-169 — le panneau par défaut de la société (désigné au stock, servi `par_defaut`) porte une pastille. */}
                    {entree?.par_defaut
                      ? <span className="cal-pan-option-tete">{intitule}<span className="cal-pan-badge" data-testid="cal-pan-par-defaut">Par défaut</span></span>
                      : intitule}
                    <span className="cal-pan-module-ligne">
                      {o.grise ? (entree?.motif || 'fiche produit incomplète') : [entree?.en_stock ? 'En stock' : '', ligneModule(fiche(o.valeur))].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {affiche.noteEtude && <p className="cal-pan-note" data-zone="module-etude">{affiche.noteEtude}</p>}
      {sansPan && !lectureSeule && (
        <p className="cal-pan-note" data-zone="module-sans-pan">Sélectionnez un pan sur la carte pour choisir son module.</p>
      )}
      {affiche.aucun && !lectureSeule && !sansPan && (
        <p className="cal-pan-note" data-zone="aucun-module">{`Choisissez le panneau de ${etat.pan ? 'ce pan' : 'ce toit'} dans la liste.`}</p>
      )}
      {/* L93 (ACAL1835) — tablette : la phrase du module prenait quatre lignes ; une seule, entière au toucher. */}
      {mention && (tablette && mention.length > 48 ? (
        <details className="cal-pan-part-omise" data-zone="module-mention"><summary>{mention}</summary><p>{mention}</p></details>
      ) : <p className="cal-pan-note">{mention}</p>)}
      {module.erreur && <p role="alert" className="cal-pan-erreur">{module.erreur}</p>}
    </div>
  )
}

/** Lane E9 (T4-X2-001 / T4-X9-005) — la cible comptée dans le module CHOISI : la conception est une PUISSANCE ; un module
    d'une autre puissance en pose le compte SERVI (`panneaux_selon_watt`, la règle du moteur — jamais calculé ici), et la
    carte dit les deux. Module absent de la table : la puissance seule, aucun compte (`panneaux: null`).
    T4-X8-011 — le compte ET son kWc (`kwc_selon_watt`, servi) vont ensemble : `kwc` devient celui du module posé ; la
    conception est dite dans sa propre phrase (`conception`). Fiche du module pas (encore) lue : la puissance que le
    constructeur POSE (`wattPose`, « 5 × 710 W ») — jamais le compte de la conception sous un module d'une autre taille. */
function cibleDuModule(cible, module, entrees, servi, wattPose) {
  // Aucun module choisi sur le pan : rien à convertir (la carte garde la taille de la conception, comme avant).
  if (!cible || !module?.valeur) return cible
  const fiche = entrees.find((e) => e.module.id === module.valeur)?.module
  const auModule = cibleAuModule({ panneaux: cible.panneaux, kwc: cible.kwc, wattConception: cible.moduleWc },
    fiche?.pmaxWc ?? wattPose, servi.panneauxSelonWatt, servi.kwcSelonWatt)  // T4-X3-009 : LE lecteur unique de l'atelier
  if (!auModule?.convertie) return cible
  // D-ACAL-110 (rejeu R5B, 26/11) — le module choisi n'est pas celui de la conception : la phrase le DIT d'abord, avec ce
  // que cela change au nombre de panneaux (compte SERVI `panneaux_selon_watt`, jamais calculé ici), puis la conception.
  const watt = `${formatNumber(auModule.watt)} W`
  const ecart = auModule.panneaux == null ? `Ce panneau de ${watt} n’est pas celui de la conception du lead.`
    : auModule.panneaux === cible.panneaux
      ? `Ce panneau de ${watt} n’est pas celui de la conception du lead ; le nombre de panneaux reste ${auModule.panneaux}.`
      : `Ce panneau de ${watt} n’est pas celui de la conception du lead : il en faut ${auModule.panneaux} au lieu de ${cible.panneaux}.`
  // Lot 22 reprise (ACAL1900) — `cible` est la taille des FACTURES (`cible_factures`), plus la conception : après une pose
  // enregistrée, la conception relancée compte la pose (16) et la cible reste les factures (8). La phrase dit donc ce que
  // ce nombre EST, avec le mot de la table des sources (« d’après les factures du lead »), jamais « la conception compte ».
  return { ...cible, panneaux: auModule.panneaux, watt: auModule.watt, kwc: auModule.kwcModule,
    conception: `${ecart} D’après ${libelleApresSourceCible('factures')} : ${auModule.conception}${cible.kwc != null ? `, ${formatKwc(cible.kwc)}` : ''}.` }
}

/** Lot 22 reprise (critique de 21c61e569) — la cause d'un toit où rien ne tient, telle que l'outil de pose l'a MESURÉE
    (`apps/web/src/scripts/roofPro11/motifPanVide.ts::causeDuPanVide` / `motifPenteNord`) et écrite dans la note du besoin
    (`optimizer.ts::syncNeedControl` : « … — Aucun module : <cause>. On pose 0. », cause sans point final) ; `null` quand la
    note n'en porte aucune (cause « inconnue » : « Aucun module posé — … », ou ancienne note « (toit ou obstacles) »). */
const CAUSE_TOIT_VIDE = /Aucun module : ([^.]+)/
/** M1 — le pan OUVERT est nommé quand le toit en a plusieurs (`contextePan`) : « ce toit » disait faux, un autre pan portait la pose. */
const rienNeTient = (pan) => (pan ? `Sur ${pan.designation} : aucun panneau ne tient` : 'Aucun panneau ne tient sur ce toit')
const avecAilleurs = (phrase, pan) => (pan?.ailleurs ? `${phrase.replace(/\.$/, '')} · ${pan.ailleurs}` : phrase)
function causeDuToitVide(note) {
  const trouve = CAUSE_TOIT_VIDE.exec(note ?? '')
  return trouve ? trouve[1].trim() || null : null
}

/** Lot 73 (sol-guide-2) — un calepinage AU SOL : la recommandation de toiture « Couvrir la facture » n'a rien à voir avec le
    champ posé ; l'écran dit ce qui est posé et mène à l'onglet « Terrain ». Le nombre n'est dit que s'il est connu. */
function ChampAuSolPose({ panneaux }) {
  const [parametres, setParametres] = useSearchParams()
  const ouvrir = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, 'terrain')
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  return (
    <p className="cal-pan-note" data-testid="cal-panneaux-champ-sol">
      {panneaux > 0 ? `Champ au sol : ${panneaux} ${panneaux === 1 ? 'panneau posé' : 'panneaux posés'} par l’onglet « Terrain ».` : 'Champ au sol : les panneaux se posent par l’onglet « Terrain ».'}
      {' '}
      <button type="button" className="cal-pan-lien" data-testid="cal-panneaux-champ-sol-ouvrir" onClick={ouvrir}>
        Ouvrir l’onglet « Terrain »
      </button>
    </p>
  )
}

const KWC_CHIFFRE = /^\d.*kWc$/ // une puissance, jamais une phrase (« module à choisir ») : elle, elle reste affichée

function CombienDePanneaux({ calepinageId, etat, servi, lectureSeule, raisonLecture = null, g, builderApi = null, poseModifiee = false, chiffrage = null, solPose = null, pompage = false }) {
  const tablette = useTablette()
  const solSeul = solPose != null
  const sansFacture = solSeul || pompage // P99-05 — un pompage n'a pas de facture d'électricité
  const { besoin, figures, memoire } = etat
  // Lot 93 — d'autres pans portent des panneaux : ce que l'outil compte (pan ouvert) le dit, du mot de la bande (« ce pan »).
  const portee = etat.pan?.autres?.length ? 'ce pan' : null
  const cible = cibleDuModule(servi.cible, etat.module, servi.entrees, servi, figures.watt)
  // La carte choisie est celle de la cible ACTUELLE ; ni l'une ni l'autre → « Pose actuelle : N panneaux · kWc ».
  // Lot 69 — la carte n'est choisie que si la POSE suit la facture (sa taille, ou tout ce qui tient) : besoin resté à 12 mais
  // 2 panneaux posés (pose libre, retraits) ⇒ carte non choisie, et son clic repose la taille de la facture.
  const poseALaFacture = !(figures.panneaux > 0) || !cible
    || figures.panneaux === Math.min(cible.panneaux, besoin?.tiennent ?? Infinity)
  const factureChoisie = !!cible && besoin?.valeur === cible.panneaux && poseALaFacture
  const max = etat.max && !factureChoisie
  // La taille des factures n'est promise que si elle tient sur le toit : « seuls N tiennent » (note du constructeur).
  const tient = cible && besoin?.tiennent != null && besoin.tiennent < cible.panneaux ? besoin.tiennent : null
  // T4-X8-012 (une cible) — la cible dite comme la note du constructeur (« N posés / T cible (source) · k de moins que la cible ») :
  // ce qui tient, LA cible et sa source (`cible_factures` n'est servie que pour une cible tirée des factures), l'écart.
  const sourceCible = libelleSourceCible('factures')
  // ACAL1749 (D5) — rien ne tient sur le contour (tracé qui n'est pas sur la carte) : la carte le dit et nomme l'étape où le
  // corriger, jamais « 0 panneaux · 0,00 kWc » à côté des modules posés comptés en tête.
  // Lot 22 reprise (critique de 21c61e569) — la carte ne désigne une cause que si l'outil de pose l'a MESURÉE (retrait de
  // rive, obstacles, seuil solaire, module trop grand, pan au nord : `causeDuToitVide`) ; sinon elle ne l'invente pas —
  // jamais « vérifiez ce contour » sur un contour juste (toit de 3 × 1,5 m vidé par un retrait de 0,80 m).
  const cause = tient === 0 ? causeDuToitVide(besoin?.note) : null
  // F3 — le kWc des panneaux qui tiennent, à la puissance d'UN panneau (comme « Le plus ») : le prorata donnait 10,7249… (10,72).
  const wattCible = cible?.watt ?? cible?.moduleWc
  const kwcTient = !(tient > 0) ? null : wattCible > 0 ? (tient * wattCible) / 1000 : cible.kwc != null ? (cible.kwc * tient) / cible.panneaux : null
  const ligneTaille = tient == null ? null : tient === 0 ? [
    cause ? `${rienNeTient(etat.pan)} : ${cause}` : `${rienNeTient(etat.pan)} avec les réglages actuels (retraits, obstacles, taille du module)`,
    `${cible.panneaux} cible (${sourceCible})`, etat.pan?.ailleurs || null,
  ].filter(Boolean).join(' · ') : [
    compte(tient), kwcTient != null ? fmtKwc(kwcTient) : null, portee,
    `${cible.panneaux} cible (${sourceCible})`, `${cible.panneaux - tient} de moins que la cible`,
  ].filter(Boolean).join(' · ')
  // ACAL1917 / ACAL1514 — LA part de la consommation de chaque carte, SERVIE à SA taille par une seule fonction serveur (part
  // autoconsommée, bilan horaire de la simulation rangée) : « Couvrir la facture » lit `cible_factures.couverture_pct`, une
  // taille d'un autre kWc (module converti, « Le plus de panneaux ») `couverture/?kwc=`. Jamais lue sur la pose posée (elle
  // ne dépend ni du clic ni du rechargement), jamais un prorata ici ; omise, la carte dit le motif servi ; en vol, rien.
  // Relecture p2 (B5) — T4-X7-002 / R77 (`partDeLaConceptionDite`) ne s'applique plus aux cartes : le serveur ne sert leur
  // part que du bilan horaire rangé (`couverture_du_socle`), `omis` avec le motif de la simulation quand celle-ci ne calcule
  // pas la part ou que la consommation n'est pas horaire (agricole / pompage sans courbe), jamais un taux de la conception.
  // La règle reste UNE par chiffre : `PuceResume` la garde pour la part de la pose posée (`figures.couverture`).
  // Lot 60 — une carte à la taille de la pose simulée À JOUR dit LA part de Résultats (`partSimuleeALaTaille`), aucune autre.
  // F28-3 — la carte qui compte les panneaux POSÉS (servis) est la pose, quel que soit le kWc qu'elle dit.
  // ACAL1917 — seule une part DITE (un pourcentage) vaut pour la carte : la simulation d'une pose d'une autre taille que la
  // conception (27 panneaux enregistrés, conception de 12) n'en dit aucun (« autre taille ») ; la carte lit alors sa part à SA
  // taille (`cible_factures.couverture_pct`, `couverture/?kwc=`), jamais une part perdue au rechargement.
  const simuleeA = (kwc, carte) => {
    const dite = poseModifiee ? null : partSimuleeALaTaille(servi.resultat, chiffrage, kwc, carte)
    return dite?.texte ? dite : null
  }
  const convertie = Boolean(cible && servi.cible && cible.kwc !== servi.cible.kwc)
  const simuleeFacture = simuleeA(cible?.kwc, { panneaux: cible?.panneaux, watt: cible?.watt ?? cible?.moduleWc })
  const lueFacture = useCouvertureALaTaille(calepinageId, convertie && !simuleeFacture ? cible.kwc : null)
  // Lot 69 (parcours, point 14) — demandée et pas encore lue (en vol, en échec) : la carte le dit (`partNonLue`), jamais muette.
  // ACAL1917 (rejeu) — sans simulation à jour, la carte dit l'état de la simulation (en cours, ou ce qu'elle attend), jamais
  // « lancez la simulation » pendant qu'elle tourne ni quand elle attend un matériel.
  const partFacture = partSelonLaSimulation(simuleeFacture ?? (convertie
    ? partServie(lueFacture.donnees?.couverture_pct, lueFacture.donnees?.motif) ?? partNonLue(lueFacture, cible.kwc)
    : partServie(cible?.couverture, cible?.couverture?.motif)), servi.resultat)
  // ACAL1613 — le devis (méthode du devis, servie) annonce un autre pourcentage que la part dite par la carte : à plus d'un
  // point d'écart, la carte le dit à côté ; à 1 point ou moins, sans devis ou sans part dite : rien.
  const devis = servi.couvertureDevis
  const mentionDevis = partFacture?.pct != null && typeof devis?.valeur === 'number' && Math.abs(devis.valeur - partFacture.pct) > 1
    ? `le devis annonce ${formatNumber(devis.valeur, { maxDecimals: 1 })} %${devis.mention ? ` (${devis.mention})` : ''}` : null
  // ACAL1331 — lead sans position : la cible des factures arrive APRÈS le premier rendu (le calcul de la conception finit
  // plus tard). La pose de départ (« le plus de panneaux ») suit alors la facture, UNE fois ; un choix fait à la main
  // (carte « Le plus de panneaux », retrait d'un panneau → la pose n'est plus « le plus ») n'est jamais remplacé.
  // Lot 18 (pose écrasée) — seulement pour un document VIERGE dont la pose n'est pas tenue, dit par le constructeur
  // (`tailleAutoPermise`, la seule définition) : une pose enregistrée qui remplit le toit n'est jamais re-posée.
  const calculVu = useRef(false)
  const aLaMain = useRef(false)
  const calculEnCours = servi.facture.calculEnCours
  const cibleServie = cible?.panneaux
  const departEditable = Boolean(besoin?.editable)
  const permise = builderApi?.tailleAutoPermise
  const { confirm } = useConfirmDialog()
  // ACAL2091 (D-ACAL-277) — pendant le calcul de la taille conseillée, « Le plus de panneaux » DEMANDE avant de remplir
  // le toit : remplir maintenant, ou attendre la taille (refuser ne touche pas à la pose, la taille auto reste possible).
  const choisirLePlus = async () => {
    // B35 — déjà choisie : rien à refaire, sauf une pose seulement affichée, que le clic fait entrer dans le document.
    if (max && !etat.horsDocument) { aLaMain.current = true; return }
    // relecture en vol comprise (`tailleInconnue`, jamais `calculEnCours` qui retombe à faux pendant une relecture).
    if (servi.facture.tailleInconnue && !(await confirm(CONFIRMATION_REMPLIR_LE_TOIT))) return
    aLaMain.current = true
    g.besoin(BESOIN_MAX)
  }
  useEffect(() => {
    if (calculEnCours) calculVu.current = true
    if (!calculVu.current || aLaMain.current || lectureSeule || typeof permise !== 'function') return
    if (cibleServie > 0 && departEditable && etat.max) {
      aLaMain.current = true
      if (permise() === true) g.besoin(cibleServie)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculEnCours, cibleServie, departEditable, etat.max, lectureSeule, permise])
  // ACAL2022 (T4-X2-001) — la carte dit la taille de la CONCEPTION (son nombre de panneaux et SON kWc, nommée) : jamais un nombre
  // de panneaux à côté du kWc d'un autre module ; la pose posée se dit à part (« Posé : … »).
  // T4-X8-011 — un module d'une autre puissance : la ligne dit LE compte servi pour ce module et SON kWc servi (« 6 panneaux
  // de 710 W · 4,26 kWc »), la conception sa propre phrase complète, sous la ligne ; sans compte servi : la phrase seule.
  const ligneConversion = cible?.conception && cible.panneaux
    ? [`${compte(cible.panneaux)} de ${formatNumber(cible.watt)} W`, cible.kwc != null ? formatKwc(cible.kwc) : null, partFacture?.texte, mentionDevis]
      .filter(Boolean).join(' · ')
    : null
  // ACAL1749 — jamais « 0 panneaux · 0,00 kWc » : une cible sans panneau (pose au sol / sous ombrière, le pan n'en porte aucun)
  // ne dit aucune ligne de taille ; la puissance nulle est omise.
  const ligneFacture = cible?.panneaux > 0 && (cible.conception ? (ligneTaille ?? ligneConversion) : (ligneTaille ?? [
    compte(cible.panneaux), cible.kwc > 0 ? fmtKwc(cible.kwc) : null, sourceCible,
    partFacture?.texte, mentionDevis,
  ].filter(Boolean).join(' · ')))
  const posee = factureChoisie && cible && figures.panneaux > 0 && figures.kwc
    && (figures.panneaux !== cible.panneaux || (cible.kwc != null && figures.kwc !== fmtKwc(cible.kwc)))
    ? ['Posé : ' + compte(figures.panneaux), figures.kwc, portee].filter(Boolean).join(' · ') : null
  // « Le plus de panneaux » : ses chiffres dès l'ouverture — ce que le constructeur dit tenir × la puissance du module
  // qu'il pose (`figures.watt`), jamais une seconde formule ; la mémoire prime quand la carte a été posée.
  const parTenue = besoin?.tiennent ? {
    panneaux: besoin.tiennent,
    kwc: figures.watt ? fmtKwc((besoin.tiennent * figures.watt) / 1000) : null,
  } : null
  // Lot 59 — la carte EST la pose et sa simulation est à jour : ses chiffres et sa part sont ceux de la pose SIMULÉE (la taille de
  // Résultats, `resultat.pose`) ; le DOM compte le pan actif au watt du document, le serveur tous les pans à la fiche du stock.
  const r = servi.resultat
  const poseServie = max && !poseModifiee && r?.simule === true && r.simulation_perimee === false
    && r.pose?.total_modules > 0 && r.pose.kwc > 0 ? r.pose : null
  const figuresMax = poseServie ? { panneaux: poseServie.total_modules, kwc: fmtKwc(poseServie.kwc) }
    : max ? figures : (memoire.max ?? parTenue)
  // ACAL1917 — sa part : `couverture/?kwc=` à SON kWc, posée ou non.
  // En attendant `resultat/`, la carte posée ne demande rien (jamais une part du DOM dite puis remplacée).
  const kwcMax = poseServie ? poseServie.kwc : max && !poseModifiee && servi.resultatEnAttente ? null
    : figuresMax?.panneaux && figures.watt ? (figuresMax.panneaux * figures.watt) / 1000 : null
  const simuleeMax = simuleeA(kwcMax, { panneaux: kwcMax == null ? null : figuresMax?.panneaux })
  const lueMax = useCouvertureALaTaille(calepinageId, simuleeMax ? null : kwcMax)
  // L93J (ACAL1917) — choisir l'autre carte fait relire la part à cette MÊME taille : la dernière dite pour elle, sur la même
  // simulation, reste affichée pendant la lecture (elle s'effaçait plusieurs secondes).
  const cleMax = kwcMax > 0 ? `${kwcMax.toFixed(2)}|${servi.resultat?.calcule_le ?? ''}` : null
  const diteMax = simuleeMax ?? partServie(lueMax.donnees?.couverture_pct, lueMax.donnees?.motif)
  const [derniereMax, setDerniereMax] = useState({ cle: null, part: null })
  if (cleMax && diteMax?.texte && (derniereMax.cle !== cleMax || derniereMax.part.texte !== diteMax.texte)) setDerniereMax({ cle: cleMax, part: diteMax })
  const partMax = partSelonLaSimulation(diteMax ?? (lueMax.etat === 'chargement' && cleMax && derniereMax.cle === cleMax ? derniereMax.part : null)
    ?? partNonLue(lueMax, kwcMax), servi.resultat)
  // ACAL1298 — maquette v2 : la mention de la consommation se lit à droite du titre de la carte, les chiffres seuls dessous.
  // ACAL1917 — « dépasse la consommation » (maquette) ne prend pas la place du pourcentage : il se lit alors avec les chiffres.
  const ligneMax = figuresMax?.panneaux ? [compte(figuresMax.panneaux), figuresMax.kwc, poseServie ? null : portee, partMax?.depasse ? partMax.texte : null].filter(Boolean).join(' · ') : ''
  // R82 O7 — jamais une carte vide : sans chiffre connu, elle dit POURQUOI (le chiffre n'est pas inventé).
  // Tant qu'une source peut encore répondre (`resultat/`, ou le calcul de l'outil de pose), la carte dit « calcul en cours » :
  // la phrase de repli ne s'affiche que lorsque toutes ont répondu sans chiffre.
  // L'attente est bornée (`DELAI_ATTENTE_CHIFFRE_MS`) : un outil qui ne publie aucune capacité ne laisse pas « calcul en cours » à vie.
  const maxEnCalcul = useAttenteBornee(!ligneMax && chiffreMaxEnAttente({
    besoin, figures, resultatEnAttente: servi.resultatEnAttente, panFerme: etat.panFerme }))
  const motifMaxSansChiffre = ligneMax || maxEnCalcul ? null
    : !besoin ? 'Le constructeur du toit ne donne pas encore ce chiffre.'
      : (besoin.tiennent === 0 || (max && !(figures.panneaux > 0)))
        // ACAL1504 — la cause SERVIE par l'outil de pose (note du besoin, `causeDuToitVide`) est dite avec ou sans cible de
        // facture (un lead sans facture la voyait seulement dans la carte « Couvrir la facture », qui n'existe pas pour lui).
        ? avecAilleurs(causeDuToitVide(besoin.note) ? `${rienNeTient(etat.pan)} : ${causeDuToitVide(besoin.note)}`
          // Aucun besoin posé (lead sans facture, aucune carte choisie) : l'outil de pose ne mesure la cause qu'une fois un
          // besoin posé ; la carte ne l'invente pas, elle dit où elle s'affichera.
          : !max && !(besoin.valeur > 0) ? `${rienNeTient(etat.pan)}. La cause s’affiche dès que vous choisissez cette carte.`
            : `${rienNeTient(etat.pan)} avec les réglages actuels.`, etat.pan)
        : max || servi.servis.length > 0 ? 'Le toit enregistré se charge encore : ce chiffre suit.' // L93J-3 — la carte est peut-être déjà la choisie
          : 'Ce chiffre se connaît dès que cette carte est choisie.'
  // T4-X9-013 (reste) — sans lead, la phrase de repli ne nomme pas « ce lead ».
  // R6-N4 — un lead qui PORTE une facture ne se voit jamais dire « aucune taille ne se tire des factures » (le serveur nomme
  // d'ordinaire la cause dans `refus` : taille souhaitée, C&I…) : à défaut de cause servie, la phrase dit ce qui est vrai.
  const factureSansCause = Boolean(servi.leadId) && servi.factureSaisie && !servi.motifFacture
  const raison = servi.motifFacture || (servi.leadId
    ? (factureSansCause
      ? 'La facture de ce lead est renseignée, mais le moteur n’en a tiré aucune taille pour l’instant. Choisissez le nombre de panneaux à poser.'
      : 'Aucune taille ne se tire des factures de ce lead.')
    : 'Ce calepinage n’a pas de lead : aucune taille n’est tirée d’une facture. Choisissez le nombre de panneaux à poser.')
  // Lot 64 (ACAL1296 / ACAL1829) — les deux cartes omises pour la MÊME raison : une seule ligne, après les deux cartes.
  const partCommune = Boolean(ligneFacture && ligneMax && partFacture?.motif && partFacture.motif === partMax?.motif
    && partFacture.court === partMax?.court)
  return (
    <section className="cal-pan-section">
      {/* Lot 64 (ACAL1296 / ACAL1829) — la pose actuelle se dit sur la ligne du titre : la maquette v2 n'a aucune ligne sous
          les cartes, et l'alerte d'ombre tombait sous le pli à 1440 × 900. */}
      <div className="cal-pan-titre-ligne">
        <h2 className="cal-pan-titre">Combien de panneaux ?</h2>
        {!factureChoisie && !max && figures.panneaux > 0 && (
          <p className="cal-pan-note" data-zone="pose-actuelle">
            {['Pose actuelle : ' + compte(figures.panneaux), portee].filter(Boolean).join(' · ')}
            {/* ACAL1298 — la puissance posée est déjà dans la puce de la carte ; ici elle repoussait la mention sous le titre. */}
            {figures.kwc && <span className={KWC_CHIFFRE.test(figures.kwc) ? 'sr-only' : undefined}>{` · ${figures.kwc}`}</span>}
          </p>
        )}
      </div>
      {solSeul && <ChampAuSolPose panneaux={solPose.panneaux} />}
      {pompage && !solSeul && (
        <p className="cal-pan-note" data-zone="taille-pompage">Pompage : le champ se dimensionne sur la puissance de la pompe.</p>
      )}
      {!sansFacture && <button type="button" className="cal-pan-option-pose" aria-pressed={factureChoisie}
        disabled={lectureSeule || !cible?.panneaux || !besoin} title={raisonLecture ?? undefined} onClick={() => { if (!factureChoisie) g.besoin(cible.panneaux) }}
        data-testid="cal-panneaux-option-facture">
        <span className="cal-pan-option-tete">
          <span className="cal-pan-option-nom">Couvrir la facture</span>
          {cible && <span className="cal-pan-badge">Recommandé</span>}
        </span>
        {ligneFacture && <span className="cal-pan-option-ligne"><Ligne texte={ligneFacture} cache={sourceCible} entier={tablette} /></span>}
        {/* T4-X8-011 — la conception, dite en entier : une phrase qui se replie, jamais coupée au bord de la carte. */}
        {cible?.conception && <span className="cal-pan-option-phrase" data-zone="conception-du-lead">{cible.conception}</span>}
        {/* Relecture E5 B1 — la conception se calcule (ou, R26-1, sa table de modules se relit) : jamais « 0 panneau ». */}
        {!ligneFacture && (servi.facture.calculEnCours || servi.tableEnRelecture) && (
          <span className="cal-pan-option-ligne" data-zone="cible-en-calcul">calcul en cours</span>
        )}
      </button>}
      {!sansFacture && ligneFacture && !partCommune && <PartOmise part={partFacture} cote="facture" replie={tablette} />}
      {!sansFacture && ligneFacture && <PartNonLue part={partFacture} cote="facture" />}
      {posee && <p className="cal-pan-note" data-zone="pose-posee">{posee}</p>}
      {besoin?.auto && <p className="cal-pan-note" data-zone="taille-auto" role="status">{besoin.note}</p>}
      {!pompage && servi.facture.etat === 'chargement' && (
        <p className="cal-pan-note cal-pan-note-attente" data-zone="facture-lecture" aria-live="polite">
          Lecture de la facture du lead…
        </p>
      )}
      {!pompage && servi.facture.etat === 'echec' && (
        <p className="cal-pan-note" data-zone="facture-echec" role="alert">
          {`${servi.facture.motifEchec || 'Lecture impossible'} — `}
          <button type="button" className="cal-pan-lien" onClick={servi.facture.reessayer}>réessayer</button>
        </p>
      )}
      {!pompage && servi.facture.etat === 'ok' && !cible && servi.facture.calculEnCours && (
        <p className="cal-pan-note" data-zone="conception-en-calcul" role="status" aria-live="polite">
          {servi.facture.calculTropLong
            ? 'La conception du lead n’est toujours pas calculée. Modifiez un champ de la fiche du lead (facture, ville…) '
              + 'pour relancer le calcul ; cette page continue de se mettre à jour, « Actualiser » la relit tout de suite.'
            : 'Calcul en cours — cette page se met à jour toute seule.'}
          {' '}
          {/* Lot 42 (maquette v2 : aucun « Actualiser ») — les premières minutes, la page relit seule : le bouton ferait
              doublon. Lot 61 (R26-1) : il n'apparaît que passé 5 min, la relecture automatique continuant. */}
          {servi.facture.calculTropLong && (
            <button type="button" className="cal-pan-lien" onClick={servi.facture.actualiser}
              data-testid="cal-panneaux-actualiser-conception">Actualiser</button>
          )}
          {servi.facture.calculTropLong && servi.leadId && (
            <>{' '}<Link to={`/crm/leads/${servi.leadId}`} className="cal-pan-lien">Ouvrir la fiche du lead</Link></>
          )}
        </p>
      )}
      {/* Lot 69 (parcours-suite) — un prix de prestation manque (`refus_code` servi) : une ligne courte, dans le flux de la
          carte (jamais posée sur la bande de chiffres) ; la phrase servie, entière, reste dans le détail replié. */}
      {!pompage && servi.facture.etat === 'ok' && !cible && !servi.facture.calculEnCours && servi.refusCode === REFUS_PRIX_A_RENSEIGNER && (
        <div className="cal-pan-note" data-zone="chiffrage-indisponible" data-testid="cal-panneaux-prix-manquant">
          <p>{servi.prixManquants.length ? `Chiffrage indisponible : ${phrasePrixARenseigner(servi.prixManquants.length)}` : LIGNE_PRIX_A_RENSEIGNER}</p>
          {servi.prixManquants.length
            ? <PrixARenseigner postes={servi.prixManquants} titre={false} testId="cal-panneaux-prix-manquant-plus" />
            : <RefusReplie texte={servi.refusFacture} testId="cal-panneaux-prix-manquant-plus" />}
        </div>
      )}
      {!pompage && servi.facture.etat === 'ok' && !cible && !servi.facture.calculEnCours && servi.refusCode !== REFUS_PRIX_A_RENSEIGNER && (
        <p className="cal-pan-note">
          {raison}
          <CorrectionFiche leadId={servi.leadId} champ={servi.refusChamp} objet={servi.refusObjet} />
          {servi.leadId && !servi.refusObjet && !(servi.refusFacture && servi.factureSaisie) && !factureSansCause && !servi.tailleSouhaitee && (
            <>{' '}<Link to={`/crm/leads/${servi.leadId}`} className="cal-pan-lien">Renseigner la facture du lead</Link></>
          )}
        </p>
      )}
      <button type="button" className="cal-pan-option-pose" aria-pressed={max}
        disabled={lectureSeule || !besoin} title={raisonLecture ?? undefined} onClick={choisirLePlus} data-testid="cal-panneaux-option-max">
        <span className="cal-pan-option-tete cal-pan-option-tete-part">
          <span className="cal-pan-option-nom">Le plus de panneaux</span>
          {ligneMax && partMax?.texte && !tablette && <span className="cal-pan-option-part">{mentionDuPlus(partMax)}</span>}
        </span>
        {ligneMax && <span className="cal-pan-option-ligne"><Ligne texte={ligneMax} entier={tablette} /></span>}
        {/* Tablette.dc.html : la mention sous les chiffres (à 1 440, à droite du titre). */}
        {ligneMax && partMax?.texte && tablette && <span className="cal-pan-option-part">{mentionDuPlus(partMax)}</span>}
        {maxEnCalcul && <span className="cal-pan-option-ligne" data-zone="max-en-calcul">calcul en cours</span>}
        {motifMaxSansChiffre && <span className="cal-pan-option-ligne" data-zone="max-sans-chiffre">{motifMaxSansChiffre}</span>}
      </button>
      {ligneMax && <PartOmise part={partMax} cote={partCommune ? 'commune' : 'max'} commune={partCommune} replie={tablette} />}
      {ligneMax && <PartNonLue part={partMax} cote="max" />}
      {/* Lane E9 — la conception a été recalculée depuis l'ouverture : la carte le DIT, jamais en silence.
          ACAL1835 — SOUS les deux cartes de taille : au-dessus, elle poussait « Le plus de panneaux » sous le pied. */}
      {!pompage && servi.facture.recalculee && (
        <p className="cal-pan-note" data-zone="conception-recalculee" role="status">
          {servi.facture.recalculee.raison ? `Conception recalculée : ${phraseSansTrou(servi.facture.recalculee.raison)}`
            : 'Conception recalculée depuis l’ouverture de l’atelier.'}
        </p>
      )}
    </section>
  )
}

/** ACAL2091 (D-ACAL-277) — le cadre « remplir tout le toit ? » pendant le calcul de la taille conseillée : les deux choix
    dits en clair, jamais un chiffre inventé. */
const CONFIRMATION_REMPLIR_LE_TOIT = {
  title: 'Remplir tout le toit ?',
  description: 'La taille conseillée pour ce lead est encore en calcul. « Remplir tout le toit maintenant » pose tous les '
    + 'panneaux qui tiennent, sans attendre cette taille. « Attendre la taille conseillée » ne change rien à la pose : '
    + 'la taille s’affichera sur la carte « Couvrir la facture » dès la fin du calcul.',
  confirmLabel: 'Remplir tout le toit maintenant',
  cancelLabel: 'Attendre la taille conseillée',
  destructive: false,
}

/** T4-X7-012 (décision du 25/11 : « Add a button ») — retirer un panneau en Guidé, sans passer en Expert : le geste du
    script (`gestes.retirerUnPanneau`), qui choisit le panneau ; les chiffres suivent la lecture du constructeur. Grisé
    avec sa raison quand rien ne peut partir. */
function raisonSansRetrait(etat, raisonLecture) {
  if (raisonLecture) return raisonLecture
  const pose = etat.figures.panneaux
  if (!(pose > 0)) return etat.pan ? avecAilleurs(`Aucun panneau posé à retirer sur ${etat.pan.designation}.`, etat.pan) : 'Aucun panneau posé à retirer.'
  if (pose < 2) return 'Il reste un seul panneau sur ce pan : il ne se retire pas ici.'
  if (!etat.besoin?.editable) return 'Choisissez d’abord une taille ci-dessus.'
  return null
}

/** P98-07 — ajouter un panneau en Guidé, le jumeau de « Retirer un panneau » : grisé avec sa raison. */
function raisonSansAjout(etat, raisonLecture) {
  if (raisonLecture) return raisonLecture
  if (!etat.besoin?.editable) return 'Choisissez d’abord une taille ci-dessus.'
  const tiennent = etat.besoin.tiennent
  if (tiennent != null && etat.figures.panneaux >= tiennent) return 'Aucun panneau de plus ne tient sur ce pan.'
  return null
}

function AjouterUnPanneau({ etat, raisonLecture, g }) {
  const raison = raisonSansAjout(etat, raisonLecture)
  return (
    <div>
      <BoutonMarine disabled={!!raison} title={raison ?? undefined} data-testid="cal-panneaux-ajouter-un"
        onClick={() => g.ajouterUnPanneau(etat.figures.panneaux ?? 0)}>
        Ajouter un panneau
      </BoutonMarine>
      {raison && <p className="cal-pan-note" data-zone="ajout-impossible">{raison}</p>}
    </div>
  )
}

function RetirerUnPanneau({ etat, raisonLecture, g }) {
  const raison = raisonSansRetrait(etat, raisonLecture)
  return (
    <div>
      <BoutonMarine disabled={!!raison} title={raison ?? undefined} data-testid="cal-panneaux-retirer-un"
        onClick={() => g.retirerUnPanneau(etat.figures.panneaux)}>
        Retirer un panneau
      </BoutonMarine>
      {raison && <p className="cal-pan-note" data-zone="retrait-impossible">{raison}</p>}
    </div>
  )
}

/** ACAL1728 (reprise d'ACAL869) — « Personnaliser la disposition » en Guidé : l'alignement des rangées, Annuler et
    Rétablir, chacun RENVOYÉ au vrai contrôle du script (`#rp9-alignement-select`, `#rp9-layout-undo` / `-redo` par les
    gestes de la barre de carte, `EtapeToit.helpers.js::GESTES`) ; leur état est LU sur ces contrôles, jamais supposé.
    Lot 42 (maquette v2 : ni ces six contrôles ni « Retirer un panneau ») — UN seul contrôle, le titre repliable : le
    contenu, « Retirer un panneau » compris (T4-X7-012), n'est monté qu'ouvert (deux gestes, clavier compris). */
function PersonnaliserDisposition({ lectureSeule, raisonLecture = null, rafraichir, etat, g, sens = null, depart = null, zoneSources = null }) {
  const [, relire] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  const basculer = (e) => { e.preventDefault(); setOuvert((o) => !o) }
  // P89-9 — sur tablette, le choix du sens de pose (`sens`) est rangé ici : le titre le nomme. L93K (ACAL1835) — y sont aussi la cause
  // du panneau de départ (`depart`) et l'origine des chiffres de la bande (`zoneSources`) : 22 commandes au plus à l'écran.
  const titre = sens ? 'Plus : sens de pose, disposition, chiffres' : 'Personnaliser la disposition'
  if (!ouvert) {
    return (
      <details className="cal-pan-section" data-testid="cal-panneaux-disposition" open={false}>
        <summary className="cal-pan-titre" onClick={basculer}>{titre}</summary>
      </details>
    )
  }
  const liste = document.getElementById('rp9-alignement-select')
  const modes = liste ? Array.from(liste.options).map((o) => ({ valeur: o.value, libelle: sansParenthese(o.textContent) })) : []
  const outils = lireOutils(document)
  const geste = (faire) => () => { faire(); rafraichir(); relire((n) => n + 1) }
  const aligner = (v) => {
    const champ = document.getElementById('rp9-alignement-select')
    if (!champ || champ.disabled || v === champ.value) return
    champ.value = v
    champ.dispatchEvent(new Event('change', { bubbles: true }))
  }
  return (
    <details className="cal-pan-section" data-testid="cal-panneaux-disposition" open>
      <summary className="cal-pan-titre" onClick={basculer}>{titre}</summary>
      {sens}
      {modes.length > 0 && (
        <Segmente libelle="Alignement des rangées" options={modes} valeur={liste.value} raison={raisonLecture}
          onChange={(v) => { if (!lectureSeule) geste(() => aligner(v))() }} />
      )}
      <div className="cal-pan-alerte-actions">
        <BoutonMarine disabled={lectureSeule || !outils.annuler} title={raisonLecture ?? undefined} onClick={geste(() => GESTES.annuler(document))}>Annuler</BoutonMarine>
        <BoutonMarine disabled={lectureSeule || !outils.retablir} title={raisonLecture ?? undefined} onClick={geste(() => GESTES.retablir(document))}>Rétablir</BoutonMarine>
      </div>
      <AjouterUnPanneau etat={etat} raisonLecture={raisonLecture} g={g} />
      <RetirerUnPanneau etat={etat} raisonLecture={raisonLecture} g={g} />
      {depart && <p className="cal-pan-note" data-zone="depart-hors-defaut">{depart}</p>}
      {zoneSources && <div ref={zoneSources} data-zone="origine-chiffres" />}
    </details>
  )
}

/** TEL-ANNULER — au téléphone, Annuler et Rétablir sur la carte : ceux de « Personnaliser la disposition » sont au fond du
    tiroir réduit. Mêmes gestes que la barre de l'étape Toit ; la feuille 56 la montre au téléphone seulement. */
function HistoriqueCarte({ lectureSeule, rafraichir }) {
  const outils = lireOutils(document)
  const geste = (nom) => () => { GESTES[nom](document); rafraichir() }
  return (
    <CarteFlottante role="toolbar" aria-label="Historique de la pose" className="cal-barre-outils-carte cal-barre-historique">
      <Outil nom="annuler" libelle="Annuler" desactive={lectureSeule || !outils.annuler} onClick={geste('annuler')} />
      <Outil nom="retablir" libelle="Rétablir" desactive={lectureSeule || !outils.retablir} onClick={geste('retablir')} />
    </CarteFlottante>
  )
}

const PICTO_PORTRAIT = (
  <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><rect x="0.75" y="0.75" width="8.5" height="14.5" rx="1" /></svg>
)
const PICTO_PAYSAGE = (
  <svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true"><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="1" /></svg>
)
const SENS_DE_POSE = [
  { valeur: 'portrait', libelle: 'Portrait' },
  { valeur: 'landscape', libelle: 'Paysage' },
  { valeur: 'auto', libelle: 'Au mieux' },
]
// ACAL1829 — les pictogrammes ne changent pas les libellés lus ailleurs (SENS_DE_POSE) : ils habillent le segment.
const SENS_AVEC_PICTO = SENS_DE_POSE.map((o) => ({
  ...o, libelle: <>{o.valeur === 'portrait' ? PICTO_PORTRAIT : o.valeur === 'landscape' ? PICTO_PAYSAGE : null}{o.libelle}</>,
}))

/** Item 14 (T4-U1-023) — le toit porte des objets qui font de l'ombre mais l'ombre n'est pas comptée : la phrase SERVIE
    (`parcours.manque`, code `ombres_non_mesurees`) — avant, l'étape n'en disait rien. */
function AvisOmbresNonComptees({ manque }) {
  const ligne = (Array.isArray(manque) ? manque : []).find((m) => m?.code === 'ombres_non_mesurees')
  if (!ligne?.message) return null
  return (
    <section className="cal-pan-alerte" data-testid="cal-panneaux-ombres-non-comptees" role="status">
      <h2 className="cal-pan-alerte-titre">
        <span className="cal-pan-alerte-pastille" aria-hidden="true"><span /><span /></span>
        Ombres à compter
      </h2>
      <p className="cal-pan-alerte-texte">{ligne.message}</p>
    </section>
  )
}

/** L'alerte bleu-gris : seulement quand l'avis d'ombrage du constructeur propose de retirer des modules. */
/** F28-3 — la part omise d'une carte de taille : UNE phrase claire sous la carte (une carte est un bouton : la phrase vit à
    côté, jamais dedans), jamais un tiret vide ni une raison repliée. Rien quand la part est lue. Même raison pour les deux
    cartes (`commune`) : dite une seule fois. */
function PartOmise({ part, cote, commune = false, replie = false }) {
  if (!part?.motif) return null
  const phrase = commune ? `Les deux cartes : ${part.motif.charAt(0).toLowerCase()}${part.motif.slice(1)}` : part.motif
  // L93J (ACAL1835) — tablette : jusqu'à sept lignes collées sous la carte ; une seule, la phrase entière au toucher.
  if (replie && phrase.length > 48) {
    return (
      <details className="cal-pan-part-omise" data-testid={`cal-panneaux-part-omise-${cote}`} data-zone="part-omise">
        <summary>Part de la consommation non calculée : pourquoi ?</summary><p>{phrase}</p>
      </details>
    )
  }
  return <p className="cal-pan-part-omise" data-testid={`cal-panneaux-part-omise-${cote}`} data-zone="part-omise">{phrase}</p>
}

/** Lot 69 (parcours, point 14) — la part d'une carte demandée et pas encore lue : en vol « lecture en cours… », en échec
    la lecture ratée et « réessayer ». Sous la carte, comme la part omise. */
function PartNonLue({ part, cote }) {
  if (!part?.nonLue) return null
  return (
    <p className="cal-pan-part-omise" data-testid={`cal-panneaux-part-non-lue-${cote}`} data-zone="part-non-lue" aria-live="polite">
      {part.phrase}
      {part.reessayer && (
        <>{' '}<button type="button" className="cal-pan-lien" onClick={part.reessayer}>réessayer</button></>
      )}
    </p>
  )
}

function AlerteOmbre({ ombre, g, calepinageId = null, lectureSeule = false, raisonLecture = null }) {
  const [, relire] = useState(0)
  if (!ombre || ombreGardee(calepinageId, ombre)) return null
  const garder = () => { garderOmbre(calepinageId, ombre); relire((v) => v + 1) }
  const { n, origine, de, perte, perteRetrait, saison, heure, seuil, simulation, tous } = ombre
  // ACAL1296 (b) — UN vocabulaire, la vraie source du seuil (`seuilEffectifAccesSolaire`) : « seuil de ce dossier » ou « seuil de votre société ».
  const source = origine === 'dossier' ? 'le seuil de ce dossier' : 'le seuil de votre société'
  const pctSeuil = seuil != null ? `${String(seuil).replace('.', ',')} %` : null
  // ACAL1296 (d) — tous les panneaux du pan sont sous le seuil : le script ne propose pas de vider le pan, l'écran le DIT.
  if (tous) {
    return (
      <section className="cal-pan-alerte" data-testid="cal-panneaux-ombre">
        <h2 className="cal-pan-alerte-titre">
          <span className="cal-pan-alerte-pastille" aria-hidden="true"><span /><span /></span>
          {`${tous === 1 ? 'Le panneau de ce pan est' : `Les ${tous} panneaux de ce pan sont`} à l’ombre${de ? ` ${de}` : ''}`}
        </h2>
        <p className="cal-pan-alerte-texte">
          {`${tous === 1 ? 'Il reçoit' : 'Tous reçoivent'} moins de ${pctSeuil} d’accès solaire, ${source}. Aucun retrait n’est proposé : il viderait le pan.`}
        </p>
        <div className="cal-pan-alerte-actions">
          <button type="button" className="cal-pan-garder" onClick={garder}>Garder</button>
        </div>
      </section>
    )
  }
  // ACAL1532 — sans seuil réglé : pas de proposition, mais la perte est dite, avec son obstacle. ACAL2034 — simulation à jour :
  // le taux servi, comme Résultats (« 4,7 % ») ; sinon l'estimation de l'atelier (`shadeAnnualFactor`), dite « estimation ».
  if (!n) {
    return (
      <section className="cal-pan-alerte" data-testid="cal-panneaux-ombre" role="status">
        <h2 className="cal-pan-alerte-titre">
          <span className="cal-pan-alerte-pastille" aria-hidden="true"><span /><span /></span>
          {`L’ombre ${de ?? 'des obstacles'} retire ${simulation ? formatPercent(perte, { decimals: 1 }) : `≈ ${perte} %`} de la production${simulation ? '' : ' · estimation'}`}
        </h2>
      </section>
    )
  }
  return (
    <section className="cal-pan-alerte" data-testid="cal-panneaux-ombre">
      <h2 className="cal-pan-alerte-titre">
        <span className="cal-pan-alerte-pastille" aria-hidden="true"><span /><span /></span>
        {`${n === 1 ? '1 panneau à l’ombre' : `${n} panneaux à l’ombre`}${de ? ` ${de}` : ''}`}
      </h2>
      <p className="cal-pan-alerte-texte">
        {/* Rejeu 18 — le seuil publié par le script : la phrase le chiffre ; le seuil ne retire rien d'office, Retirer / Garder décident. */}
        {seuil != null
          ? `${n === 1 ? '1 panneau passe' : `${n} panneaux passent`} sous ${pctSeuil} d’accès solaire, ${source}.`
          : `${n === 1 ? 'Il reçoit' : 'Ils reçoivent'} moins de soleil que ${source}.`}
        {/* ACAL2051 — la perte du retrait SERVIE (jamais estimée) ; la saison et l'heure seulement si les DEUX existent. */}
        {perteRetrait ? ` ${n === 1 ? 'Le retirer fait perdre' : 'Les retirer fait perdre'} environ ${perteRetrait} % de la production${
          saison && heure != null ? `, surtout en ${saison} vers ${heure} h` : ''}.` : ''}
      </p>
      <div className="cal-pan-alerte-actions">
        <BoutonMarine onClick={g.retirerOmbre} disabled={lectureSeule} title={raisonLecture ?? undefined}>
          {n === 1 ? 'Retirer ce panneau' : `Retirer ces ${n} panneaux`}
        </BoutonMarine>
        <button type="button" className="cal-pan-garder" onClick={garder}>Garder</button>
      </div>
    </section>
  )
}

/** Rejeu 24 (ACAL2028) — la part de la bande sans valeur : un tiret, la raison courte (une ligne) et le motif replié. La raison
    vient du servi : la simulation a trouvé une autre installation (T4-X7-002), sinon la part n'est pas calculée — motif de la
    simulation (R77) ou de `couverture/?kwc=` à la taille posée ; sans motif servi, rien n'est replié. */
function PartPuceOmise({ resultat = null, partDeLaConception = true, motif, court = null, postes = [] }) {
  const autre = !court && !partDeLaConception && resultat?.autoconsommation?.taux_source === 'autre_installation'
  const detail = court ? motif : autre
    ? 'La simulation de cette pose a trouvé un écart réel avec la conception du lead (autre puissance, ou batterie d’un seul côté) : la part de la conception ne vaut pas pour elle.'
    : (resultat?.autoconsommation?.motif_absence || motif || null)
  return (
    <span className="cal-valeur-texte cal-pan-puce-omise">
      <span aria-hidden="true">—</span>
      {detail ? <details><summary>{court ?? (autre ? 'pas pour cette pose' : 'non calculée')}</summary>{postesDuMotif(detail, postes).length
        ? <div className="cal-pan-puce-motif"><PrixARenseigner postes={postes} testId="cal-puce-prix-manquant" /></div>
        : <span className="cal-pan-puce-motif">{detail}</span>}</details>
        : <span className="cal-pan-puce-raison">{court ?? 'non calculée'}</span>}
    </span>
  )
}

/** ACAL2138 — publie à la coque (poignée du tiroir) les valeurs de la carte résumé ; retirées au démontage. */
function usePublierResume(valeurs) {
  const publier = useContext(ContexteCoque)?.publierResume
  const cle = JSON.stringify(valeurs)
  useEffect(() => {
    if (!publier) return undefined
    publier(JSON.parse(cle))
    return () => publier(null)
  }, [publier, cle])
}

/** ACAL1501 — [libellé, valeur] de la production lue au constructeur : la mention de source qu'il y joint (« · simulation »,
    « · estimation ») passe dans le libellé, une seule fois ; une estimation dit qu'elle ne compte pas les ombres proches. */
function productionDeLaPuce(production) {
  const simulation = /·\s*simulation\s*$/i.test(production ?? '')
  const valeur = String(production ?? '').replace(/\s*·\s*(simulation|estimation)\s*$/i, '')
  return simulation ? ['Production · simulation', valeur] : ['Production · estimation', `${valeur} · hors ombres proches`]
}

/** P89-9 — sur tablette, les « ? » des chiffres de la carte sont rangés derrière ce « Plus » ; montés ouvert seulement. Lot 90 (B77) —
    les phrases d'état aussi (sans simulation elles prenaient trois rangées) : le bouton devient « ! » et NOMME la plus grave. */
function SourcesDesChiffres({ lus, avis = [], zone = null }) {
  const [ouvert, setOuvert] = useState(false)
  const aides = () => lus.filter(([, , aide]) => aide).map(([libelle, , aide]) => (
    <p key={libelle} className="cal-pan-puce-source"><span>{libelle}</span>{aide}</p>
  ))
  if (!avis.length) return zone ? createPortal(aides(), zone) : null // L93K (ACAL1835) — rien à signaler : dans le « Plus » du panneau
  const basculer = (e) => { e.preventDefault(); setOuvert((o) => !o) }
  return (
    <details className="cal-pan-puce-phrase cal-pan-puce-sources" open={ouvert}>
      {/* Lot 90 (B60) — un « ? » de 44 px : la phrase entière prenait une seconde rangée (maquette v2 : une seule). */}
      <summary onClick={basculer} data-avis="1" title={avis.map(([, court]) => court).join(' · ')}>
        <span aria-hidden="true">!</span>
        <span className="sr-only">{`${avis.map(([, court]) => court).join(', ')}. `}Plus : d’où viennent ces chiffres ?</span>
      </summary>
      {ouvert && avis.map(([texte]) => <p key={texte} className="cal-pan-puce-source">{texte}</p>)}
      {ouvert && aides()}
    </details>
  )
}

/** La puce de la carte. Production publiée FRAÎCHE et COMPLÈTE → la pose simulée et sa production, libellé de l'étape
    Résultats ; sinon la pose du constructeur, son estimation nommée « estimation » et la part de la consommation servie
    (T4-X7-002 : énergie autoconsommée ÷ consommation, le nom et la grandeur des Résultats ; tue par `partDeLaConception`). */
function PuceResume({ zoneSources = null, poseModifiee = false, partALaTaille = null, figures, publiee, site = null, aRefaire = false, simulationEnCours = false, relectureArretee = false, partDeLaConception = true, resultat = null, incomplete = null, enAttente = false, motifPart = null, prixManquants = [], partPubliee = null, chiffrage = null, echecLecture = false, reessayerLecture = null, dansTiroir = false }) {
  // ACAL2022 (T4-X2-009) — le site compte plus que ce pan (champ au sol, autre pan) : la bande dit qu'elle compte CE pan et le total du site est dit.
  const tablette = useTablette()
  const calculEnCours = !publiee && (enAttente || simulationEnCours)
  const autrePan = !publiee && site?.panneaux > 0 && site.panneaux !== (figures.panneaux || 0)
  const pan = autrePan && figures.panneaux > 0 ? ' · ce pan' : ''
  // X1 (cloud4) — « au prochain enregistrement » ne tient pas quand la simulation tourne ou attend une donnée.
  const prodEtat = publiee || enAttente || figures.productionKwh != null ? null : productionSelonLaSimulation(figures.production, resultat)
  // ACAL1728 (reprise d'ACAL876) — chaque chiffre porte son « ? » (phrase du REGISTRE servi, `commun/Pourquoi.jsx`) : la
  // production publiée, celles de l'étape Résultats ; la pose du constructeur, celles de sa carte « Recommandation ».
  const indicateurs = publiee
    ? [
      ['Panneaux', publiee.panneaux != null ? String(publiee.panneaux) : null, <Pourquoi key="?" cle="toit.pose_panneaux" />],
      ['Puissance', publiee.kwc, <Pourquoi key="?" cle="production.kwc" valeurs={resultat} />],
      // Lot 91 (P1) — tablette : la forme courte de la maquette (« Production · … »), le même fait.
      [tablette ? publiee.libelle.replace(/^Production la première année$/, 'Production · 1re année') : publiee.libelle, kwh(publiee.p50), <Pourquoi key="?" cle="production.p50_kwh" valeurs={resultat} />],
      // Rejeu 24 (ACAL2028) — la part de la pose simulée : celle des Résultats, ou un tiret et sa raison courte.
      ...(partPubliee ? [['De la consommation', partPubliee.valeur, <Pourquoi key="?" cle="toit.reco_couverture" />]] : []),
    ]
    : [
      [`Panneaux${pan}`, figures.panneaux ? String(figures.panneaux) : null, <Pourquoi key="?" cle="toit.reco_panneaux" />],
      [`Puissance${pan}`, figures.kwc, <Pourquoi key="?" cle="toit.reco_puissance" />],
      ...(autrePan ? [['Total du site', [`${site.panneaux} ${site.panneaux === 1 ? 'panneau' : 'panneaux'}`, PUISSANCE_NULLE.test((site.kwc ?? '').trim()) ? null : site.kwc].filter(Boolean).join(' · ')]] : []),
      // ACAL2022 — la production est celle de la conception SERVIE ; pendant le dessin, « au prochain enregistrement ».
      // ACAL1501 — la production servie avant simulation est celle de la conception, SANS les ombres proches dessinées (cheminée,
      // arbre) : nommée « estimation » (maquette v2) et dite « hors ombres proches » ; « simulation » seulement quand le
      // constructeur la lit au P50 d'une simulation complète (`affichageErp.texteProductionServie`). Jamais un chiffre prétendu ombré.
      [...(enAttente ? ['Production', 'Calcul en cours']
        : prodEtat ? ['Production', '—']
        : figures.productionKwh != null ? productionDeLaPuce(figures.production)
        // M5 — la raison est celle que dit le constructeur (`affichageErp.raisonSansValeur`) : « au prochain enregistrement » seulement là où il
        // est vrai, sinon « calculée pour la conception du lead : X kWc — votre pose en compte Y kWc ».
        : ['Production', figures.production ? figures.production.replace(/^production\s+/i, '') : null]),
      <Pourquoi key="?" cle="toit.reco_production" />],
      // Rejeu 24 (ACAL2028, maquette v2) — la case reste : la valeur quand elle se lit, sinon un tiret et sa raison courte.
      // Lot 60 — hors production publiée, la part du constructeur est une estimation : DITE (jamais à côté de Résultats sans nom).
      // Lot 69 (maquettes, tablette) — « Calcul en cours » : la part de la pose simulée n'est pas encore là ; celle du constructeur
      // (conception du lead) ne se lit pas à sa place, elle contredirait la tuile des Résultats (100 % ici, 53 % là-bas). Un seul chiffre.
      // L93K-1917-1 — pose pas encore enregistrée : la part servie à SA taille, celle de sa carte (jamais « pas pour cette pose » à côté d'elle).
      ['De la consommation', partALaTaille != null && !autrePan && !calculEnCours ? `≈ ${partALaTaille} %` : partDeLaConception && figures.couverture && !calculEnCours ? `≈ ${figures.couverture} · estimation` : (figures.panneaux ? '—' : null),
        <Pourquoi key="?" cle="toit.reco_couverture" />],
    ]
  const lus = indicateurs.filter(([, valeur]) => valeur)
  // TEL-FACTURE — une raison écrite à la place d'un chiffre (« non calculée : renseignez la facture ») prend sa propre ligne.
  const enPhrase = (t) => t.length > 20 && !/^[≈\d]/.test(t) && !NON_SIMULEE.test(t) // ACAL1807 — dite en trois mots sur la poignée
  // ACAL2138 — Panneaux / Puissance / Production, les valeurs MÊMES de la carte, publiées pour la poignée du tiroir (téléphone).
  const resumeTiroir = lus.filter(([libelle]) => libelle !== 'Total du site' && libelle !== 'De la consommation')
    .map(([libelle, lue]) => [libelle, libelle === 'Production' && prodEtat ? prodEtat.court : lue])
    .map(([libelle, valeur], i) => ({ libelle, valeur, phrase: enPhrase(valeur), court: NON_SIMULEE.test(valeur) ? 'production non simulée' : i === 0 && /^\d+$/.test(valeur) ? `${valeur} panneau${Number(valeur) > 1 ? 'x' : ''}`
      // ACAL1501 — sur la poignée (téléphone), l'estimation reste nommée, en un mot : jamais un chiffre nu pris pour une production ombrée.
      : libelle === 'Production · estimation' ? valeur.replace(/ · hors ombres proches$/, ' · estimation') : valeur }))
  // ACAL2029 — les chiffres du constructeur sont ceux de son dernier calcul (recalcul injoignable) : DIT à côté d'eux, dans la
  // carte et, carte repliée au téléphone, en « hors ligne » au bout des valeurs de la poignée (la phrase entière au lecteur d'écran).
  const horsLigne = publiee || lus.length === 0 ? null : figures.horsLigne
  if (horsLigne) resumeTiroir.push({ libelle: 'Calcul', valeur: horsLigne, court: horsLigne.split(', ').pop() }) // « hors ligne », « recalcul en cours »
  // T4-X9-006 — tailles différentes : la phrase du constructeur, UNE fois, en texte courant qui revient à la ligne dans la
  // bande (jamais dans une case de chiffre, qui débordait sous la pile de zoom).
  // R26-5 — le site compte plus que ce pan : TOTAL du site contre la conception, jamais ce pan seul (`phraseTaillesDeLaBande`).
  // L93K-1917-2 — pose pas encore enregistrée : la production dit déjà « enregistrez pour recalculer » ; les phrases qui expliquent
  // le chiffre servi d'avant n'ont rien à expliquer et faisaient descendre la bande sur les panneaux.
  const sansChiffre = poseModifiee && figures.productionKwh == null
  const phrase = publiee || sansChiffre ? null : phraseTaillesDeLaBande(figures, site, chiffrage, phraseTaillesDuChiffrage)
  // T4-X2-002 — la simulation enregistrée est périmée : DIT, avec le geste pour la refaire (jamais un silence).
  // Reprise lot 22 — la VRAIE cause, comme le bandeau de Production : un fichier météo court dit sa période (le serveur y joint déjà
  // le geste « Relancez la simulation »), sinon le toit ou un réglage, avec le geste pour la refaire.
  const causeARefaire = phraseSimulationARefaire(resultat)
  // Lot 23 / O-7 — en file ou en cours (servi `simulation_automatique.en_cours`) : « en cours », jamais « à refaire ».
  const enCoursTexte = !publiee && simulationEnCours
    ? (relectureArretee ? PHRASE_SIMULATION_NON_SUIVIE : PHRASE_SIMULATION_EN_COURS) : null
  const aRefaireTexte = !publiee && aRefaire && !simulationEnCours
    ? (causeARefaire === SIMULATION_A_REFAIRE ? `${causeARefaire} Relancez-la à l’étape Les résultats.` : causeARefaire)
    : null
  // ACAL1914 — la simulation est faite mais incomplète : sa production servie est DITE à côté de l'estimation, nommée borne haute.
  const incompleteTexte = !publiee && incomplete
    ? `La simulation dit ${kwh(incomplete.p50)} (résultat incomplet : borne haute)${incomplete.nonRaccordes > 0
      ? ` ; ${incomplete.nonRaccordes} panneau${incomplete.nonRaccordes > 1 ? 'x' : ''} posé${incomplete.nonRaccordes > 1 ? 's' : ''} non raccordé${incomplete.nonRaccordes > 1 ? 's' : ''} : l’estimation ci-dessus ne compte que les panneaux raccordés.` : '.'}`
    : null
  // Lot 11 — des panneaux posés sans chaîne : la phrase de la carte de pose, telle qu'elle la dit (jamais recalculée).
  const nonRaccordesTexte = publiee || sansChiffre ? null : figures.nonRaccordes
  // Lot 59 (rejeu 25) — la pose simulée ne produit rien : LA réserve de l'étape Résultats, du même verdict servi ; les chiffres restent.
  const raisonsNulle = publiee ? null : raisonsProductionNulle(resultat)
  const nulleTexte = raisonsNulle ? [TITRE_PRODUCTION_NULLE, ...causesProductionNulle(raisonsNulle), GESTE_PRODUCTION_NULLE].join(' ') : null
  // ACAL1807 — téléphone : les phrases sont en tête du tiroir ; réduit, la poignée en dit une en quelques mots, la plus grave d'abord.
  const avis = [
    [echecLecture && !publiee ? 'La production simulée n’a pas pu être lue.' : null, 'Production simulée non lue'],
    [nulleTexte, 'Aucune production simulée'], [aRefaireTexte, 'Simulation à refaire'], [incompleteTexte, 'Simulation incomplète'],
    [nonRaccordesTexte, 'Panneaux non raccordés'], [phrase, 'Deux tailles différentes'],
    [enCoursTexte, relectureArretee ? 'Simulation non suivie' : 'Simulation en cours'],
  ].filter(([valeur]) => valeur)
  if (dansTiroir) for (const [valeur, court] of avis) resumeTiroir.push({ libelle: 'Avis', valeur, court, avis: true })
  usePublierResume(resumeTiroir)
  const range = tablette && !dansTiroir && lus.some(([, , aide]) => aide) // B77 : les phrases derrière « ! », une seule rangée
  if (lus.length === 0 && !phrase && !echecLecture && !aRefaireTexte && !enCoursTexte && !incompleteTexte && !nonRaccordesTexte && !nulleTexte) return null
  return (
    <CarteFlottante className="cal-pan-puce" data-testid="cal-sur-carte-resume">
      {/* Lot 90 (B29) — une phrase qui CONTIENT un chiffre (« … inclinaison 20° … ») n'en est pas un : jamais en très gros. */}
      {lus.map(([libelle, valeur, aide]) => (
        <Indicateur key={libelle} className={`${libelle === 'De la consommation' ? '' : libelle === 'Total du site' || enPhrase(valeur) ? 'cal-pan-puce-garde cal-pan-puce-ligne' : 'cal-pan-puce-garde'}${tablette && valeur.length > 16 ? ' cal-pan-puce-long' : ''}`} libelle={aide && !tablette ? <>{libelle}{aide}</> : libelle} valeur={/^[≈\d]/.test(valeur) ? <ValeurUnite texte={valeur} />
          : valeur === '—' && libelle === 'Production' && prodEtat ? <PartPuceOmise court={prodEtat.court} motif={prodEtat.motif} />
          : valeur === '—' && libelle === 'De la consommation' ? (publiee ? <PartPuceOmise court={partPubliee?.court} motif={partPubliee?.motif} postes={prixManquants} />
            : <PartPuceOmise resultat={resultat} partDeLaConception={partDeLaConception} motif={calculEnCours ? null : motifPart} postes={prixManquants}
              court={calculEnCours ? 'calcul en cours' : null} />)
            : <span className="cal-valeur-texte">{valeur}</span>} />
      ))}
      {range && <SourcesDesChiffres zone={zoneSources} lus={lus} avis={[...(horsLigne ? [[horsLigne, 'Calcul hors ligne']] : []), ...avis.filter(([t]) => t !== nulleTexte && !(echecLecture && t.startsWith('La production simulée n’a pas')))]} />}
      {!range && <>
        {horsLigne && <p className="cal-pan-puce-phrase">{horsLigne}</p>}
        {phrase && <p className="cal-pan-puce-phrase">{phrase}</p>}
        {nonRaccordesTexte && <p className="cal-pan-puce-phrase" data-testid="cal-puce-non-raccordes">{nonRaccordesTexte}</p>}
        {aRefaireTexte && <p className="cal-pan-puce-phrase">{aRefaireTexte}</p>}
        {enCoursTexte && <p className="cal-pan-puce-phrase" role="status" data-testid="cal-puce-simulation-en-cours">{enCoursTexte}</p>}
        {incompleteTexte && <p className="cal-pan-puce-phrase" data-testid="cal-puce-simulation-incomplete">{incompleteTexte}</p>}
      </>}
      {nulleTexte && <p className="cal-pan-puce-phrase" role="status" data-zone="production-nulle">{nulleTexte}</p>}
      {echecLecture && !publiee && (
        <p className="cal-pan-puce-phrase" role="alert" data-zone="resultat-echec">
          {'La production simulée n’a pas pu être lue — '}
          <button type="button" className="cal-pan-lien" onClick={reessayerLecture}>Réessayer</button>
        </p>
      )}
    </CarteFlottante>
  )
}

const rgbAcces = (a) => { const c = couleurAccesActive(a); return `rgb(${[c.r, c.g, c.b].map((v) => Math.round(v * 255)).join(',')})` }

/** ACAL1829 — la plage servie par la pose enregistrée (`zones[].geometry.solarAccess.values`, 0–1, alignée sur
    `geometry.panels`, sur l'année) ; une liste non alignée sur la pose est ignorée. */
function plageServie(builderApi) {
  let layout = null
  try { layout = builderApi?.serializeLayout?.() ?? null } catch { layout = null }
  return plageDesAcces((Array.isArray(layout?.zones) ? layout.zones : []).flatMap(({ geometry } = {}) => {
    const acces = geometry?.solarAccess?.values
    return Array.isArray(geometry?.panels) && Array.isArray(acces) && acces.length === geometry.panels.length
      ? acces.filter((v) => v >= 0 && v <= 1) : []
  }))
}

/** La borne chiffrée : l'accès solaire (0,6 = 60 % du soleil reçu), le mot de la carte d'accès solaire. */
const borneAcces = (a) => <>{Math.round(a * 100) >= 100 ? 'plein soleil ' : 'accès solaire '}<b>{`${Math.min(100, Math.round(a * 100))} %`}</b></>

const bornesDites = (plage) => (plage ? `Accès solaire des panneaux : de ${Math.round(plage.min * 100)} % à ${Math.min(100, Math.round(plage.max * 100))} %` : undefined)

/** La légende de la maquette ; son titre est LE bouton de la carte d'accès solaire. Éteinte, le bouton reste là (sans
    dégradé ni bornes : ils ne décrivent que des panneaux teintés), pour la rallumer sans connaître « Avancé ». */
function LegendeSoleil({ carte, g, builderApi = null, posee = false }) {
  const tablette = useTablette()
  // Lot 91 (P1) — tablette : les teintes se calculent 8 à 17 s après l'ouverture et le cadre restait vide. Tant que la carte est
  // attendue (l'étape l'allume elle-même, `useCarteSoleilALEntree`) la rampe et ses mots sont là ; éteinte à la main, elle le reste.
  const teinte = !!carte?.active
  const [passe, setPasse] = useState({ demandee: false, teinte: false })
  if ((carte?.demandee && !passe.demandee) || (teinte && !passe.teinte)) setPasse({ demandee: true, teinte: teinte || passe.teinte })
  const active = teinte || (tablette && posee && !passe.teinte && (carte?.demandee || !passe.demandee))
  // ACAL2088 — `carte.plage` : le min et le max que le script a teintés ; sinon (ACAL1829) ceux que la pose enregistrée
  // sert ; sans l'un ni l'autre, les mots seuls.
  const plage = active ? carte.plage ?? plageServie(builderApi) : null
  const egaux = plage != null && Math.round(plage.min * 100) >= Math.round(plage.max * 100)
  return (
    <CarteFlottante className="cal-pan-legende" data-active={active ? 'oui' : 'non'} title={tablette ? bornesDites(plage) : undefined}>
      {/* Lot 90 (B22) — à la tablette le titre est un texte (maquette v2) : son geste est dans « Plus » du bandeau. */}
      {tablette ? <span className="cal-pan-legende-nom">Ensoleillement de chaque panneau</span> : (
        <button type="button" className="cal-pan-legende-titre" aria-pressed={active}
          title={active ? 'Retirer les couleurs des panneaux' : 'Colorer les panneaux'}
          disabled={!carte} onClick={g.carteSoleil}>
          Ensoleillement de chaque panneau
        </button>
      )}
      {active && <div className="cal-pan-degrade" style={{ background: egaux ? rgbAcces(plage.min) : barreAcces() }} />}
      {active && (
        <div className="cal-pan-legende-bornes">
          {egaux ? <span>tous les panneaux : {borneAcces(plage.min)}</span> : (
            <>
              {/* Tablette.dc.html : les mots seuls ; les deux accès chiffrés restent en info-bulle et au lecteur d'écran. */}
              <span>{plage && !tablette ? borneAcces(plage.min) : 'Ombragé'}</span>
              {tablette && plage && <span className="sr-only">{bornesDites(plage)}</span>}
              <span>{plage && !tablette ? borneAcces(plage.max) : 'Plein soleil'}</span>
            </>
          )}
        </div>
      )}
    </CarteFlottante>
  )
}

function LecteurSoleil({ soleil, g }) {
  const { heure, date, saison, lecture, min, max } = soleil
  const jour = jourMois(date)
  const quand = [jour, heure == null ? '' : `${heure} h`].filter(Boolean).join(' · ')
  const valeur = heure ?? min
  const rempli = max > min ? Math.round(((valeur - min) / (max - min)) * 100) : 0
  return (
    <CarteFlottante className="cal-pan-lecteur" role="group" aria-label="Soleil">
      <button type="button" className="cal-pan-lecture" aria-label="Lire la journée" aria-pressed={!!lecture?.active}
        disabled={!lecture} onClick={g.lecture}>
        <Icone nom="lecture" taille={16} epaisseur={2} />
      </button>
      <div className="cal-pan-curseur">
        <div className="cal-pan-curseur-tete"><span>{`${min} h`}</span><strong>{quand}</strong><span>{`${max} h`}</span></div>
        <input type="range" min={min} max={max} step="1" className="cal-pan-heure" value={valeur}
          style={{ '--cal-pan-rempli': `${rempli}%` }}
          disabled={heure == null} aria-label="Heure du soleil"
          onChange={(e) => g.heure(e.target.value)} />
      </div>
      <Segmente libelle="Saison" grand valeur={saison}
        options={[{ valeur: 'winter', libelle: 'Hiver' }, { valeur: 'summer', libelle: 'Été' }]}
        onChange={g.saison} />
    </CarteFlottante>
  )
}

/** Lot 48 (ACAL1982 / ACAL2121) — la carte du soleil (légende + lecteur). Sur une scène COURTE (390 × 664 avec un bandeau,
    `data-scene-courte` posé par BandeauxCoque.jsx) elle recouvrait la cote du toit et son coin : la feuille la replie en une
    PUCE d'un toucher (44 px) qui l'ouvre et la referme. Rien n'est retiré du DOM ni de la fonction ; hors scène courte la puce
    est masquée et la carte s'affiche telle qu'avant. */
export function CarteSoleil({ children }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="cal-carte-soleil" data-testid="cal-carte-soleil" data-ouvert={ouvert ? '1' : '0'}>
      <button type="button" className="cal-soleil-puce" aria-expanded={ouvert} aria-label="Soleil : légende et heure"
        onClick={() => setOuvert((o) => !o)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        <span>Soleil</span>
      </button>
      {children}
    </div>
  )
}

export default function EtapePanneaux({
  calepinageId, lectureSeule = false, enregistreLe = null, contexte = null, contexteEnCours = false, parcours = null,
  builderApi = null,
}) {
  const raisonLecture = lectureSeule ? raisonLectureSeule(contexte) : null
  const [lu, rafraichir] = useConstructeur()
  const site = usePoseVivante(true, builderApi)
  // Lot 73 (sol-guide-2) — calepinage AU SOL (champ posé, aucun toit) : même lecture du document que `usePoseVivante`.
  let documentOutil = null
  try { documentOutil = builderApi?.serializeLayout?.() ?? null } catch { documentOutil = null }
  const etat = { ...lu, figures: sansPuissanceNulle(lu.figures, site), pan: contextePan(documentOutil), horsDocument: poseHorsDuDocument(documentOutil, lu.figures) } // ACAL1749 ; M1 — le pan ouvert
  const solPose = estCalepinageAuSol(documentOutil) ? { panneaux: site?.panneaux ?? null } : null
  // Chaque geste part au vrai contrôle, puis la lecture est refaite tout de suite (sinon elle suit 0,4 s plus tard).
  const g = Object.fromEntries(Object.entries(gestes).map(([nom, geste]) => [
    nom, (...args) => { geste(...args); rafraichir() },
  ]))
  const servi = useServi(calepinageId, enregistreLe, contexte, contexteEnCours)
  // Rejeu 24 (ACAL2028) — la part de la pose posée sans valeur : son motif servi par `couverture/?kwc=` (même lecture que les cartes).
  const poseModifiee = usePoseModifiee(calepinageId)
  const kwcSansPart = (poseModifiee || !etat.figures.couverture) && etat.figures.panneaux && etat.figures.watt ? (etat.figures.panneaux * etat.figures.watt) / 1000 : null
  const luePart = useCouvertureALaTaille(calepinageId, kwcSansPart)
  // Lot 23 / O-2 — scène modifiée non enregistrée : la simulation servie est celle d'une AUTRE pose, jamais dite ici.
  const tablette = useTablette()
  const [zoneSources, setZoneSources] = useState(null) // L93K — où le « Plus » du panneau reçoit l'origine des chiffres de la bande
  const dansTiroir = Boolean(useContext(ContexteCoque)?.tiroir)
  useCarteSoleilALEntree(etat.soleil.carte != null, rafraichir) // ACAL1981 — partagé avec la coque en Expert (ACAL1984)
  // Un clic sur une carte de taille peut faire passer le constructeur d'un sens de pose à l'autre : l'écran le dit.
  const [avant, setAvant] = useState(null)
  // Le sens POSÉ : le sens retenu par le moteur quand le choix est « Au mieux », sinon le sens choisi.
  const sensPose = etat.orientation === 'auto' ? (etat.sensRetenu ?? 'auto') : etat.orientation
  const bascule = avant && sensPose && sensPose !== avant ? { de: avant, vers: sensPose } : null
  const libelleSens = (v) => SENS_DE_POSE.find((o) => o.valeur === v)?.libelle ?? v
  const gestesEcran = {
    ...g,
    besoin: (n) => { setAvant(sensPose); g.besoin(n) },
    orientation: (v) => { setAvant(null); g.orientation(v) },
  }
  const choixSens = (
    <div data-testid="cal-panneaux-sens-pose">
      <Segmente libelle="Sens de pose" grand className="cal-segmente-pose" options={SENS_AVEC_PICTO}
        valeur={etat.orientation} raison={raisonLecture} onChange={(v) => { if (v !== etat.orientation) gestesEcran.orientation(v) }} />
    </div>
  )
  const puce = (
    <PuceResume zoneSources={zoneSources} poseModifiee={poseModifiee} partALaTaille={poseModifiee ? partServie(luePart.donnees?.couverture_pct)?.pct ?? null : null} dansTiroir={dansTiroir} figures={etat.figures} publiee={poseModifiee ? null : publieePourLaPose(servi.publiee, site)} site={site}
      aRefaire={servi.aRefaire} simulationEnCours={servi.simulationEnCours} relectureArretee={servi.relectureArretee} incomplete={poseModifiee ? null : servi.incomplete}
      partDeLaConception={servi.partDeLaConception} resultat={servi.resultat} enAttente={servi.resultatEnAttente}
      echecLecture={servi.resultatEchec} reessayerLecture={servi.relireResultatEchoue}
      prixManquants={servi.prixManquants}
      motifPart={luePart.donnees?.couverture_pct?.etat === 'omis' ? luePart.donnees?.motif : null}
      partPubliee={servi.resultat ? partDeLaPosePubliee(servi.resultat, contexte?.chiffrage) : null} chiffrage={contexte?.chiffrage ?? null} />
  )
  return (
    <div className="cal-pan">
      <ChoixModule etat={etat} entrees={servi.entrees} servis={servi.servis} lectureSeule={lectureSeule} raisonLecture={raisonLecture} g={g} />
      <CombienDePanneaux calepinageId={calepinageId} etat={etat} servi={servi} lectureSeule={lectureSeule} raisonLecture={raisonLecture} g={gestesEcran} builderApi={builderApi}
        poseModifiee={poseModifiee} chiffrage={contexte?.chiffrage ?? null} solPose={solPose} pompage={estAtelierPompage(contexte)} />
      {/* D-ACAL-169 — pourquoi un pan neuf ne part pas du panneau « Par défaut » : dit SOUS les cartes de taille (ACAL1835). */}
      {/* L93K (ACAL1835, ACAL1312) — tablette : quatre lignes de cause poussaient « Sens de pose » sous le pied ; elles sont dans « Plus ». */}
      {servi.departExplication && !tablette && <p className="cal-pan-note" data-zone="depart-hors-defaut">{servi.departExplication}</p>}
      <section className="cal-pan-section">
        {/* Lot 64 — le sens retenu « Au mieux » sur la ligne du titre, comme la pose actuelle. */}
        <div className="cal-pan-titre-ligne">
          <h2 className="cal-pan-titre">Sens de pose</h2>
          {etat.orientation === 'auto' && etat.sensRetenu && (
            <p className="cal-pan-note" data-zone="sens-retenu" role="status">
              {`Au mieux · ${libelleSens(etat.sensRetenu).toLowerCase()} retenu`}
            </p>
          )}
        </div>
        {tablette && etat.orientation !== 'auto' && (
          <p className="cal-pan-note" data-zone="sens-choisi">{libelleSens(etat.orientation)}</p>
        )}
        {!tablette && choixSens}
        {bascule && (
          <p className="cal-pan-note" data-zone="sens-bascule" role="status">
            {`Le sens de pose est passé de ${libelleSens(bascule.de)} à ${libelleSens(bascule.vers)} pour cette taille.`}
          </p>
        )}
      </section>
      {/* Lot 64 (ACAL1296 / ACAL1829) — maquette v2 : l'alerte suit « Sens de pose » ; plus bas, elle tombait sous le pli à 1440 × 900. */}
      <AlerteOmbre key={`${etat.ombre?.n ?? 0}-${etat.ombre?.perte ?? 0}`} ombre={etat.ombre} g={g} calepinageId={calepinageId} lectureSeule={lectureSeule} raisonLecture={raisonLecture} />
      {/* Maquette v2 : pas de « Retirer un panneau » — il garde sa fonction (T4-X7-012) dans « Personnaliser la disposition ». */}
      <ToitTerrasse documentOutil={documentOutil} />
      <PersonnaliserDisposition lectureSeule={lectureSeule} raisonLecture={raisonLecture} rafraichir={rafraichir} etat={etat} g={g}
        sens={tablette ? choixSens : null} depart={tablette ? servi.departExplication : null} zoneSources={tablette ? setZoneSources : null} />
      <AvisOmbresNonComptees manque={parcours?.manque} />
      <SurCarte>
        <HistoriqueCarte lectureSeule={lectureSeule} rafraichir={rafraichir} />
        {/* ACAL2138 — la carte résumé vient APRÈS la carte d'ensoleillement : à même empilement, le dernier posé est au-dessus, ses trois valeurs ne passent plus dessous. */}
        <CarteSoleil>
          {etat.soleil.carte && <LegendeSoleil carte={etat.soleil.carte} g={g} builderApi={builderApi} posee={etat.figures?.panneaux > 0 || servi.publiee?.panneaux > 0 || site?.panneaux > 0} />}
          <LecteurSoleil soleil={etat.soleil} g={g} />
        </CarteSoleil>
        {!dansTiroir && puce}
      </SurCarte>
      {/* ACAL1807 — au téléphone la puce couvrait un tiers de la carte : elle se lit en tête du tiroir (chiffres, « ? », phrases entières). */}
      {dansTiroir && <DansPanneau>{puce}</DansPanneau>}
    </div>
  )
}
