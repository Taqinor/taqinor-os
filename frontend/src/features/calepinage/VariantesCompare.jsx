import { useEffect, useMemo, useRef, useState } from 'react'
import { messageRefus } from './commun/refusServeur'
import { Link, useParams } from 'react-router-dom'
import { AlertCircle, Check } from 'lucide-react'
import calepinageApi from '../../api/calepinageApi'
import { cleDuCorps, oublierCle } from './cleIdempotence'
import useResource from '../../hooks/useResource'
import { estDelaiDepasse } from './delaiReseau'
import useSuiviJob from './production/useSuiviJob'
import Pourquoi from './commun/Pourquoi'
import { formatNumber, formatPercent } from '../../lib/format'
import { texteBloquant } from './refusDevis' // T4-X9-010 — LE nettoyage de T4-X5-007 (aucune clé interne à l'écran)
import { PARAM_ONGLET } from './atelier/onglets'
import { ecouterResultat } from './atelier/resultatPartage'
import { SORTIES_FERMETURE, fermetureAtelier } from './conflitEcriture'
import {
  Badge, Button, Card, Input, Spinner,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '../../ui'
import ZoneEcriture from './commun/ZoneEcriture'

/* ============================================================================
   CAL42 — COMPARER LES VARIANTES d'un calepinage (CAL105 fondue ici).
   ----------------------------------------------------------------------------
   Le serveur sert déjà la comparaison (CAL21) mais RIEN ne l'affichait ; cet écran
   est celui du module.

   TOUT VIENT DU CONTRAT `variantes_comparer.json` (CAL3, PACT10) — et RIEN
   n'est recalculé ici :
     * LES ÉCARTS SONT SERVEUR. `ecart_modules`, `ecart_kwc`, `ecart_p50_kwh`
       sont lus tels quels. Un écart recalculé à l'écran est une SECONDE source
       de vérité : elle finit par diverger du serveur et personne ne sait
       laquelle croire. La variante retenue porte `0` (un écart MESURÉ, nul par
       construction) ; un calepinage à UNE SEULE variante porte `null` partout —
       il n'y a rien à quoi se comparer, ce n'est pas un écart nul.
     * UNE VARIANTE NON SIMULÉE EST DITE NON SIMULÉE. `simulee: false` ⇒ toutes
       ses grandeurs de production valent `null`, et l'écran écrit « non
       simulée » — jamais `0`, qui se lirait « zéro kWh » là où personne n'a
       lancé de simulation. Même discipline pour les marges (`null` = rien de ce
       type n'a été mesuré, pas « au ras »).
     * AUCUNE CLÉ INVENTÉE. Ce que le contrat ne publie pas n'est pas affiché :
       le comparatif n'a ni vignette de plan, ni indice d'accès solaire propre —
       la seule grandeur d'ombrage publiée est le poste de perte `shading` des
       `pertes_dominantes`, avec SA SOURCE, et c'est donc elle qui est montrée.

   « RETENIR » appelle le serveur (CAL21) puis RECHARGE : l'ancienne retenue
   redevient non retenue parce que le serveur le dit, jamais parce que l'écran
   a basculé un drapeau local.
   ========================================================================== */

/* ACAL109/ACAL279 — le refus SERVEUR, mot pour mot, par LE décodeur commun
   (`commun/refusServeur.js` : `{detail}`, `{<champ>: [msg]}` — l'enveloppe
   `error` du handler n'est jamais un champ). */
const errMsg = messageRefus

/* Un délai dépassé n'est pas un refus : la lecture a pu aboutir côté serveur. */
const motifComparatif = (e) => (estDelaiDepasse(e)
  ? 'La réponse n’est pas arrivée à temps : le comparatif des variantes n’est pas chargé.'
  : errMsg(e, 'Impossible de charger le comparatif des variantes.'))

/* ACAL109 (D-ACAL-2) — ce que « Retenir » veut dire, dit à l'écran. */
const BANDEAU_RETENIR = 'Retenir rend cette variante conception courante : c’est elle que Générer le devis chiffre.'

/* R6-N2 — « Retenir » sur une variante JAMAIS simulée reste permis (le vendeur décide), mais l'écran le DIT, avant le geste et
   après : la production affichée n'est alors qu'une estimation de l'atelier, la simulation est à refaire. Mots déjà ceux de
   l'atelier : « Non simulée » (badge), « estimation », « Simulation à refaire » (T4-X2-002), étape « Les résultats ». */
const SUITE_AVANT_RETENIR = ' : une fois retenue, sa production peut n’être qu’une estimation de l’atelier. Simulation à refaire à l’étape Les résultats.'
const AVANT_RETENIR_SANS_SIMULATION = `Non simulée${SUITE_AVANT_RETENIR}`
const AVANT_RETENIR_PERIMEE = `Simulation périmée${SUITE_AVANT_RETENIR}` // lot 50 (rejeu 19) — simulée, mais calcul à refaire
/* Dite d'après les lignes RELUES : la phrase n'affirme « la simulation de la conception précédente ne s'applique plus » que si
   le serveur la sert périmée (ligne `courante` : `simulation_perimee`) ; une variante dupliquée de la conception courante
   garde la simulation en vigueur, et sans retenue antérieure il n'y a pas de « précédente » — rien n'est alors affirmé. */
const apresRetenirSansSimulation = (nom, simulationPerimee) => `« ${nom} » est retenue sans simulation propre`
  + (simulationPerimee
    ? ' : la production affichée n’est qu’une estimation de l’atelier, et la simulation de la conception précédente ne s’applique plus. Simulation à refaire à l’étape Les résultats.'
    : '.')

/** Une grandeur non mesurée vaut `null` ici — jamais `0` ; `Absent` l'écrit « — » AVEC sa raison (R104-5). */
const ou = (valeur, rendu) => (valeur === null || valeur === undefined ? null : rendu(valeur))

/* R104-5 — un « — » ne reste jamais muet : sa raison est au survol, dans la cellule (lecteur d'écran, ou texte visible
   avec `enClair`) et dans la légende du tableau. Les raisons sont DÉRIVÉES de ce que le serveur sert, jamais devinées. */
const NON_SERVI = 'non servi par le calcul'
function Absent({ raison, enClair = false }) {
  return (
    <span title={raison}>
      —<span className={enClair ? 'text-xs text-muted-foreground' : 'sr-only'}>{` (${raison})`}</span>
    </span>
  )
}
const ouAbsent = (valeur, raison, enClair = false) => valeur ?? <Absent raison={raison} enClair={enClair} />

/* Les cas où le serveur sert un écart `null` (`selectors.py::_ecart`) : une seule colonne, valeur absente d'ici ou de la
   référence (la retenue, sinon la conception courante). */
function raisonEcart(ligne, lignes, lire) {
  if (lignes.length < 2) return 'écart : il faut deux colonnes'
  if (lire(ligne) == null) return 'écart : valeur absente de cette colonne'
  const reference = lignes.find((l) => l.est_retenue) ?? lignes.find((l) => l.courante)
  if (reference && lire(reference) == null) return `écart : valeur absente de « ${reference.nom} »`
  return `écart : ${NON_SERVI}`
}
function raisonEcartP50(ligne, lignes) {
  const reference = lignes.find((l) => l.est_retenue) ?? lignes.find((l) => l.courante)
  if (lignes.length > 1 && reference && !reference.simulee) {
    return perimee(reference) ? `écart : simulation à relancer pour « ${reference.nom} »`
      : `écart : « ${reference.nom} » pas encore simulée`
  }
  return raisonEcart(ligne, lignes, (l) => l.production?.p50_kwh)
}

/* VX75 — le formatage des nombres vit dans `lib/format.js`, JAMAIS un
   `.toLocaleString` natif ici : une locale recopiée dans un écran est une
   seconde décision de rendu qui dérive au premier changement. */
const nombre = (v, decimales = 0) => ou(v, (x) => formatNumber(x, { decimals: decimales }))

/** Un écart signé — `0` est une vraie valeur (la retenue), `null` ne l'est pas. */
const ecart = (v, decimales = 0) => ou(v, (x) => {
  const n = Number(x)
  const texte = formatNumber(Math.abs(n), { decimals: decimales })
  if (!/[1-9]/.test(texte)) return '0'
  return `${n > 0 ? '+' : '−'}${texte}`
})

const pourcentage = (v) => ou(v, (x) => formatPercent(Number(x) * 100, { decimals: 1 })) // le PR, comme au héros de Résultats

function orientationTexte(o) {
  if (!o) return null
  const morceaux = [
    o.orientation_module,
    o.axe_rangee ? `rangées ${String(o.axe_rangee).replace('_', '-').toLowerCase()}` : null,
    o.azimut_deg != null ? `azimut ${nombre(o.azimut_deg)}°` : null,
    o.inclinaison_deg != null ? `inclinaison ${nombre(o.inclinaison_deg)}°` : null,
  ].filter(Boolean)
  return morceaux.length ? morceaux.join(' · ') : null
}

function margesTexte(ligne) {
  const m = ligne?.marges
  if (!m) return null
  const morceaux = [
    m.troncon_min_cm != null ? `tronçon ${nombre(m.troncon_min_cm, 1)} cm` : null,
    m.bande_min_cm != null ? `bande ${nombre(m.bande_min_cm, 1)} cm` : null,
    m.rangee_critique || null,
    m.obstacle_critique || null,
  ].filter(Boolean)
  return morceaux.length ? morceaux.join(' · ') : null
}

/* Le seul indicateur d'ombrage que le contrat publie : le poste `shading` des
   `pertes_dominantes`. NON exporté (`react-refresh/only-export-components` :
   un fichier de composant n'exporte que des composants) — il est vérifié à
   travers l'écran, où son résultat est de toute façon le seul qui compte. */
function ombragePublie(ligne) {
  const postes = ligne?.production?.pertes_dominantes
  if (!Array.isArray(postes)) return null
  return postes.find((p) => p?.poste === 'shading') || null
}

/* ACAL978 — la conception COURANTE est une colonne servie (`courante: true`,
   `id: null`) : sa clé d'affichage ne vient donc jamais de `id`. */
const cle = (ligne) => (ligne.courante ? 'courante' : String(ligne.id))
// lot 50 (rejeu 19) — une variante PÉRIMÉE est servie `simulee: false` ET `simulation_perimee: true` (selectors::
// _ligne_variante) : elle a été simulée, le calcul est à refaire — jamais « non simulée » à côté de « simulation périmée ».
const perimee = (ligne) => ligne.simulation_perimee === true
const sansProduction = (ligne) => (perimee(ligne) ? 'à relancer' : 'non simulée')

/** Le module servi (ACAL595) ; une partie manquante est nommée, jamais un « — » au milieu du texte. */
function moduleTexte(m) {
  if (!m) return null
  if (m.mixte) return 'mixte'
  if (!m.libelle && m.pmax_wc == null) return null
  return `${m.libelle || 'modèle non renseigné'} · ${m.pmax_wc == null ? 'puissance non renseignée' : `${nombre(m.pmax_wc)} Wc`}`
}

/* `rendu` rend `null` quand la grandeur manque ; `raison(ligne, lignes)` dit alors pourquoi. */
const LIGNES_TABLEAU = [
  { id: 'role', libelle: 'Rôle', rendu: (l) => l.role || null, raison: () => `rôle ${NON_SERVI}` },
  { id: 'statut', libelle: 'Statut', rendu: (l) => l.statut || null, raison: () => `statut ${NON_SERVI}` },
  // ACAL600 — le module servi (ACAL595) ; « à re-poser » vit dans le NOM (ACAL594).
  {
    id: 'module',
    libelle: 'Module',
    rendu: (l) => moduleTexte(l.module),
    raison: () => 'module non renseigné sur cette pose',
    note: (l) => (String(l.nom || '').endsWith('— à re-poser')
      ? <span className="block text-xs text-muted-foreground">À re-poser dans l’atelier : les cotes du module diffèrent</span>
      : null),
  },
  {
    id: 'modules',
    libelle: 'Modules',
    aide: <Pourquoi cle="comparatif.modules" />, // ACAL878
    rendu: (l) => (l.total_modules != null && l.total_optimal != null && l.total_optimal !== l.total_modules
      ? `${nombre(l.total_modules)} (optimal : ${nombre(l.total_optimal)})`
      : nombre(l.total_modules)),
    raison: () => 'nombre de modules non renseigné sur cette pose',
  },
  {
    id: 'kwc',
    libelle: 'Puissance (kWc)',
    aide: <Pourquoi cle="comparatif.kwc" />,
    rendu: (l) => nombre(l.kwc, 2),
    raison: () => 'puissance non renseignée sur cette pose',
  },
  {
    id: 'orientation',
    libelle: 'Orientation',
    rendu: (l) => orientationTexte(l.orientation),
    raison: () => 'orientation non renseignée sur cette pose',
  },
  { id: 'marges', libelle: 'Marges', rendu: margesTexte, raison: () => 'aucune marge mesurée sur cette pose' },
  { id: 'methode', libelle: 'Méthode', rendu: (l) => l.methode || null, raison: () => `méthode ${NON_SERVI}` },
  {
    id: 'ecart_modules',
    libelle: 'Écart modules / retenue',
    aide: <Pourquoi cle="comparatif.ecart" />,
    rendu: (l) => ecart(l.ecart_modules),
    raison: (l, lignes) => raisonEcart(l, lignes, (x) => x.total_modules),
  },
  {
    id: 'ecart_kwc',
    libelle: 'Écart kWc / retenue',
    aide: <Pourquoi cle="comparatif.ecart" />,
    rendu: (l) => ecart(l.ecart_kwc, 2),
    raison: (l, lignes) => raisonEcart(l, lignes, (x) => x.kwc),
  },
]
const RANGEE = Object.fromEntries(LIGNES_TABLEAU.map((rangee) => [rangee.id, rangee]))
const p50Texte = (l) => (l.simulee ? nombre(l.production?.p50_kwh) : sansProduction(l))
const prTexte = (l) => (l.simulee ? pourcentage(l.production?.performance_ratio) : sansProduction(l))

/* La légende du tableau : les raisons RENCONTRÉES, une fois chacune, par les mêmes fonctions que les cellules. */
function LegendeAbsences({ lignes }) {
  const raisons = new Set()
  lignes.forEach((l) => {
    LIGNES_TABLEAU.forEach((rangee) => { if (rangee.rendu(l) == null) raisons.add(rangee.raison(l, lignes)) })
    if (p50Texte(l) == null || prTexte(l) == null) raisons.add(NON_SERVI)
  })
  if (!raisons.size) return null
  return (
    <div className="border-t border-border/60 p-3 text-xs text-muted-foreground" data-zone="legende-absences">
      <p>Pourquoi un « — » dans ce tableau :</p>
      <ul className="list-disc pl-5">{[...raisons].map((raison) => <li key={raison}>{raison}</li>)}</ul>
    </div>
  )
}

const LienVersions = () => (
  <Link to={{ search: `?${PARAM_ONGLET}=versions` }} className="underline">Ouvrir les versions</Link>
)
const LienElectrique = () => (
  <Link to={{ search: `?${PARAM_ONGLET}=decisions-electriques` }} className="underline">Ouvrir l’étape Électrique</Link>
)

/* R104-10 — défaire un « Retenir ». TOUT est servi par le comparatif, lu des versions : l'offre (`retour_possible`) et le
   verdict du dernier retour (`dernier_retour`, empreinte du dessin ET de l'entrée électrique). Rien n'est gardé dans le
   navigateur : `onRecharger` recharge toute la page, et l'offre doit survivre à la fermeture de l'onglet. */
function RetourVariante({ offre, dernier, lignes, onRevenir, enCours, refus }) {
  if (!offre && !dernier) return null
  const retenue = lignes.find((l) => l.est_retenue)
  const etat = retenue ? `« ${retenue.nom} » est de nouveau retenue` : 'Plus aucune variante n’est retenue'
  const quittee = lignes.find((l) => l.id != null && l.id === offre?.variante_id)?.nom ?? 'cette variante'
  return (
    <Card className="space-y-2 p-3 text-sm" data-zone="retour-variante">
      {dernier ? (
        <p role="status">
          {dernier.exacte ? `${etat}, avec exactement la pose d’avant.` : (
            <>
              {`${etat}, mais ${retenue ? 'sa pose' : 'la pose'} n’est pas exactement celle d’avant : pour la retrouver, restaurez la version « ${dernier.version.libelle} ». `}
              <LienVersions />
            </>
          )}
        </p>
      ) : null}
      {/* R104-10-a — un geste que le serveur refuserait n'est pas offert : sa raison, telle que servie. */}
      {offre?.refus ? <p className="text-muted-foreground">{offre.refus}</p> : offre ? (
        <>
          <p>
            {offre.precedente
              ? `Avant « ${quittee} », la variante retenue était « ${offre.precedente.nom} ». Revenir la retient de nouveau et remet sa pose ; « ${quittee} » reste dans la liste.`
              : `Revenir remet la pose d’avant « ${quittee} » : aucune variante ne sera retenue, et « ${quittee} » reste dans la liste.`}
          </p>
          {offre.avertissements.map((phrase) => <p key={phrase} className="text-muted-foreground">{phrase}</p>)}
          <ZoneEcriture>
          <Button size="sm" variant="outline" disabled={enCours} onClick={() => onRevenir(offre)}>
            Revenir à la pose précédente
          </Button>
          </ZoneEcriture>
        </>
      ) : null}
      {refus ? (
        <p role="alert" className="text-xs text-destructive">
          {refus.message}{refus.electrique ? <> <LienElectrique /></> : null}
        </p>
      ) : null}
    </Card>
  )
}

function EtiquetteVariante({ ligne }) {
  return (
    <div className="space-y-1">
      <div className="font-medium">{ligne.nom}</div>
      {ligne.est_retenue ? <Badge>Retenue</Badge> : null}
      {!ligne.simulee && !perimee(ligne) ? <Badge variant="outline">Non simulée</Badge> : null}
      {/* ACAL113 — la fraîcheur et la SOURCE des mesures, servies (contrat
          variantes_comparer.json) : jamais déduites à l'écran. */}
      {ligne.simulation_perimee === true ? (
        <Badge variant="outline" data-testid={`cal-badge-perimee-${cle(ligne)}`}>
          simulation périmée
        </Badge>
      ) : null}
      {!ligne.simulee && ligne.source_mesures === 'conception' ? (
        <Badge variant="outline" data-testid={`cal-badge-dessin-${cle(ligne)}`}>
          mesures du dessin
        </Badge>
      ) : null}
    </div>
  )
}

/* ACAL113 — « Simuler cette variante » : poste `{variante_id, forcer}` et suit le
   job par LE suivi partagé de PanneauProduction (`useSuiviJob`), jamais un
   second ; à l'issue, le comparatif est RELU du serveur. */
function BoutonSimulerVariante({ calepinageId, ligne, onTermine, onRefus }) {
  const suiviJob = useSuiviJob({
    intervalleMs: 2000,
    surIssue: (issue) => {
      if (issue.etat === 'succes') onTermine?.()
      else onRefus?.(issue.refus?.motif || 'La simulation de cette variante a échoué.')
    },
    surInterruption: () => onRefus?.('Le suivi du calcul de fond a été interrompu.'),
  })
  const lancer = () => {
    suiviJob.lancer(calepinageApi.calepinages.simulerVariante(calepinageId, ligne.id), {
      surSynchrone: () => onTermine?.(),
      surErreur: (e) => onRefus?.(errMsg(e, 'Impossible de simuler cette variante.')),
    })
  }
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={lancer}
      disabled={suiviJob.enCours}
      data-testid={`cal-variante-simuler-${ligne.id}`}
    >
      {suiviJob.enCours ? 'Simulation…' : 'Simuler cette variante'}
    </Button>
  )
}

