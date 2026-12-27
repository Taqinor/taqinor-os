import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import RetourAtelier from '../atelier/RetourAtelier'
import Pourquoi from '../commun/Pourquoi'
import ChoixPompe from './ChoixPompe'
import { PHRASE_SANS_VARIATEUR } from '../../ventes/etudePompagePreviewPur'
import { oublierLecturesServies, useLectureServie } from '../atelier/coque/etapes/panneaux/lectures'
import { totalPose } from '../surfacePose'
import { formatNumber } from '../../../lib/format'
import { libelleSource } from '../production/DiagrammePertes.helpers'
import { accord, compte } from '@roofpro/accord'

/* ============================================================================
   CAL159 — L'ÉCRAN POMPAGE DU MODULE : puits, besoin, réservoir, volumes.
   ----------------------------------------------------------------------------
   L'atelier (`pages/ventes/ToitureDesign`) est un atelier de TOITURE : il n'a
   aucune surface pompage. Lorentz COMPASS montre dans un même écran la courbe
   de pompe, le point de fonctionnement et la plage de travail ; c'est cet écran
   qui manquait au module.

   AUCUNE INTERPOLATION ICI. La règle de la tâche est explicite : « toutes les
   valeurs viennent du backend, aucune interpolation de courbe côté écran ». Ce
   composant N'A DONC AUCUN CALCUL : il POSTe la saisie sur
   `/calepinage/calepinages/<pk>/pompage/` (CAL159 moitié serveur, contrat
   `calepinage_pompage.json`) et DESSINE ce que le serveur rend — la courbe
   telle qu'elle est servie, le point de fonctionnement tel qu'il est calculé.
   Deux implémentations d'une seule formule finissent toujours par diverger :
   c'est la raison d'être de la porte HTTP.

   ERREUR SOUS LE CHAMP FAUTIF (règle fondateur) : le serveur rend
   `erreurs: {champ: message}` ; chaque message se pose SOUS son champ, et un
   bandeau NOMME les champs concernés — jamais un « Non enregistré » générique.

   ZÉRO CHIFFRE INVENTÉ : une valeur absente rend « — », jamais 0. Un volume
   non calculable (pompe sans courbe, donc aucune pompe retenue) rend
   « non calculé — pompe sans courbe » : jamais un m³/jour fabriqué.
   ========================================================================== */

const MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']

/** Une grandeur du serveur, ou le tiret de l'inconnu. Jamais un zéro. Un nombre s'écrit à la française
    (« 4,18 °C »), par le formateur commun de l'application. */
function valeur(brut, suffixe = '') {
  if (brut === null || brut === undefined || brut === '') return '—'
  const texte = typeof brut === 'number' && Number.isFinite(brut) ? formatNumber(brut) : brut
  return `${texte}${suffixe}`
}

/* La source d'une température de dimensionnement, en mots (liste fermée du serveur : `saisie`, `tmy`, `TMY + NOCT
   fiche` — services/electrique.py). Les autres sources passent par la table commune du module (`libelleSource`). */
const SOURCE_TEMPERATURE = {
  saisie: 'saisie',
  tmy: 'année type (TMY)',
  'TMY + NOCT fiche': 'année type (TMY) et NOCT de la fiche',
  tmy_noct: 'année type (TMY) et NOCT de la fiche',
}
const sourceTemperature = (source) => SOURCE_TEMPERATURE[source] ?? libelleSource(source)

/* Lot 22 (restes-b 4) — la source d'une HMT en mots, jamais le code du serveur (`calculee`, `saisie`). Une source que
   la table ne connaît pas n'est pas imprimée brute : « — ». */
const SOURCE_HMT = {
  calculee: 'calculée',
  saisie: 'saisie',
  mesuree: 'mesurée sur site',
  mesure: 'mesurée sur site',
}
const sourceHmt =(source) => SOURCE_HMT[source] ?? '—'

/* La source de l'irradiation, en mots. Le serveur sert un code (`pvgis_live`, `pvgis_ville:<ville>`,
   `pvgis_ville_proche:<ville>~<n>km`, `repli`) : la distance de la ville de référence est la seule valeur reprise. */
function sourceIrradiation(brut) {
  const code = String(brut ?? '')
  if (!code) return '—'
  if (code === 'pvgis_live') return 'PVGIS, calculée au point du site'
  if (code.startsWith('pvgis_ville_proche')) {
    const km = /~(\d+)\s*km/.exec(code)
    return km ? `PVGIS, ville de référence la plus proche (à ${km[1]} km)` : 'PVGIS, ville de référence la plus proche'
  }
  if (code.startsWith('pvgis_ville')) return 'PVGIS, table de la ville du site'
  if (code === 'pvgis') return 'PVGIS'
  if (code === 'repli') return 'repli : calcul plat (débit × heures de pompage)'
  return '—'
}

/* Les champs de saisie, dans l'ordre du geste réel : le puits d'abord (ce
   qu'on mesure sur site), puis le besoin, puis le réservoir. `cle` est EXACTEMENT
   la clé que le serveur relit et celle qu'il nomme dans `erreurs` — c'est ce
   qui permet de poser le message SOUS le bon champ sans table de correspondance
   à tenir à la main. */