/* ── La vue CÔTE À CÔTE de deux variantes ─────────────────────────────────── */
function CoteACote({ lignes }) {
  /* `null` = « pas encore choisi par l'utilisateur » : la sélection par défaut
     est DÉRIVÉE des données au rendu, jamais posée par un effet (un setState
     dans un effet provoque un rendu en cascade — et ici il n'apporte rien). */
  const [gaucheChoisie, setGauche] = useState(null)
  const [droiteChoisie, setDroite] = useState(null)

  const parDefaut = useMemo(() => {
    if (!lignes.length) return { gauche: '', droite: '' }
    const retenue = lignes.find((l) => l.est_retenue) ?? lignes[0]
    const autre = lignes.find((l) => cle(l) !== cle(retenue)) ?? retenue
    return { gauche: cle(retenue), droite: cle(autre) }
  }, [lignes])

  const gauche = gaucheChoisie ?? parDefaut.gauche
  const droite = droiteChoisie ?? parDefaut.droite

  const paire = [gauche, droite].map(
    (choisie) => lignes.find((l) => cle(l) === String(choisie)) || null)

  // La même valeur et la même raison que la rangée du tableau, la raison écrite en toutes lettres.
  const enClair = (rangee, ligne, valeur = RANGEE[rangee].rendu(ligne)) => (
    ouAbsent(valeur, RANGEE[rangee].raison(ligne, lignes), true))

  if (lignes.length < 2) {
    return (
      <Card className="p-4 text-sm text-muted-foreground" data-testid="cal-cote-a-cote-vide">
        Ce calepinage ne porte qu’une conception : il n’y a rien à comparer côte à côte.
      </Card>
    )
  }

  return (
    <Card className="space-y-3 p-4" data-testid="cal-cote-a-cote">
      <h2 className="text-sm font-semibold">Côte à côte</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {[[gauche, setGauche, 'Variante de gauche'], [droite, setDroite, 'Variante de droite']]
          .map(([valeur, poser, libelle]) => (
            <Select key={libelle} value={valeur ?? ''} onValueChange={poser}>
              <SelectTrigger aria-label={libelle}><SelectValue placeholder={libelle} /></SelectTrigger>
              <SelectContent>
                {lignes.map((l) => (
                  <SelectItem key={cle(l)} value={cle(l)}>{l.nom}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {paire.map((ligne, i) => (
          <div key={i} className="space-y-1 rounded-md border border-border p-3 text-sm">
            {ligne ? (
              <>
                <EtiquetteVariante ligne={ligne} />
                <Ligne libelle="Plan" valeur={(
                  <>
                    {enClair('orientation', ligne)}{' · '}{enClair('methode', ligne)}
                  </>
                )} />
                <Ligne libelle="Modules" valeur={enClair('modules', ligne, nombre(ligne.total_modules))} />
                <Ligne libelle="Puissance (kWc)" valeur={enClair('kwc', ligne)} />
                <Ligne
                  libelle="Ombrage (poste de perte)"
                  valeur={ligne.simulee
                    ? ouAbsent(ou(ombragePublie(ligne), (p) => (p.pct == null ? null
                      : `${nombre(p.pct, 1)} % — ${p.source || 'source non servie'}`)), 'ombrage absent des pertes servies', true)
                    : sansProduction(ligne)}
                />
                <Ligne
                  libelle="Production P50 (kWh)"
                  valeur={ouAbsent(p50Texte(ligne), NON_SERVI, true)}
                />
                <Ligne libelle="Écart modules / retenue" valeur={enClair('ecart_modules', ligne)} />
                <Ligne libelle="Écart kWc / retenue" valeur={enClair('ecart_kwc', ligne)} />
                <Ligne
                  libelle="Écart P50 / retenue"
                  valeur={ligne.simulee
                    ? ouAbsent(ecart(ligne.ecart_p50_kwh), raisonEcartP50(ligne, lignes), true)
                    : sansProduction(ligne)}
                />
              </>
            ) : <span className="text-muted-foreground">Choisissez une variante.</span>}
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ACAL884 — les hypothèses de pertes et de météo comparées (`hypotheses`,
   ACAL883) : servies telles quelles, dans l'ordre servi ; `null` ⇒ rien. */
function HypothesesComparees({ hypotheses, lignes }) {
  if (!hypotheses || typeof hypotheses.identiques !== 'boolean') return null
  const nomDe = (id) => lignes.find((l) => String(l.id) === String(id))?.nom ?? `variante ${id}`
  const nonSimulees = lignes.filter((l) => !l.simulee && !perimee(l)).length
  const aRelancer = lignes.filter((l) => !l.simulee && perimee(l)).length
  const differences = Array.isArray(hypotheses.differences) ? hypotheses.differences : []
  return (
    <div className="space-y-1 text-sm" data-testid="cal-variantes-hypotheses">
      {hypotheses.identiques ? (
        <p data-testid="acal884-identiques">Mêmes hypothèses de pertes et de météo pour toutes les variantes comparées</p>
      ) : (
        <>
          <p className="font-medium">Hypothèses différentes :</p>
          <ul className="list-disc pl-5">
            {differences.map((d) => (
              <li key={d.cle} data-testid={`acal884-difference-${d.cle}`}>
                {`${d.libelle} (${Object.entries(d.valeurs || {})
                  .map(([id, v]) => `${v ?? 'non publiée'} chez ${nomDe(id)}`).join(', ')})`}
              </li>
            ))}
          </ul>
        </>
      )}
      {nonSimulees > 0 && (
        <p className="text-muted-foreground" data-testid="acal884-non-simulees">
          {`${nonSimulees} variante(s) non comparée(s) : pas encore simulée(s)`}
        </p>
      )}
      {aRelancer > 0 && (
        <p className="text-muted-foreground" data-testid="acal884-perimees">
          {`${aRelancer} variante(s) non comparée(s) : simulation périmée, à relancer`}
        </p>
      )}
    </div>
  )
}

function Ligne({ libelle, valeur }) {
  return (
    <div className="flex gap-2">
      <span className="w-44 shrink-0 text-muted-foreground">{libelle}</span>
      <span>{valeur}</span>
    </div>
  )
}

/* VAR-OUTILS-FERMES — à la place des gestes : la raison (les mots de l'atelier) et, s'il existe, le geste pour en sortir. */
function GestesFermes({ fermeture, calepinageId }) {
  return (
    <Card className="space-y-1 p-3 text-sm" role="status" data-zone="variantes-fermees">
      <p>{fermeture.raison}</p>
      {SORTIES_FERMETURE[fermeture.etat] ? <p className="text-muted-foreground">{SORTIES_FERMETURE[fermeture.etat]}</p> : null}
      {fermeture.etat === 'variante' ? (
        <Link to={`/calepinage/${calepinageId}?${PARAM_ONGLET}=variantes`}
          className="inline-flex min-h-[44px] items-center underline">
          Ouvrir le calepinage principal
        </Link>
      ) : null}
    </Card>
  )
}

export default function VariantesCompare({ calepinageId = null, onRecharger = null, lectureSeule = false, fermeture = null, raisonDite = false } = {}) {
  // VAR-BON-DOSSIER — ouvert depuis un devis, `:id` de la route est le numéro du DEVIS : le dossier est celui que le rail passe.
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute
  const [erreurAction, setErreurAction] = useState(null)
  const [enCours, setEnCours] = useState(null)

  // CALX37 — création/duplication de variante. `formulaire` porte soit
  // `{ mode: 'creer' }`, soit `{ mode: 'dupliquer', varianteId }`, soit
  // (ACAL109) `{ mode: 'renommer', varianteId }` ; `null` = pas de formulaire
  // ouvert. Un SEUL formulaire à la fois.
  // ACAL109 — la suppression demande une CONFIRMATION en ligne (jamais une
  // popup système) : `suppression` = l'id de la variante à confirmer.
  const [suppression, setSuppression] = useState(null)
  const [formulaire, setFormulaire] = useState(null)
  const [nomSaisi, setNomSaisi] = useState('')
  const [erreurNom, setErreurNom] = useState(null)
  const [creationEnCours, setCreationEnCours] = useState(false)

  const { data, loading, error, refetch } = useResource(
    (p) => calepinageApi.calepinages.comparer(p.id),
    { id },
    {
      initialData: null,
      select: (res) => res?.data ?? null,
      errorMessage: motifComparatif,
    },
  )

  const lignes = useMemo(() => (Array.isArray(data?.lignes) ? data.lignes : []), [data])
  // N25 — une simulation relancée (« Retenir ») finit pendant qu'on lit le tableau : la lecture publiée de `resultat/` qui
  // contredit la colonne « Conception courante » fait relire `comparer/`, une fois par publication.
  const [publie, setPublie] = useState(null)
  useEffect(() => ecouterResultat(id, (d) => setPublie({ d })), [id])
  const traite = useRef(null)
  useEffect(() => {
    const courante = lignes.find((l) => l.courante)
    if (!publie?.d || !courante || traite.current === publie) return
    traite.current = publie
    const perimee = publie.d.simulation_perimee === true
    if (perimee !== (courante.simulation_perimee === true) || (!perimee && publie.d.simule === true && !courante.simulee)) refetch()
  }, [publie, lignes, refetch])
  // ACAL978 — la courante n'est pas une variante : elle ne compte ni pour le
  // libellé du bouton de création ni pour l'état « aucune variante ».
  const nombreVariantes = lignes.filter((l) => !l.courante).length

  // T4-X9-010 — le refus de « Retenir » se dit À CÔTÉ du bouton cliqué (plus tout en haut de l'onglet, hors de la vue).
  const [refusRetenir, setRefusRetenir] = useState(null)
  // R6-N2 — l'identifiant de la variante qu'on vient de retenir SANS simulation ; la phrase est DÉRIVÉE des lignes relues
  // (affichée tant que cette ligne est encore retenue et non simulée) : simuler la variante, ou en retenir une autre, l'éteint.
  const [retenueSansSimulationId, setRetenueSansSimulationId] = useState(null)
  const retenueSansSimulation = retenueSansSimulationId == null ? null
    : lignes.find((l) => l.id === retenueSansSimulationId && l.est_retenue && !l.simulee) ?? null
  const simulationPerimee = lignes.find((l) => l.courante)?.simulation_perimee === true
  const cleRetenir = useRef(null)
  const [refusRetour, setRefusRetour] = useState(null)
  const cleRevenir = useRef(null)
  const retenir = async (ligne) => {
    setErreurAction(null)
    setRefusRetenir(null)
    setRefusRetour(null)
    setRetenueSansSimulationId(null)
    setEnCours(ligne.id)
    try {
      // T4-X9-010 — le refus est dit sous le bouton : le toast global (qui imprimait la clé interne) est coupé.
      // Lot 70 — clé d'idempotence (le serveur la lit : deux « retenir » de la même clé ne basculent qu'une fois) : réponse
      // perdue puis nouvel appui = MÊME clé ; `config` va tel quel à axios, l'en-tête n'a pas besoin d'un autre paramètre.
      await calepinageApi.calepinages.retenirVariante(id, ligne.id, {
        suppressErrorToast: true,
        headers: { 'Idempotency-Key': cleDuCorps(cleRetenir, { id, variante: ligne.id }) },
      })
      oublierCle(cleRetenir)
      if (!ligne.simulee) setRetenueSansSimulationId(ligne.id)
      // On RECHARGE : c'est le serveur qui dé-retient la précédente.
      await refetch()
      // T4-X5-014 — retenir ÉCRIT la conception courante (`services/variantes.py::retenir_variante`) : l'atelier entier
      // la relit (scène, étape Documents, « Générer le devis »), sinon l'avis « Choisissez d'abord une variante
      // retenue » restait jusqu'au rechargement — et « Enregistrer » aurait republié la copie d'avant.
      if (typeof onRecharger === 'function') await onRecharger()
    } catch (e) {
      if (e?.response) oublierCle(cleRetenir) // un refus servi : la prochaine tentative est une nouvelle demande
      const message = texteBloquant(errMsg(e, 'Impossible de retenir cette variante.'))
      setRefusRetenir({ id: ligne.id, message, electrique: /électrique/i.test(message) })
    } finally {
      setEnCours(null)
    }
  }

  /* R104-10 — le retour : l'action inverse de « Retenir », jouée par le serveur sous le même verrou ; le comparatif relu
     porte le verdict. */
  const revenir = async (offre) => {
    setErreurAction(null)
    setRefusRetenir(null)
    setRefusRetour(null)
    setRetenueSansSimulationId(null)
    setEnCours(offre.variante_id)
    try {
      await calepinageApi.calepinages.nePlusRetenirVariante(id, offre.variante_id, {
        suppressErrorToast: true,
        headers: { 'Idempotency-Key': cleDuCorps(cleRevenir, { id, variante: offre.variante_id, version: offre.version.id }) },
      })
      oublierCle(cleRevenir)
      await refetch()
      if (typeof onRecharger === 'function') await onRecharger()
    } catch (e) {
      if (e?.response) oublierCle(cleRevenir)
      const message = texteBloquant(errMsg(e, 'Impossible de revenir à la pose précédente.'))
      setRefusRetour({ message, electrique: /électrique/i.test(message) })
    } finally {
      setEnCours(null)
    }
  }

  const ouvrirCreation = () => { setFormulaire({ mode: 'creer' }); setNomSaisi(''); setErreurNom(null) }
  const ouvrirDuplication = (varianteId) => {
    setFormulaire({ mode: 'dupliquer', varianteId }); setNomSaisi(''); setErreurNom(null)
  }
  const ouvrirRenommage = (ligne) => {
    setFormulaire({ mode: 'renommer', varianteId: ligne.id }); setNomSaisi(ligne.nom || ''); setErreurNom(null)
  }
  const fermerFormulaire = () => { setFormulaire(null); setNomSaisi(''); setErreurNom(null) }

  const supprimer = async (ligne) => {
    setErreurAction(null)
    setEnCours(ligne.id)
    try {
      await calepinageApi.calepinages.supprimerVariante(id, ligne.id)
      setSuppression(null)
      await refetch()
    } catch (e) {
      // Le refus du serveur (variante RETENUE) est affiché TEL QUEL.
      setErreurAction(errMsg(e, 'Impossible de supprimer cette variante.'))
      setSuppression(null)
    } finally {
      setEnCours(null)
    }
  }

  const confirmerFormulaire = async () => {
    // Un nom vide est REFUSÉ avant tout appel réseau — jamais un POST pour
    // apprendre ensuite que le serveur, lui, l'a refusé.
    const nom = nomSaisi.trim()
    if (!nom) {
      setErreurNom('Le nom de la variante est obligatoire.')
      return
    }
    setErreurNom(null)
    setErreurAction(null)
    setCreationEnCours(true)
    try {
      if (formulaire.mode === 'creer') {
        const reponse = await calepinageApi.calepinages.layout(id)
        const roofLayout = reponse?.data?.roof_layout ?? null
        await calepinageApi.calepinages.creerVariante(id, { nom, roof_layout: roofLayout })
      } else if (formulaire.mode === 'renommer') {
        await calepinageApi.calepinages.modifierVariante(id, formulaire.varianteId, { nom })
      } else {
        await calepinageApi.calepinages.dupliquerVariante(id, formulaire.varianteId, nom)
      }
      await refetch()
      fermerFormulaire()
    } catch (e) {
      setErreurAction(errMsg(e, {
        creer: 'Impossible de créer cette variante.',
        renommer: 'Impossible de renommer cette variante.',
      }[formulaire.mode] ?? 'Impossible de dupliquer cette variante.'))
    } finally {
      setCreationEnCours(false)
    }
  }

  if (loading && !data) return <div className="flex justify-center py-10"><Spinner /></div>
  // Un rafraîchissement en échec ne vide jamais le comparatif déjà lu.
  const echec = error ? (
    <Card className="flex flex-wrap items-center gap-3 p-4 text-sm text-destructive" role="alert">
      <span>{data ? `Le comparatif affiché n’a pas été actualisé. ${error}` : error}</span>
      <Button size="sm" variant="outline" onClick={refetch}>Réessayer</Button>
    </Card>
  ) : null
  if (echec && !data) return echec

  return (
    <div className="space-y-4">
      {echec}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Comparer les variantes</h1>
        {/* N26 — atelier en lecture seule (archivé, devis figé, sans droit, variante) : aucune écriture n'est offerte. */}
        {!lectureSeule && (
          <ZoneEcriture>
          <Button size="sm" variant="outline" onClick={ouvrirCreation}
            data-testid="cal-variante-nouvelle">
            {nombreVariantes
              ? 'Nouvelle variante depuis la conception courante'
              : 'Créer une variante depuis la conception courante'}
          </Button>
          </ZoneEcriture>
        )}
      </div>

      {/* `raisonDite` : le bandeau de l'atelier, juste au-dessus, la dit déjà avec le geste pour en sortir. */}
      {lectureSeule && !raisonDite ? <GestesFermes fermeture={fermeture ?? fermetureAtelier(null)} calepinageId={id} /> : null}

      {/* ACAL109 (D-ACAL-2) — ce que « Retenir » change, et ce que le devis chiffre. */}
      <p className="text-sm text-muted-foreground" data-testid="cal-variantes-bandeau">
        {BANDEAU_RETENIR}
      </p>

      {retenueSansSimulation ? (
        <Card className="p-3 text-sm" role="status" data-testid="cal-variante-retenue-sans-simulation">
          {apresRetenirSansSimulation(retenueSansSimulation.nom, simulationPerimee)}
        </Card>
      ) : null}

      <RetourVariante
        offre={lectureSeule ? null : data?.retour_possible}
        dernier={data?.dernier_retour}
        lignes={lignes}
        onRevenir={revenir}
        enCours={enCours != null}
        refus={refusRetour}
      />

      {formulaire ? (
        <ZoneEcriture>
        <Card className="space-y-2 p-3" data-testid="cal-variante-formulaire">
          <div className="text-sm font-medium">
            {{
              creer: 'Nouvelle variante depuis la conception courante',
              renommer: 'Renommer cette variante',
            }[formulaire.mode] ?? 'Dupliquer cette variante'}
          </div>
          <Input
            aria-label="Nom de la variante"
            placeholder="Nom de la variante"
            value={nomSaisi}
            onChange={(e) => setNomSaisi(e.target.value)}
            data-testid="cal-variante-nom"
          />
          {erreurNom ? (
            <p role="alert" className="text-xs text-destructive" data-testid="cal-variante-nom-erreur">
              {erreurNom}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button size="sm" onClick={confirmerFormulaire} disabled={creationEnCours}
              data-testid="cal-variante-confirmer">
              {creationEnCours
                ? 'En cours…'
                : ({ creer: 'Créer', renommer: 'Renommer' }[formulaire.mode] ?? 'Dupliquer')}
            </Button>
            <Button size="sm" variant="ghost" onClick={fermerFormulaire} disabled={creationEnCours}>
              Annuler
            </Button>
          </div>
        </Card>
        </ZoneEcriture>
      ) : null}

      {erreurAction ? (
        <Card className="border-destructive/50 bg-destructive/5 p-3" role="alert">
          <div className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{erreurAction}</span>
          </div>
        </Card>
      ) : null}

      {!nombreVariantes ? (
        <Card className="p-4 text-sm text-muted-foreground" data-testid="cal-variantes-vide">
          Aucune variante à comparer pour ce calepinage{lectureSeule ? '.' : ' : créez-en une depuis la conception courante.'}
        </Card>
      ) : null}

      {Array.isArray(data?.introuvables) && data.introuvables.length > 0 ? (
        <Card className="p-3 text-sm text-muted-foreground" data-testid="cal-introuvables">
          {`Variantes demandées mais introuvables : ${data.introuvables.join(', ')}`}
        </Card>
      ) : null}

      {lignes.length > 0 && (
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm" data-testid="cal-tableau-variantes">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="p-3 text-left font-medium">Variante</th>
              {lignes.map((ligne) => (
                <th key={cle(ligne)} scope="col" className="p-3 text-left align-top">
                  <EtiquetteVariante ligne={ligne} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LIGNES_TABLEAU.map((rangee) => (
              <tr key={rangee.id} className="border-b border-border/60">
                <th scope="row" className="p-3 text-left font-normal text-muted-foreground">
                  {rangee.libelle}{rangee.aide}
                </th>
                {lignes.map((ligne) => (
                  <td key={cle(ligne)} className="p-3" data-testid={`cal-${rangee.id}-${cle(ligne)}`}>
                    {ouAbsent(rangee.rendu(ligne), rangee.raison(ligne, lignes))}{rangee.note?.(ligne)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-b border-border/60">
              <th scope="row" className="p-3 text-left font-normal text-muted-foreground">
                Production P50 (kWh)<Pourquoi cle="comparatif.p50_kwh" />
              </th>
              {lignes.map((ligne) => (
                <td key={cle(ligne)} className="p-3" data-testid={`cal-p50-${cle(ligne)}`}>
                  {ouAbsent(p50Texte(ligne), NON_SERVI)}
                </td>
              ))}
            </tr>
            <tr className="border-b border-border/60">
              <th scope="row" className="p-3 text-left font-normal text-muted-foreground">
                Performance ratio
              </th>
              {lignes.map((ligne) => (
                <td key={cle(ligne)} className="p-3" data-testid={`cal-pr-${cle(ligne)}`}>
                  {ouAbsent(prTexte(ligne), NON_SERVI)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-3 text-left font-normal text-muted-foreground">
                Décision
              </th>
              {lignes.map((ligne) => (ligne.courante ? (
                <td key={cle(ligne)} className="space-y-1 p-3">
                  <Link
                    to={`/calepinage/${id}`}
                    className="inline-flex min-h-[44px] items-center text-sm font-medium underline"
                    data-testid="acal978-ouvrir-atelier"
                  >
                    Ouvrir dans l’atelier
                  </Link>
                </td>
              ) : (
                <td key={cle(ligne)} className="space-y-1 p-3">
                  <ZoneEcriture>
                  {ligne.est_retenue ? (
                    <span
                      className="inline-flex items-center gap-1 text-sm text-muted-foreground"
                      data-testid={`cal-retenue-${ligne.id}`}
                    >
                      <Check size={15} aria-hidden="true" />
                      Retenue
                    </span>
                  ) : lectureSeule ? null : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={enCours != null}
                      onClick={() => retenir(ligne)}
                    >
                      Retenir
                    </Button>
                  )}
                  {!lectureSeule && !ligne.est_retenue && !ligne.simulee ? (
                    <p className="mt-1 max-w-xs text-xs text-muted-foreground"
                      data-testid={`cal-variante-sans-simulation-${ligne.id}`}>
                      {perimee(ligne) ? AVANT_RETENIR_PERIMEE : AVANT_RETENIR_SANS_SIMULATION}
                    </p>
                  ) : null}
                  {refusRetenir?.id === ligne.id ? (
                    <p role="alert" className="mt-1 max-w-xs text-xs text-destructive"
                      data-testid={`cal-variante-refus-${ligne.id}`}>
                      {refusRetenir.message}
                      {refusRetenir.electrique ? (
                        <> <LienElectrique /></>
                      ) : null}
                    </p>
                  ) : null}
                  {!lectureSeule && (
                    <>
                    <div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => ouvrirDuplication(ligne.id)}
                        data-testid={`cal-variante-dupliquer-${ligne.id}`}
                      >
                        Dupliquer
                      </Button>
                    </div>
                    <div>
                      <BoutonSimulerVariante
                        calepinageId={id}
                        ligne={ligne}
                        onTermine={refetch}
                        onRefus={setErreurAction}
                      />
                    </div>
                    <div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => ouvrirRenommage(ligne)}
                        data-testid={`cal-variante-renommer-${ligne.id}`}
                      >
                        Renommer
                      </Button>
                    </div>
                    <div>
                      {suppression === ligne.id ? (
                        <span className="inline-flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={enCours != null}
                            onClick={() => supprimer(ligne)}
                            data-testid={`cal-variante-supprimer-confirmer-${ligne.id}`}
                          >
                            Confirmer la suppression
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setSuppression(null)}>
                            Annuler
                          </Button>
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSuppression(ligne.id)}
                          data-testid={`cal-variante-supprimer-${ligne.id}`}
                        >
                          Supprimer
                        </Button>
                      )}
                    </div>
                    </>
                  )}
                  </ZoneEcriture>
                </td>
              )))}
            </tr>
          </tbody>
        </table>
        <LegendeAbsences lignes={lignes} />
      </Card>
      )}

      {lignes.length > 0 && <HypothesesComparees hypotheses={data?.hypotheses} lignes={lignes} />}

      {lignes.length > 0 && <CoteACote lignes={lignes} />}
    </div>
  )
}