const CHAMPS = [
  ['puits', 'Le puits', [
    ['niveau_statique_m', 'Niveau statique (m)'],
    ['coefficient_rabattement_m_par_m3h', 'Rabattement spécifique (m par m³/h)'],
    ['longueur_tuyauterie_m', 'Longueur de tuyauterie (m)'],
    ['coefficient_frottement', 'Coefficient de frottement'],
    ['hauteur_refoulement_m', 'Hauteur de refoulement (m)'],
    ['hmt_saisie', 'HMT saisie (m) — si le puits n’est pas mesuré'],
  ]],
  /* AGR125 — les composantes de la HMT « comme au devis » (core/pompage
     `hmt_composantes`). AUCUN défaut : pertes singulières et pression de
     service restent vides tant qu'elles ne sont pas saisies ; le serveur
     nomme ce qui manque et retombe sur la HMT saisie. */
  ['hmt_composantes', 'La HMT calculée comme au devis', [
    ['niveau_dynamique_m', 'Niveau dynamique mesuré (m)'],
    ['denivele_m', 'Dénivelé (m)'],
    ['diametre_interieur_mm', 'Diamètre intérieur de la conduite (mm)'],
    ['materiau_conduite', 'Matériau de la conduite (PVC, PEHD…)', 'text'],
    ['c_hazen_williams', 'Coefficient de Hazen-Williams (C)'],
    ['pertes_singulieres_m', 'Pertes singulières (m)'],
    ['pression_service_bar', 'Pression de service (bar)'],
  ]],
  /* ACAL807 — le niveau d'eau saisonnier et la pose (ACAL806, ACAL1113,
     ACAL1114) ; les mois de niveau bas sont des pastilles sous ce groupe. */
  ['niveau_eau', 'Le niveau d’eau', [
    ['niveau_statique_ete_m', 'Profondeur de l’eau au repos en été (m)'],
    ['niveau_statique_hiver_m', 'Profondeur de l’eau au repos en hiver (m)'],
    ['profondeur_calage_m', 'Profondeur de pose de la pompe (m)'],
    ['diametre_tubage_mm', 'Diamètre du tubage (mm)'],
    ['debit_exploitation_m3h', 'Débit que donne le forage (m³/h)'],
  ]],
  ['besoin', 'Le besoin', [
    ['debit_souhaite_m3h', 'Débit souhaité (m³/h)'],
    ['besoin_m3_jour', 'Besoin en eau (m³/jour)'],
    ['heures_pompage', 'Heures de pompage par jour'],
    ['heures_demande_h', 'Heures par jour où l’on tire l’eau'],  // ACAL815
  ]],
  ['reservoir', 'Le réservoir', [
    ['volume_reservoir_m3', 'Volume du réservoir (m³)'],
  ]],
  /* ACAL811 — la chaîne du champ solaire, jugée par le serveur (ACAL810). */
  ['champ_solaire', 'Le champ solaire', [
    ['modules_en_serie', 'Modules en série'],
    ['chaines_paralleles', 'Chaînes en parallèle'],
  ]],
]

/* Clé technique → libellé humain, dérivé de CHAMPS : le bandeau nomme le champ
   comme l'écran l'affiche, pas comme le serveur le code. */
const LIBELLE_CHAMP = {
  ...Object.fromEntries(CHAMPS.flatMap(([, , champs]) => champs)),
  mois_niveau_bas: 'mois où le niveau d’eau est le plus bas', // ACAL1669 — les pastilles des mois : jamais la clé brute au bandeau
}

/* ACAL807 — une phrase simple par code d'alerte du serveur (ACAL1113,
   ACAL1114), posée sous le champ que l'alerte nomme ; le texte du serveur suit. */
const PHRASE_ALERTE = {
  immersion_minimale: 'La pompe risque de tourner à sec',
  diametre_tubage: 'La pompe ne passe pas dans le tubage',
  plafond_forage: 'Le forage ne donne pas assez d\'eau pour ce besoin',
}

/* Lot 20 — les couleurs d'un verdict suivent les jetons du thème (clair ET
   sombre, `design/tokens.css`), comme `electrique/ControleChaine.jsx` : jamais
   une teinte pâle faite pour un fond sombre (`text-amber-200`…), illisible sur
   la carte blanche du thème clair. `warning-text` est la variante TEXTE
   (contraste AA sur blanc), qui vaut `warning` en sombre. */
const COULEUR_OK = 'text-success-text'
const COULEUR_REFUS = 'text-destructive'
const COULEUR_A_VERIFIER = 'text-warning-text'

/* T4-U3-012 — les valeurs de pompage DÉCLARÉES sur le lead (`design-context › prefill_lead.pompage`, clé = clé du
   champ) : `{cle: {valeur, libelle}}`, seulement celles qui ont une valeur. `{}` sans lead. Rien n'est écrit au lead. */
// Lot 69 — le besoin déclaré (m³/jour) aussi ; jamais les heures de marche du lead (pompe actuelle, pas le solaire).
const CLES_PREFILL = ['niveau_statique_m', 'hmt_saisie', 'debit_exploitation_m3h', 'debit_souhaite_m3h', 'besoin_m3_jour']
function prefillPompage(prefillLead) {
  const bloc = prefillLead?.pompage
  if (!bloc || typeof bloc !== 'object') return {}
  return Object.fromEntries(CLES_PREFILL
    .filter((cle) => bloc[cle]?.valeur !== null && bloc[cle]?.valeur !== undefined && bloc[cle]?.valeur !== '')
    .map((cle) => [cle, { valeur: bloc[cle].valeur, libelle: bloc[cle].origine_libelle || null }]))
}

function Champ({ cle, label, type = 'number', valeurSaisie, erreur, alertes = [], onChange, mention = null }) {
  return (
    <label className="block" data-testid={`cal-pompage-champ-${cle}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <input
        type={type}
        /* Règle fondateur : l'écran ne SNAPPE ni ne REFUSE jamais une saisie. */
        step="any"
        name={cle}
        id={`cal-pompage-${cle}`}
        value={valeurSaisie ?? ''}
        onChange={(e) => onChange(cle, e.target.value)}
        aria-invalid={erreur ? 'true' : undefined}
        aria-describedby={erreur ? `cal-pompage-erreur-${cle}` : undefined}
        className="mt-1 min-h-[44px] w-full rounded border border-border bg-background px-2 py-1 text-sm text-foreground"
      />
      {mention && <span className="mt-1 block text-xs text-muted-foreground" data-testid={`cal-pompage-repris-${cle}`}>{mention}</span>}
      {alertes.map((a) => (
        <span key={a.code} data-testid={`cal-pompage-alerte-${a.code}`} role="alert"
          className={`mt-1 block text-xs ${COULEUR_A_VERIFIER}`}>
          {PHRASE_ALERTE[a.code] ? `${PHRASE_ALERTE[a.code]}. ` : ''}{a.message}
        </span>
      ))}
      {erreur && (
        <span
          id={`cal-pompage-erreur-${cle}`}
          data-testid={`cal-pompage-erreur-${cle}`}
          role="alert"
          className={`mt-1 block text-xs ${COULEUR_REFUS}`}
        >
          {erreur}
        </span>
      )}
    </label>
  )
}

/* ── LA COURBE, TELLE QUE LE SERVEUR LA SERT ───────────────────────────────
   Un tracé SVG : l'écran met les points servis à l'échelle de la boîte, il
   n'en INTERPOLE aucun et n'en invente aucun. Le point de fonctionnement est
   celui que le serveur a calculé (`point_fonctionnement`), jamais un point
   cherché sur la courbe côté navigateur. */
function CourbePompe({ pompe }) {
  const debits = pompe?.courbe?.debits_m3h
  const hauteurs = pompe?.courbe?.hmt_m
  if (!Array.isArray(debits) || !Array.isArray(hauteurs)
    || debits.length < 2 || debits.length !== hauteurs.length) {
    return (
      <p className="mt-2 text-sm text-foreground" data-testid="cal-pompage-courbe-absente">
        Courbe non publiée par la fiche de cette pompe : aucun tracé n’est
        dessiné, et aucun point de fonctionnement n’est deviné.
      </p>
    )
  }

  const L = 320
  const H = 180
  const maxD = Math.max(...debits)
  const maxH = Math.max(...hauteurs)
  const x = (d) => (maxD ? (d / maxD) * (L - 40) + 30 : 30)
  const y = (h) => (maxH ? H - 25 - (h / maxH) * (H - 45) : H - 25)
  const trace = debits.map((d, i) => `${x(d)},${y(hauteurs[i])}`).join(' ')
  const point = pompe.point_fonctionnement ?? {}
  const tracable = point.debit_m3h != null && point.hmt_m != null

  return (
    <svg
      viewBox={`0 0 ${L} ${H}`}
      className="mt-2 w-full max-w-md"
      role="img"
      aria-label="Courbe de la pompe retenue et son point de fonctionnement"
      data-testid="cal-pompage-courbe"
    >
      <polyline points={trace} fill="none" stroke="currentColor"
        className="text-primary-text" strokeWidth="2" />
      {tracable && (
        <circle
          cx={x(point.debit_m3h)} cy={y(point.hmt_m)} r="5"
          className="fill-foreground" data-testid="cal-pompage-point"
        />
      )}
      <text x="30" y={H - 6} className="fill-current text-muted-foreground" fontSize="10">
        Débit (m³/h)
      </text>
      <text x="4" y="12" className="fill-current text-muted-foreground" fontSize="10">
        HMT (m)
      </text>
    </svg>
  )
}

/** Les 12 volumes mensuels — ou la phrase qui dit pourquoi il n'y en a pas. */
/* Lot 69 (ACAL2158) — le repère de la cause servie « aucune variante du champ n’est retenue » (`views/pompage.py::SANS_VARIANTE`,
   le même repère que la réserve du rapport) : le geste existe, dans l'onglet « Comparer les variantes » ; la phrase y mène. */
const REPERE_SANS_VARIANTE = 'aucune variante du champ n’est retenue'

function VolumesMensuels({ volumes, besoin, motif, heures = null, calepinageId = null }) {
  if (!volumes) {
    // Lot 66 — la cause SERVIE (`motif_volumes` : pompe sans prix, saisie incomplète…), jamais une cause supposée.
    return (
      <p className="mt-2 text-sm text-foreground" data-testid="cal-pompage-volumes-absents">
        {motif ? `Volumes non calculés — ${motif}` : 'non calculé — pompe sans courbe'}
        <Pourquoi cle="pompage.volumes_omis" />
      </p>
    )
  }
  const pvgis = volumes.m3_mois_pvgis
  if (!pvgis) {
    // Lot 66 — sans série mois par mois calculée, aucune série publiée (ni douze volumes plats ni leur couverture).
    return (
      <p className="mt-2 text-sm text-foreground" data-testid="lot66-volumes-non-calcules">
        {`Volumes mensuels : non calculés — ${volumes.motif_mensuel ?? 'la production mois par mois n’est pas servie'}`}
        {calepinageId != null && (volumes.motif_mensuel ?? '').includes(REPERE_SANS_VARIANTE) && (
          <>
            {' '}
            <Link to={`/calepinage/${calepinageId}/variantes`} className="underline" data-testid="lot69-pompage-lien-variantes">
              Retenir une variante
            </Link>
          </>
        )}
      </p>
    )
  }
  const plat = volumes.m3_mois_plat
  const couverture = besoin?.couverture_pct_mois ?? null
  const entete = 'px-2 text-right align-bottom'
  const cellule = 'fig whitespace-nowrap px-2 text-right text-foreground'

  // Lot 66 — en-têtes sans majuscules forcées (elles se chevauchaient), un espace entre chaque colonne, et la table
  // défile dans sa carte au lieu de déborder.
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-sm" data-testid="cal-pompage-volumes">
        <thead>
          <tr className="text-xs font-semibold text-muted-foreground">
            <th className="pr-2 text-left align-bottom">Mois</th>
            <th className={entete}>m³ (plat)</th>
            <th className={entete}>m³ (PVGIS)<Pourquoi cle="pompage.m3_mensuels" /></th>
            <th className={entete}>Couverture<Pourquoi cle="pompage.couverture" /></th>
          </tr>
        </thead>
        <tbody>
          {MOIS.map((mois, i) => (
            <tr key={mois} data-testid={`cal-pompage-mois-${i}`}>
              <td className="pr-2 text-left text-foreground">{mois}</td>
              <td className={cellule}>{valeur(plat?.[i])}</td>
              <td className={cellule}>{valeur(pvgis?.[i])}</td>
              <td className={cellule}>{valeur(couverture?.[i], ' %')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Lot 69 — les deux colonnes ne portent pas la même hypothèse (heures de pompage contre heures de soleil) : le
          dire sous la table, sinon l'écart (18 contre 14 m³/jour) se lit comme une erreur. */}
      <p className="mt-1 text-xs text-muted-foreground" data-testid="lot69-hypotheses-colonnes">
        {`m³ (plat) : débit retenu à cette HMT × ${heures != null && heures !== ''
          ? valeur(heures, ' h') : 'heures'} de pompage par jour, le même chaque jour de l’année. `}
        m³ (PVGIS) : production heure par heure sur les heures de soleil du site, mois par mois ; la couverture se lit
        sur cette colonne.
      </p>
      {volumes.mention_mois_nuls && (
        <p className="mt-1 text-xs text-foreground" data-testid="lot66-mois-nuls">{volumes.mention_mois_nuls}</p>
      )}
    </div>
  )
}

/* ACAL807 — les 12 pastilles des mois où le niveau d'eau est bas (été). */
function MoisNiveauBas({ choisis = [], onChange }) {
  const basculer = (m) => onChange('mois_niveau_bas', choisis.includes(m)
    ? choisis.filter((x) => x !== m) : [...choisis, m].sort((a, b) => a - b))
  return (
    <div className="mt-3" role="group" aria-label="Mois où le niveau d’eau est bas">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Mois où le niveau d’eau est bas
      </span>
      <div className="mt-1 flex flex-wrap gap-2">
        {MOIS.map((nom, i) => (
          <button key={nom} type="button" data-testid={`cal-pompage-mois-bas-${i + 1}`}
            aria-pressed={choisis.includes(i + 1) ? 'true' : 'false'} onClick={() => basculer(i + 1)}
            className={`min-h-[44px] min-w-[44px] rounded border border-border px-2 text-xs ${
              choisis.includes(i + 1) ? 'bg-brass-500/20 text-primary-text' : 'text-foreground'}`}>
            {nom}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ACAL807 — la carte « Réservoir jour par jour » (bilan servi par ACAL806),
   ou la phrase qui dit pourquoi elle est absente. Aucun chiffre recalculé. */
function BilanReservoir({ bilan }) {
  if (!bilan?.calcule) {
    return (
      <p className="mt-2 text-sm text-foreground" data-testid="cal-pompage-bilan-motif">
        {`Bilan du réservoir non calculé : ${bilan?.motif ?? 'le serveur n’a rendu aucun bilan'}`}
      </p>
    )
  }
  const parMois = bilan.jours_manque_mois ?? []
  return (
    <div className="mt-2 rounded border border-border p-3 text-sm text-foreground" data-testid="cal-pompage-bilan">
      <p>{`Jours où l'eau manque : ${valeur(bilan.jours_manque)} sur 365`}</p>
      <p>{`Jours où le réservoir est plein (la pompe s'arrête) : ${valeur(bilan.jours_plein)}`}</p>
      <p>{`Besoin couvert : ${valeur(bilan.besoin_couvert_pct, ' %')}`}</p>
      {/* Lot 66 — douze colonnes qui se partagent la largeur de la carte (min-w-0) : l'initiale du mois s'affiche, le
          nom entier reste lu par le lecteur d'écran et l'infobulle ; plus aucune barre ne déborde. */}
      <div className="mt-2 grid h-16 grid-cols-12 items-end gap-0.5" aria-label="Jours où l’eau manque, mois par mois">
        {MOIS.map((nom, i) => (
          <div key={nom} className="flex min-w-0 flex-col items-center" data-mois-manque={parMois[i] ?? ''}
            title={`${nom} : ${valeur(parMois[i])} ${accord(parMois[i], 'jour')} de manque`}>
            <div className="w-full rounded-t bg-red-400/70" style={{ height: `${((parMois[i] ?? 0) / 31) * 48}px` }} />
            <span className="text-xs text-muted-foreground" aria-hidden="true">{nom.charAt(0)}</span>
            <span className="sr-only">{nom}</span>
          </div>
        ))}
      </div>
      {bilan.mention && <p className="mt-2 text-xs text-muted-foreground">{bilan.mention}</p>}
    </div>
  )
}

/* ACAL815 — deux cartes côte à côte (une sous l'autre sur téléphone) :
   `comparaison_reservoir` servi tel quel ; carte absente ⇒ le motif du serveur. */
const OPTIONS_COMPARAISON = [['direct', 'Pompage direct'], ['avec_reservoir', 'Avec le réservoir']]
const uneDecimale = (x) => (x == null ? '—' : Number(x).toFixed(1).replace('.', ','))

/* Le serveur joint les motifs des deux cartes dans un seul texte (« fenêtre de demande non saisie ; aucun réservoir
   déclaré », `comparaison_direct_reservoir`). Chaque carte ne montre que les siens ; un motif qui ne dit pas à quelle carte
   il se rapporte (« besoin non saisi ») reste sur les deux. */
const MOTIF_DU_DIRECT = /fenêtre de demande/
const MOTIF_DU_RESERVOIR = /réservoir|heures de soleil/

function motifDeLaCarte(cle, motif) {
  if (!motif) return motif
  const propre = cle === 'direct' ? MOTIF_DU_DIRECT : MOTIF_DU_RESERVOIR
  const autre = cle === 'direct' ? MOTIF_DU_RESERVOIR : MOTIF_DU_DIRECT
  const parts = motif.split(' ; ').filter((m) => propre.test(m) || !autre.test(m))
  return parts.length ? parts.join(' ; ') : motif
}

function ComparaisonReservoir({ comparaison }) {
  if (!comparaison) return null
  return (
    <div className="mt-2 grid grid-cols-1 gap-3 @lg:grid-cols-2" data-testid="cal-pompage-comparaison">
      {OPTIONS_COMPARAISON.map(([cle, titre]) => {
        const option = comparaison[cle]
        return (
          <div key={cle} data-option={cle} className="rounded border border-border p-3 text-sm text-foreground">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titre}</p>
            {option ? (
              <p className="mt-1">
                {`Débit de conception : ${uneDecimale(option.debit_conception_m3h)} m³/h · Mois critique : `}
                {`${MOIS[option.mois_critique - 1] ?? '—'} · Jours où l'eau manque : ${valeur(option.jours_manque)}`}
                {option.motif_bilan && <span className="block text-xs">{option.motif_bilan}</span>}
              </p>
            ) : (
              <p className="mt-1">
                {`Non calculé : ${motifDeLaCarte(cle, comparaison.motif) ?? 'motif non servi'}`}
                {cle === 'direct' && comparaison.motif?.includes('fenêtre de demande') && (
                  <> — à remplir : <a href="#cal-pompage-heures_demande_h" className="underline">
                    {LIBELLE_CHAMP.heures_demande_h}</a></>
                )}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

/* ACAL821 — plusieurs pompes sur le variateur retenu : kW de PLAQUE saisis,
   mode de marche choisi ; le serveur juge (`controle_pompes_par_variateur`). */
const MODES_POMPES = [['ensemble', 'Ensemble'], ['a_tour_de_role', 'À tour de rôle']]
const BOUTON = 'min-h-[44px] rounded border border-border px-3 text-sm'

function PompesParVariateur({ pompes = [], mode, onChange }) {
  const maj = (liste) => onChange('pompes_variateur', liste)
  return (
    <fieldset className="mt-4">
      <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Plusieurs pompes sur ce variateur
      </legend>
      {pompes.map((p, i) => (
        <div key={i /* lignes sans identifiant : l'ordre de saisie fait la clé */} className="mt-2 grid grid-cols-1 gap-2 @lg:grid-cols-3">
          {[['nom', `Nom de la pompe ${i + 1}`, 'text'], ['kw', `kW de plaque de la pompe ${i + 1}`, 'number']]
            .map(([cle, libelle, type]) => (
              <input key={cle} type={type} step="any" aria-label={libelle} placeholder={libelle}
                value={p[cle] ?? ''} className="min-h-[44px] rounded border border-border bg-background px-2 text-sm"
                onChange={(e) => maj(pompes.map((x, j) => (j === i ? { ...x, [cle]: e.target.value } : x)))} />
            ))}
          <button type="button" className={BOUTON} onClick={() => maj(pompes.filter((_, j) => j !== i))}>
            Retirer
          </button>
        </div>
      ))}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={BOUTON} onClick={() => maj([...pompes, {}])}>Ajouter une pompe</button>
        {MODES_POMPES.map(([cle, libelle]) => (
          <button key={cle} type="button" aria-pressed={mode === cle ? 'true' : 'false'}
            className={`${BOUTON} ${mode === cle ? 'bg-brass-500/20 text-primary-text' : ''}`}
            onClick={() => onChange('mode_pompes', cle)}>{libelle}</button>
        ))}
      </div>
    </fieldset>
  )
}

function LignePompes({ bloc }) {
  if (!bloc) return null
  const demande = `${uneDecimale(bloc.kw_demande)} kW demandés sur ${uneDecimale(bloc.kw_variateur)} kW`
  const [texte, couleur] = {
    conforme: [`${demande} : conforme (réserve ${uneDecimale(bloc.reserve_kw)} kW)`, COULEUR_OK],
    depasse: [`${demande} : le variateur est trop petit`, COULEUR_REFUS],
  }[bloc.verdict] ?? [bloc.motif ? `À vérifier : ${bloc.motif}` : 'À vérifier : kW de plaque ou mode non saisi', COULEUR_A_VERIFIER]
  return (
    <div className={`mt-2 text-sm ${couleur}`} data-testid="cal-pompage-pompes">
      <p>{texte}</p>
      {bloc.motif && bloc.verdict !== 'non_verifiable' && <p className="text-xs">{bloc.motif}</p>}
    </div>
  )
}

/* ACAL811 — le verdict de la chaîne servi (`chaines_variateur`) : icône ET
   mot, jamais un vert par défaut ; le motif chiffré du serveur suit. */
const ETAT_CHAINE = {
  conforme: ['✔ Conforme', COULEUR_OK],
  hors_fenetre: ['✖ Hors fenêtre', COULEUR_REFUS],
}

function phraseChaine(motif) {
  if (motif?.startsWith('trop longue')) {
    return 'Trop de modules en série : la tension à froid dépasse ce que le variateur accepte'
  }
  if (motif?.startsWith('trop courte')) {
    return 'Pas assez de modules en série : le variateur ne démarre pas par temps chaud'
  }
  return null
}

/* Lot 90 (B28) — une valeur absente se dit par ce qui manque et où le saisir, jamais par « — » à la place du nombre. */
function phraseDesChaines(chaines, etat) {
  if (chaines.serie == null) {
    return `${etat} : le nombre de modules par chaîne manque. Saisissez-le dans « Modules en série ».`
  }
  const froid = chaines.voc_froid_v == null ? 'tension à froid non calculée' : `Voc à froid ${valeur(chaines.voc_froid_v, ' V')}`
  const f = chaines.fenetre
  const accepte = f ? `le variateur accepte ${f.longueur_min} à ${compte(f.longueur_max, 'module')}`
    : 'plage de tension du variateur inconnue'
  return `${compte(chaines.serie, 'module')} en série : ${froid}, ${accepte} : ${etat}`
}

function VerdictChaines({ chaines }) {
  if (!chaines) return null
  const [etat, couleur] = ETAT_CHAINE[chaines.verdict] ?? ['⚠ À vérifier', COULEUR_A_VERIFIER]
  const t = chaines.temperatures ?? {}
  return (
    <div className={`mt-2 text-sm ${couleur}`} data-testid="cal-pompage-chaines">
      <p>{phraseDesChaines(chaines, etat)}</p>
      {phraseChaine(chaines.motif) && <p>{phraseChaine(chaines.motif)}</p>}
      {chaines.motif && (
        <p className="text-xs">
          {phraseChaine(chaines.motif) ? chaines.motif.replace(/^trop (longue|courte) : /, '') : chaines.motif}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {`Températures du site : ${valeur(t.froid_c, ' °C')} à froid, ${valeur(t.chaud_c, ' °C')} à chaud — `}
        {t.source ? `source : ${sourceTemperature(t.source)}` : (t.mention ?? 'source non servie')}
      </p>
      {(chaines.alertes ?? []).map((a) => <p key={a.code} className="text-xs">{a.message}</p>)}
    </div>
  )
}

/* ACAL820 — appoint réseau ou groupe : le choix (vide = « Pas d'appoint »,
   jamais envoyé) et la ligne du verdict servi (`appoint_variateur`). */
const APPOINTS = [['', 'Pas d’appoint'], ['reseau', 'Réseau'], ['groupe', 'Groupe']]
const ETAT_APPOINT = {
  conforme: ['Conforme', COULEUR_OK],
  vmp_sous_bus: ['Le champ ne passe pas au-dessus du bus : l’appoint fait tout le travail', COULEUR_REFUS],
  voc_au_dessus_limite: ['Tension trop haute à froid', COULEUR_REFUS],
}

function ChoixAppoint({ choisi = '', onChange }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Appoint">
      {APPOINTS.map(([cle, libelle]) => (
        <button key={cle || 'aucun'} type="button" aria-pressed={choisi === cle ? 'true' : 'false'}
          className={`${BOUTON} ${choisi === cle ? 'bg-brass-500/20 text-primary-text' : ''}`}
          onClick={() => onChange('appoint', cle)}>{libelle}</button>
      ))}
    </div>
  )
}

function VerdictAppoint({ bloc }) {
  if (!bloc) return null
  const bus = bloc.motif?.includes('var_bus_dc_redresse_v')
  const [texte, couleur] = ETAT_APPOINT[bloc.verdict] ?? [bus
    ? 'À vérifier : tension redressée du bus non publiée sur la fiche du variateur'
    : `À vérifier : ${bloc.motif ?? 'donnée manquante'}`, COULEUR_A_VERIFIER]
  return (
    <div className={`mt-2 text-sm ${couleur}`} data-testid="cal-pompage-appoint">
      <p>Appoint : le variateur est alimenté par le réseau ou un groupe en plus des panneaux</p>
      <p>{texte}</p>
      {bloc.motif && bloc.verdict !== 'non_verifiable' && <p className="text-xs">{bloc.motif}</p>}
    </div>
  )
}

export default function PompagePanel({ calepinageId: idPropose }) {
  /* Montable en panneau (le parent passe `calepinageId`) ou en écran à part
     entière sous `/calepinage/:id/pompage` — le routeur monte le composant
     SANS props. Sans ce repli, la route serait déclarée et l'écran vide. */
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl

  const [saisie, setSaisie] = useState({})
  const [resultat, setResultat] = useState(null)
  const [refus, setRefus] = useState(null)
  const [enCours, setEnCours] = useState(false)

  // Corriger un champ retire SON erreur (et elle seule) : le message du dernier calcul ne reste pas affiché sous un
  // champ désormais rempli ; le prochain calcul dira s'il manque encore quelque chose.
  const majChamp = (cle, brut) => {
    setSaisie((s) => ({ ...s, [cle]: brut }))
    setResultat((r) => {
      if (!r?.erreurs || !(cle in r.erreurs)) return r
      const { [cle]: _corrigee, ...restantes } = r.erreurs
      return { ...r, erreurs: restantes }
    })
  }
  // T4-U3-012 — le panneau PART des valeurs du lead ; une valeur tapée (même effacée) l'emporte toujours.
  const { donnees: contexte } = useLectureServie('contexte', calepinageId)
  const prefill = prefillPompage(contexte?.prefill_lead)
  // ACAL1669 — les modules posés : ceux du document enregistré tant que le calcul n'a rien servi. Le MÊME compte que la
  // barre du projet (`totalPose` : pans tracés + surfaces de pose, champ au sol et ombrière) ; `—` sans aucun module.
  const { donnees: documentLu } = useLectureServie('document', calepinageId)
  const posesDocument = totalPose(documentLu?.roof_layout)?.panneaux || null
  // Priorité : la frappe, puis la saisie ENREGISTRÉE (réouverture), puis la fiche du lead.
  const saisies = { ...contexte?.pompage_saisie, ...saisie }
  const valeurDe = (cle) => (saisies[cle] !== undefined ? saisies[cle] : prefill[cle]?.valeur)
  const mentionDe = (cle) => (saisies[cle] === undefined && prefill[cle]
    ? `Repris de la fiche du lead${prefill[cle].libelle ? ` · ${prefill[cle].libelle}` : ''}` : null)

  const calculer = (evenement, complement = {}) => {
    evenement?.preventDefault()
    if (!calepinageId) return
    setEnCours(true)
    setRefus(null)
    // Un champ vide n'est JAMAIS envoyé : l'absence reste une absence.
    // ACAL821 — une pompe ne garde que ses valeurs saisies ; une ligne vide disparaît.
    const pompes = (saisies.pompes_variateur ?? []).map((p) => Object.fromEntries(
      Object.entries(p).filter(([, v]) => v !== '' && v != null))).filter((p) => Object.keys(p).length)
    const repris = Object.fromEntries(Object.entries(prefill).map(([cle, p]) => [cle, p.valeur]))
    const corps = Object.fromEntries(
      Object.entries({ ...repris, ...saisies, ...complement, pompes_variateur: pompes }).filter(([, v]) => v !== '' && v != null
        && !(Array.isArray(v) && v.length === 0)),
    )
    Promise.resolve(calepinageApi.calepinages.pompage(calepinageId, corps))
      .then((res) => {
        // La saisie vient d'être rangée : la prochaine ouverture doit la relire.
        oublierLecturesServies('contexte', calepinageId)
        setResultat(res?.data ?? null)
      })
      .catch((e) => {
        setResultat(null)
        setRefus(e?.response?.data?.detail
          || 'Le dimensionnement n’a pas pu être calculé.')
      })
      .finally(() => setEnCours(false))
  }

  // D-ACAL-322 — le choix part TOUT DE SUITE avec la saisie en cours : le serveur le range avec elle.
  const choisirPompe = (choix) => {
    majChamp('pompe_gardee', choix)
    calculer(null, { pompe_gardee: choix })
  }

  const erreurs = resultat?.erreurs ?? {}
  const champsFautifs = Object.keys(erreurs)
  const pompe = resultat?.pompe ?? null
  // Quand un devis agricole porte une pompe, c'est ELLE la pompe du projet ; la sélection du calcul
  // n'apparaît qu'en proposition distincte, et seulement si elle diffère.
  const pompeDevis = contexte?.pompe_devis ?? null
  const autrePompe = !pompeDevis || (pompe != null && pompe.produit !== pompeDevis.produit)
  const variateur = resultat?.variateur ?? null
  const chaines = resultat?.chaines_variateur ?? null
  // ACAL811 — `non_verifiable` nomme le champ à saisir : le motif se pose SOUS lui.
  const alertes = [...(resultat?.alertes ?? []), ...(chaines?.champ ? [{
    code: 'chaine_a_saisir', champ: chaines.champ,
    message: `À saisir pour vérifier la chaîne : ${chaines.motif ?? chaines.champ}`,
  }] : [])]

  return (
    <>
      <RetourAtelier calepinageId={calepinageId} />
      <div className="@container rounded-xl border border-border bg-card mt-6 p-6" data-testid="cal-pompage-panel">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Pompage solaire</p>

      {/* LE BANDEAU NOMME LES CHAMPS FAUTIFS — jamais un refus générique. */}
      {champsFautifs.length > 0 && (
        <p
          role="alert"
          data-testid="cal-pompage-bandeau"
          className={`mt-3 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm ${COULEUR_REFUS}`}
        >
          Dimensionnement incomplet — à renseigner :{' '}
          {champsFautifs.map((cle, i) => (
            <span key={cle}>
              {i > 0 && ', '}
              {/* Le clic emmène AU champ fautif (règle fondateur) : jamais un
                  refus générique qu'il faut aller chercher soi-même. */}
              <a href={`#cal-pompage-${cle}`} className="underline">
                {LIBELLE_CHAMP[cle] ?? cle}
              </a>
            </span>
          ))}
        </p>
      )}
      {refus && (
        <p role="alert" data-testid="cal-pompage-refus"
          className={`mt-3 text-sm ${COULEUR_REFUS}`}>{refus}</p>
      )}

      {pompeDevis && (
        <p className="text-sm text-foreground mb-3" data-testid="cal-pompage-pompe-devis">
          Pompe du devis {pompeDevis.devis.reference} : {pompeDevis.designation}
          {pompeDevis.pompe_kw != null ? ` · ${formatNumber(pompeDevis.pompe_kw)} kW` : ''}
        </p>
      )}
      <form onSubmit={calculer} noValidate data-testid="cal-pompage-form">
        {CHAMPS.map(([groupe, titre, champs]) => (
          <fieldset key={groupe} className="mt-4" data-testid={`cal-pompage-groupe-${groupe}`}>
            <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titre}</legend>
            <div className="mt-2 grid grid-cols-1 gap-3 @lg:grid-cols-3">
              {champs.map(([cle, label, type]) => (
                <Champ
                  key={cle}
                  cle={cle}
                  label={label}
                  type={type}
                  valeurSaisie={valeurDe(cle)}
                  mention={mentionDe(cle)}
                  erreur={erreurs[cle]}
                  alertes={alertes.filter((a) => a.champ === cle)}
                  onChange={majChamp}
                />
              ))}
            </div>
            {groupe === 'niveau_eau' && (
              <MoisNiveauBas choisis={saisies.mois_niveau_bas} onChange={majChamp} />
            )}
            {groupe === 'champ_solaire' && (
              <>
                <p className="mt-2 text-sm text-foreground">{`Modules posés : ${valeur(chaines?.modules_poses ?? posesDocument)}`}</p>
                <ChoixAppoint choisi={saisies.appoint} onChange={majChamp} />
                <VerdictAppoint bloc={resultat?.appoint_variateur} />
              </>
            )}
          </fieldset>
        ))}
        <PompesParVariateur pompes={saisies.pompes_variateur} mode={saisies.mode_pompes} onChange={majChamp} />
        <button
          type="submit"
          disabled={enCours}
          data-testid="cal-pompage-calculer"
          className="mt-4 rounded bg-brass-500/20 px-4 py-2 text-sm font-semibold text-primary-text"
        >
          {enCours ? 'Calcul en cours…' : 'Calculer le dimensionnement'}
        </button>
        {/* Le calcul ÉCRIT dans le calepinage (`_enregistrer_dernier`) : l'écran le dit avant le clic, puis dit ce qui a été fait. */}
        <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-pompage-aide-calcul">
          Le calcul enregistre son résultat dans le calepinage.
        </p>
      </form>

      {resultat && (
        <div className="mt-6 border-t border-border pt-5">
          {resultat.enregistre === true && (
            <p className="mb-4 text-sm text-foreground" role="status" data-testid="cal-pompage-enregistrement">
              Enregistré dans le calepinage : ce dimensionnement.
            </p>
          )}
          {resultat.enregistre === false && (
            <p className="mb-4 text-sm text-foreground" role="status" data-testid="cal-pompage-enregistrement">
              {`Rien n’a été enregistré dans le calepinage${resultat.motif_non_enregistre ? ` : ${resultat.motif_non_enregistre}` : ''}.`}
            </p>
          )}
          {champsFautifs.length === 0 && (
            <ChoixPompe pompeDevis={pompeDevis} pompe={pompe} choix={saisies.pompe_gardee} enCours={enCours} onChoisir={choisirPompe} />
          )}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @lg:grid-cols-4">
            <div data-testid="cal-pompage-hmt">
              <dd className="fig text-lg text-foreground">
                {valeur(resultat.hmt?.hmt_m, ' m')}
              </dd>
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">
                HMT — {sourceHmt(resultat.hmt?.source)}<Pourquoi cle="pompage.hmt" valeurs={resultat} />
              </dt>
            </div>
            <div data-testid="cal-pompage-debit">
              <dd className="fig text-lg text-foreground">
                {valeur(pompe?.debit_hmt_m3h, ' m³/h')}
              </dd>
              {/* Lot 66 (41-D) — le débit de la courbe n'est pas celui retenu quand le forage le plafonne : le dire ici. */}
              {resultat.volumes?.plafond_atteint && (
                <p className="text-xs text-foreground" data-testid="lot66-debit-plafonne">
                  {`retenu : ${valeur(resultat.volumes.plafond_forage_m3h, ' m³/h')}, plafonné par le forage`}
                </p>
              )}
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Débit à cette HMT<Pourquoi cle="pompage.debit_hmt" valeurs={resultat} /></dt>
            </div>
            {autrePompe && <div data-testid="cal-pompage-pompe">
              <dd className="text-sm text-foreground">{valeur(pompe?.nom)}</dd>
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">
                {pompeDevis ? 'Autre pompe proposée par le calcul' : 'Pompe retenue'}{pompe?.pompe_kw != null ? ` · ${formatNumber(pompe.pompe_kw)} kW` : ''}
                <Pourquoi cle="pompage.pompe" valeurs={resultat} />
              </dt>
            </div>}
            <div data-testid="cal-pompage-variateur">
              <dd className="text-sm text-foreground">{valeur(variateur?.nom)}</dd>
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Variateur assorti<Pourquoi cle="pompage.variateur" valeurs={resultat} /></dt>
            </div>
            <div data-testid="cal-pompage-autonomie">
              <dd className="fig text-lg text-foreground">
                {valeur(resultat.besoin?.autonomie_jours, ' j')}
              </dd>
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">
                Autonomie du réservoir<Pourquoi cle="pompage.autonomie" valeurs={resultat} />
              </dt>
            </div>
            <div data-testid="cal-pompage-irradiation">
              <dd className="text-sm text-foreground">
                {sourceIrradiation(resultat.volumes?.source_irradiation)}
              </dd>
              <dt className="text-xs font-semibold uppercase tracking-wide mt-0.5 text-muted-foreground">Source d’irradiation<Pourquoi cle="pompage.source_irradiation" /></dt>
            </div>
          </dl>

          <h3 className="text-xs font-semibold uppercase tracking-wide mt-5 text-muted-foreground">Courbe de la pompe</h3>
          <CourbePompe pompe={pompe} />

          <h3 className="text-xs font-semibold uppercase tracking-wide mt-5 text-muted-foreground">Volumes mensuels</h3>
          <VolumesMensuels volumes={resultat.volumes} besoin={resultat.besoin} motif={resultat.motif_volumes}
            heures={resultat.entrees?.heures_pompage} calepinageId={calepinageId} />

          <h3 className="text-xs font-semibold uppercase tracking-wide mt-5 text-muted-foreground">
            Réservoir jour par jour
          </h3>
          <BilanReservoir bilan={resultat.bilan_reservoir} />
          <ComparaisonReservoir comparaison={resultat.comparaison_reservoir} />

          <h3 className="text-xs font-semibold uppercase tracking-wide mt-5 text-muted-foreground">
            Modules en série et variateur
          </h3>
          {contexte?.devis_pompage?.variateur === false
            ? <p role="alert" className="mt-2 text-sm text-destructive">{PHRASE_SANS_VARIATEUR}</p>
            : <VerdictChaines chaines={chaines} />}
          <LignePompes bloc={resultat.pompes_variateur} />

          {(resultat.avertissements ?? []).length > 0 && (
            <ul className="mt-4 space-y-1" data-testid="cal-pompage-avertissements">
              {resultat.avertissements.map((texte) => (
                <li key={texte} className={`text-xs ${COULEUR_A_VERIFIER}`}>{texte}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
    </>
  )
}
