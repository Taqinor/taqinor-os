import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { ChevronRight, Info } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { Popover, PopoverContent, PopoverTrigger } from '../../../ui/Popover'
import { Icone as Picto } from '../atelier/coque/primitives'
import { ETAPES, etapeDeOnglet } from '../atelier/parcoursGuide'
import { amenerDansLaVue } from '../atelier/ouvrirChamp'
import { dernierResultat, ecouterResultat } from '../atelier/resultatPartage'
import {
  CIBLE_AFFECTATION, cibleDuReglage, estNonJoue, inviteAAffecter, etatPret, phraseDesBons, pointsServis, rangerControles, sansCleInterne, valeurAffichee,
} from './PretAEnvoyer.helpers'
import useExplications, { remplirPhrase } from './useExplications'
import { LIBELLE_LECTURE_PRET, bloqueLeDevis, reessayerRelecture } from './lecturePretAEnvoyer'
import { abonnerIssuesDevis, cleVerrouDevis, lireIssueDevis } from '../atelier/contexteAtelier'
import { PORTEE_TOUTES_ETAPES, avecPortee } from '../electrique/etatVerdict'
import { EmplacementApercuDevis } from './emplacementApercuDevis'

/* ACAL1193 — la présentation « par étape » de « Prêt à envoyer ? » (maquette `Documents.dc.html`,
   `PretAEnvoyer groupes`). Aucun état n'est calculé ici : chaque pastille, chaque phrase et chaque
   cible vient du contrôle SERVI ; les longues explications (cause, registre, geste) sont derrière
   le « ? » de la ligne — rien n'est supprimé. */

// Lot 90 (B72) — la croix rouge dit ce qu'elle ferme VRAIMENT ici : l'envoi seul quand la mise à jour du devis passe.
const legende = (controles) => [['ok', 'Bon'], ['a_regler', 'À régler'],
  ['bloquant', controles.some((c) => c.etat === 'bloquant') && !controles.some(bloqueLeDevis) ? 'Bloque l’envoi' : 'Bloque le devis']]
const libelleEtape = (cible) => ETAPES.find((e) => e.cle === etapeDeOnglet(cible?.onglet))?.libelle ?? null

/* ACAL1834 — les pastilles d'état de la maquette v2 : rond plein clair + coche (bon), triangle (à régler), octogone
   (bloque le devis) ; `info` garde son pictogramme. Teintes en jetons `--cal-*`, jamais une couleur écrite ici. */
function Pastille({ etat, taille = 22 }) {
  if (etat === 'ok') {
    return (
      <svg width={taille} height={taille} viewBox="0 0 24 24" className="cdoc-ico" data-etat={etat} aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="color-mix(in srgb, var(--cal-ok) 16%, var(--cal-surface))" />
        <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--cal-ok)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (etat === 'a_regler') {
    return (
      <svg width={taille} height={taille} viewBox="0 0 24 24" className="cdoc-ico" data-etat={etat} aria-hidden="true">
        <path d="M12 2.8l10 17.7H2z" fill="color-mix(in srgb, var(--cal-production) 45%, var(--cal-surface))" stroke="var(--cal-or-texte)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M12 9.5v5M12 17.4v.3" stroke="var(--cal-surveiller-texte)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (etat === 'bloquant') {
    return (
      <svg width={taille} height={taille} viewBox="0 0 24 24" className="cdoc-ico" data-etat={etat} aria-hidden="true">
        <path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" fill="color-mix(in srgb, var(--cal-refus) 14%, var(--cal-surface))" stroke="var(--cal-refus)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9 9l6 6M15 9l-6 6" stroke="var(--cal-refus)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    )
  }
  return <Info size={taille} className="cdoc-ico" data-etat={etat} aria-hidden="true" />
}

/* ACAL1834 — l'anneau de progression à côté de la pastille : la part de contrôles bons (vert) puis la part à
   régler (or), sur les contrôles qui portent un verdict ; rien n'est tracé sans verdict servi. */
function Anneau({ bons, total }) {
  const C = 100.53
  const part = total > 0 ? (bons / total) * C : 0
  const reste = total > 0 ? C - part : 0
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" className="cdoc-anneau" role="img" data-testid="cal-docs-anneau"
      aria-label={total > 0 ? `${bons} ${bons > 1 ? 'contrôles bons' : 'contrôle bon'} sur ${total}` : 'Aucun verdict'}>
      <circle cx="20" cy="20" r="16" fill="none" stroke="var(--cal-surface-2)" strokeWidth="5" />
      {part > 0 && <circle cx="20" cy="20" r="16" fill="none" stroke="var(--cal-ok)" strokeWidth="5"
        strokeDasharray={`${Math.max(part - 2, 0)} ${C}`} transform="rotate(-90 20 20)" />}
      {reste > 0 && <circle cx="20" cy="20" r="16" fill="none" stroke="var(--cal-production)" strokeWidth="5"
        strokeDasharray={`${Math.max(reste - 2, 0)} ${C}`} strokeDashoffset={-part} transform="rotate(-90 20 20)" />}
    </svg>
  )
}

/* T4-U4-007 — le calepinage de la liste, pour le « ? » du dossier électrique (qui relit ses motifs servis). */
const CalepinageDeLaListe = createContext(null)

/** Reprise de c29a438e8 — la relecture d'après l'enregistrement a échoué (`compte` = 'non_relu') : UN geste relit le
    dossier (parcours et cartes montées) ; servie, la relecture efface l'état. Aucun nombre n'est dit en attendant. */
export function BoutonRelireCompte({ calepinageId = null }) {
  const deLaListe = useContext(CalepinageDeLaListe)
  const id = calepinageId ?? deLaListe
  if (id == null) return null
  return (
    <button type="button" className="cel-pret-regler" data-testid="cal-compte-reessayer"
      onClick={() => reessayerRelecture(id)}>Réessayer la lecture</button>
  )
}
const BLOQUE = new Set(['bloquant'])
const A_COMPLETER = new Set(['non_verifiable', 'omis', 'sans_source'])
const MAX_POINTS = 4

/** T4-U4-007 — « Dossier électrique » : le serveur ne sert que « Bloquant : 1 » ; le « ? » NOMME le ou les points en
    relisant les motifs du verdict publiable (`evaluer-electrique`, corps vide — la lecture de l'onglet Verdict), mot
    pour mot : bloquant ⇒ motifs bloquants ; à compléter ⇒ motifs non vérifiables, omis ou sans source. */
function PointsDossier({ calepinageId, etat }) {
  const { data, loading, error } = useResource(
    (id) => calepinageApi.calepinages.evaluerElectrique(id, {}), calepinageId,
    { select: (r) => r?.data?.publication ?? null, errorMessage: 'Les points n’ont pas pu être lus.' },
  )
  const retenus = etat === 'bloquant' ? BLOQUE : A_COMPLETER
  // Une phrase servie deux fois (deux producteurs du même motif) ne se lit qu'une fois ; quatre au plus dans la bulle.
  const points = [...new Set((Array.isArray(data?.motifs) ? data.motifs : [])
    .filter((m) => retenus.has(m?.statut) && m.libelle).map((m) => m.libelle))]
  const visibles = points.slice(0, MAX_POINTS)
  const titre = etat === 'bloquant' ? 'Ce qui bloque :' : 'À compléter :'
  return (
    <div data-testid="cal-pret-points-dossier">
      {loading && <p className="text-muted-foreground">Lecture des points du dossier…</p>}
      {!loading && error && <p className="text-muted-foreground">{`${error} « Régler » ouvre le verdict détaillé.`}</p>}
      {!loading && !error && points.length > 0 && (
        <>
          <p className="font-medium">{titre}</p>
          <ul className="list-disc pl-5">{visibles.map((libelle) => <li key={libelle}>{libelle}</li>)}</ul>
          {points.length > visibles.length && (
            <p className="text-muted-foreground">{`… et ${points.length - visibles.length} autre${points.length - visibles.length > 1 ? 's' : ''} : « Régler » ouvre la liste complète.`}</p>
          )}
        </>
      )}
    </div>
  )
}

/* T4-U4-014 — les contrôles dont le geste servi renvoie au lead (« saisissez la facture du lead », « Saisir la
   facture ») : sur un calepinage SANS lead (créé depuis un client), la bulle relit le rattachement servi
   (`GET calepinages/<pk>/`) et dit le geste faisable à la place. */
const GESTE_SANS_LEAD = {
  taille_sans_facture: 'Ce calepinage n’a pas de lead : aucune facture à lire. Choisissez le nombre de panneaux à '
    + 'l’étape Panneaux, ou rattachez un lead pour dimensionner sur sa facture.',
}
function useSansLead(calepinageId, actif) {
  const { data } = useResource(
    (id) => calepinageApi.calepinages.get(id), actif ? calepinageId : null,
    { select: (r) => r?.data ?? null, enabled: actif && calepinageId != null },
  )
  return data ? data.lead == null : null
}

/** Le « ? » de la ligne : cause servie + phrase du registre + geste, dans UNE bulle. Rien à dire ⇒ rien. */
function Pourquoi({ controle }) {
  const calepinageId = useContext(CalepinageDeLaListe)
  const entrees = useExplications()
  const entree = entrees?.find((e) => e.cle === `controle.${controle.code}`) ?? null
  const cause = controle.etat !== 'ok' ? controle.cause : ''
  const gesteServi = controle.geste && controle.etat !== 'ok' ? controle.geste : ''
  // F3 — le registre publie une entrée `controle.<code>` par contrôle (ce qu'il vérifie + quoi faire) :
  // le « ? » est sur CHAQUE ligne, ok compris, dès qu'un texte existe — jamais un cercle qui n'ouvre rien
  // (registre encore en lecture et aucun autre texte : pas de « ? » pour l'instant).
  if (!cause && !controle.seuil_source && !gesteServi && !entree) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="cdoc-aide" aria-label={`Pourquoi : ${controle.libelle}`}
          data-grandeur={`controle.${controle.code}`}>
          <span aria-hidden="true">?</span>
        </button>
      </PopoverTrigger>
      <PopoverContent collisionPadding={16} className="max-h-[var(--radix-popover-content-available-height)] max-w-[var(--radix-popover-content-available-width)] overflow-y-auto w-80 text-sm leading-relaxed text-foreground normal-case tracking-normal">
        <ContenuPourquoi controle={controle} calepinageId={calepinageId} cause={cause} entree={entree} gesteServi={gesteServi} />
      </PopoverContent>
    </Popover>
  )
}

/** T4-U4-007 — les points SERVIS par « Prêt à envoyer » (`controles[].points[]`) : phrase (clé interne retirée) et
    geste, mot pour mot, quatre au plus dans la bulle. */
function PointsServis({ points, etat }) {
  const visibles = points.slice(0, MAX_POINTS)
  return (
    <div data-testid="cal-pret-points-dossier" data-source="servi">
      <p className="font-medium">{etat === 'bloquant' ? 'Ce qui bloque :' : 'À compléter :'}</p>
      <ul className="list-disc pl-5">
        {visibles.map((p, i) => (
          <li key={`${p.code}-${i}`}>
            {p.phrase}
            {p.geste ? <span className="text-muted-foreground">{` — ${p.geste}`}</span> : null}
          </li>
        ))}
      </ul>
      {points.length > visibles.length && (
        <p className="text-muted-foreground">{`… et ${points.length - visibles.length} autre${points.length - visibles.length > 1 ? 's' : ''} : « Régler » ouvre la liste complète.`}</p>
      )}
    </div>
  )
}

/* Monté à l'ouverture de la bulle seulement : la lecture du rattachement (T4-U4-014) ne part qu'à ce moment. */
function ContenuPourquoi({ controle, calepinageId, cause, entree, gesteServi }) {
  const gesteSansLead = controle.etat !== 'ok' ? GESTE_SANS_LEAD[controle.code] : null
  const sansLead = useSansLead(calepinageId, Boolean(gesteSansLead))
  const remplace = Boolean(gesteSansLead) && sansLead === true
  const dossier = controle.code === 'verdict_electrique' && controle.etat !== 'ok'
  // Points SERVIS d'abord ; la relecture d'`evaluer-electrique` n'est plus qu'un repli quand le serveur n'en sert pas.
  const points = dossier ? pointsServis(controle) : []
  const causeLue = sansCleInterne(cause)
  // `cause` = la phrase du premier point servi : jamais dite deux fois.
  const causeAffichee = causeLue && !points.some((p) => p.phrase === causeLue) ? causeLue : ''
  return (
        <div className="flex flex-col gap-2">
          {points.length > 0 && <PointsServis points={points} etat={controle.etat} />}
          {dossier && points.length === 0 && calepinageId != null && (
            <PointsDossier calepinageId={calepinageId} etat={controle.etat} />
          )}
          {causeAffichee && <p>{causeAffichee}</p>}
          {entree && !remplace && <p>{remplirPhrase(entree, controle)}</p>}
          {controle.seuil_source && <p className="text-muted-foreground">{`Source du seuil : ${controle.seuil_source}.`}</p>}
          {remplace && <p className="text-muted-foreground" data-testid="cal-pret-sans-lead">{gesteSansLead}</p>}
          {gesteServi && !remplace && <p className="text-muted-foreground">{gesteServi}</p>}
          {entree?.geste && !remplace && <p className="text-muted-foreground">{entree.geste}</p>}
        </div>
  )
}

/* ACAL1983 — « Fiche incomplète » : le bouton dit le geste SERVI (« Compléter la fiche du module »), pas le générique. */
const libelleBouton = (controle, etape) => {
  const geste = String(controle?.geste || '')
  if (/^Compléter la fiche/.test(geste) && geste.length <= 48) return geste
  // La facture se saisit sur la fiche du lead : le bouton y mène et dit le geste servi.
  if (controle?.cible?.lead && geste) return geste
  // ACAL1709 — « Resynchroniser le devis » est le geste servi ET le bouton qui l'exécute (étape Documents) : on le dit.
  if (geste === 'Resynchroniser le devis') return geste
  return etape ? `Régler dans ${etape}` : 'Régler'
}

/* ACAL1725 — au-delà de ce nombre de signes le détail est coupé à deux lignes et se déplie. */
const DETAIL_LONG = 90
// L93 (ACAL1725) — à côté du bouton (236 px) un détail de plus de quatre lignes : il passe SOUS le titre et le bouton, sur la largeur de la ligne.
const DETAIL_DESSOUS = 150

/* ACAL1725 — le repli d'un texte long : coupé à deux lignes (classe `classe`), un bouton le déplie puis « Réduire » le replie
   (`aria-expanded`). Un texte court n'a pas de bouton : aucun contrôle de plus. */
function DetailRepli({ texte, classe, classeBouton, testId, libelle = 'Tout voir', paragraphe = false, ...reste }) {
  const [deplie, setDeplie] = useState(false)
  const attributs = { className: classe, title: String(texte ?? '').length > DETAIL_LONG ? texte : undefined, 'data-ouvert': deplie ? 'oui' : 'non', ...reste }
  return (
    <>
      {paragraphe ? <p {...attributs}>{texte}</p> : <span {...attributs}>{texte}</span>}
      {String(texte ?? '').length > DETAIL_LONG ? (
        <button type="button" className={classeBouton} aria-expanded={deplie} data-testid={testId}
          onClick={() => setDeplie((v) => !v)}>
          {deplie ? 'Réduire' : libelle}
        </button>
      ) : null}
    </>
  )
}

/* Lot 54 (calepinage 1980) puis lot 69 — le refus du devis (409 « onduleur », texte du serveur) est dans le pied de la carte, zone
   fixe. Il se lit ENTIER, sans clic, tant qu'il tient en trois lignes de l'encadré (REFUS_ENTIER signes, ~38 signes par ligne) ;
   au-delà, il est replié à trois lignes, COUPÉ à la fin d'une phrase ou d'une proposition (jamais entre un chiffre et son unité),
   et « Voir le détail » le déplie. Le texte complet reste lu par les lecteurs d'écran (la version coupée est aria-hidden). */
const REFUS_ENTIER = 110
const UNITE_SUIVANTE = /^(kWc?|kVA|Wc?|V|A|Ah|kWh|Ω|%|°C?|mm?|m²|cm|s|h)([.,;:)»]|$)/

/* La partie visible quand le refus est replié : la plus longue suite de propositions (coupées après . ; : ! ? ou une virgule suivie
   d'une espace, donc jamais dans « 1,70 ») qui tient dans `limite` signes ; à défaut, des mots entiers, sans finir sur un nombre
   ni séparer un nombre de son unité. */
/* Lot 90 (B33 puis B58, ACAL2160) — un refus qui nomme le réglage (« dans l'étape Toit, onglet Terrain (mode Expert) ») se lit
   TOUJOURS entier, sans clic : l'endroit, la raison et la suite. Seul un refus long sans chemin se replie. */
const CHEMIN = /étape [^,.;:]+, onglet [^,.;:()—]+(?:\([^)]*\))?/i

function refusAbrege(texte, limite = REFUS_ENTIER - 5) {
  const plein = String(texte ?? '').trim()
  if (plein.length <= limite) return plein
  const propositions = plein.split(/(?<=[.;:!?,])\s+/)
  let coupe = ''
  for (const p of propositions) {
    const suite = coupe ? `${coupe} ${p}` : p
    if (suite.length > limite) break
    coupe = suite
  }
  if (coupe && coupe.length >= limite / 3) return coupe.replace(/[,;:]$/, '')
  const mots = plein.split(/\s+/)
  let n = 0
  let longueur = 0
  while (n < mots.length && longueur + mots[n].length + (n ? 1 : 0) <= limite) { longueur += mots[n].length + (n ? 1 : 0); n += 1 }
  while (n > 1 && (/\d[.,;:)»]?$/.test(mots[n - 1]) || UNITE_SUIVANTE.test(mots[n] ?? '') || /^(et|ou|de|du|des|la|le|les|un|une|à|au|aux|ne|n’|n'|que|qui)$/i.test(mots[n - 1]))) n -= 1
  return `${mots.slice(0, n).join(' ').replace(/[,;:]$/, '')}…`
}

export function RefusReplie({ texte, testId, classe = '', ...reste }) {
  const [deplie, setDeplie] = useState(false)
  const plein = String(texte ?? '').trim()
  const long = plein.length > REFUS_ENTIER && !CHEMIN.test(plein)
  const abrege = long && !deplie
  return (
    <>
      <p className={`cdoc-refus-detail ${classe}`.trim()} data-ouvert={deplie ? 'oui' : 'non'} data-long={long ? 'oui' : 'non'} {...reste}>
        {abrege ? (
          <>
            <span aria-hidden="true">{refusAbrege(plein)}</span>
            <span className="sr-only">{plein}</span>
          </>
        ) : plein}
      </p>
      {long ? (
        <button type="button" className="cdoc-refus-plus" aria-expanded={deplie} data-testid={testId}
          onClick={() => setDeplie((v) => !v)}>
          {deplie ? 'Réduire' : 'Voir le détail'}
        </button>
      ) : null}
    </>
  )
}

/* L94 (L93F-6) — le bouton du devis est désactivé (« Choisissez d'abord une variante retenue. ») : la ligne qui propose ce geste dit
   la même raison, au lieu d'un bouton qui ne change rien à l'écran. */
function useMotifDuDevisVerrouille(concerne) {
  const calepinageId = useContext(CalepinageDeLaListe)
  const lire = () => (concerne && calepinageId != null ? lireIssueDevis(cleVerrouDevis(calepinageId))?.motif ?? null : null)
  return useSyncExternalStore(abonnerIssuesDevis, lire, lire)
}

function Ligne({ controle, onRegler }) {
  const cible = cibleDuReglage(controle) // T4-U4-007 — la cible du point servi
  const aRegler = (controle.etat === 'a_regler' || controle.etat === 'bloquant') && Boolean(cible?.onglet || cible?.lead)
  const etape = libelleEtape(cible)
  const verrou = useMotifDuDevisVerrouille(controle.geste === 'Resynchroniser le devis')
  return (
    <li data-testid={`cal-pret-ligne-${controle.code}`} data-etat={controle.etat} className="cdoc-ligne"
      data-detail={String(valeurAffichee(controle) ?? '').length > DETAIL_DESSOUS ? 'dessous' : undefined}>
      <Pastille etat={controle.etat} />
      <span className="cdoc-ligne-texte">
        <span className="cdoc-ligne-titre">{controle.libelle}</span>
        {controle.valeur_texte ? (
          <DetailRepli texte={valeurAffichee(controle)} classe="cdoc-ligne-detail" classeBouton="cdoc-ligne-plus"
            testId={`cal-pret-plus-${controle.code}`} />
        ) : null}
        {/* ACAL1971 — un obstacle précis est visé : la ligne dit le geste (« Sélectionnez l'obstacle … »), servi. */}
        {aRegler && cible?.champ && controle.geste ? (
          <span className="cdoc-ligne-geste" data-testid={`cal-pret-geste-${controle.code}`}>{controle.geste}</span>
        ) : null}
        {aRegler && verrou ? <span className="cdoc-ligne-geste" role="status">{verrou}</span> : null}
      </span>
      <Pourquoi controle={controle} />
      {inviteAAffecter(controle) && (
        <button type="button" data-testid={`cal-pret-affecter-${controle.code}`} className="cdoc-regler"
          onClick={() => onRegler(CIBLE_AFFECTATION)}>Affecter les chaînes</button>
      )}
      {aRegler && (
        <button type="button" data-testid={`cal-pret-regler-${controle.code}`} className="cdoc-regler"
          onClick={() => onRegler(cible)}>
          {libelleBouton(controle, etape)}
        </button>
      )}
    </li>
  )
}

const estPoint = (c) => c.etat === 'a_regler' || c.etat === 'bloquant'
/* ACAL901 — « Non vérifiable » (état `info`) sur la compatibilité du matériel : la fiche à compléter est nommée
   dans sa cause ; la ligne reste à l'écran, jamais rangée dans « Autres contrôles » avec les bons. */
/* Reprise ACAL2013 — une ligne de chaîne « info » qui NOMME sa cause (matériel absent, fiche incomplète, rien posé)
   reste aussi à l'écran ; elle renvoie à « Matériel électrique désigné », seul point compté (le compte reste servi). */
const CHAINES = new Set(['tension_froid', 'tension_chaud', 'courant_entree'])
// Lot 69 — « Désigné, conception en recalcul » (`materiel_designe` en `info`) reste à l'écran : ni vert, ni point à régler.
const AUCUN = new Set()
const pointVisible = (c) => estPoint(c) || (c.code === 'compatibilite_equipements' && c.etat === 'info')
  || (c.code === 'materiel_designe' && c.etat === 'info')
  || (CHAINES.has(c.code) && c.etat === 'info' && Boolean(c.cause)) || Boolean(inviteAAffecter(c))

/* ACAL1725 — un groupe qui porte un point à régler reste déplié (ses points d'abord) ; un groupe SANS point se
   replie sur UNE ligne « Électrique — 4 bons » (ses contrôles restent là, un clic les ouvre) : les quinze
   contrôles tiennent dans la carte sans liste à défilement. Le compte ne vient que des états servis. */
/* `serre` (plus de dix contrôles : la maquette en dessine dix) : un groupe déplié ne montre que ses points, le
   reste suit sur une ligne « Autres contrôles — 3 bons ». Les comptes ne viennent que des états servis. */
const compteDe = (controles) => {
  const bons = controles.filter((c) => c.etat === 'ok').length
  const infos = controles.length - bons
  return [bons > 0 && `${bons} ${bons > 1 ? 'bons' : 'bon'}`, infos > 0 && `${infos} pour information`].filter(Boolean).join(' · ')
}

/* ACAL1193 — un pli FERMÉ ne monte pas ses lignes : leurs « ? » et « Régler » n'étaient pas vus mais restaient
   des commandes dans la page (Chromium leur garde une boîte : la mesure de l'étape en comptait 21 sur 45).
   Un clic sur le titre les monte toutes ; le titre garde le compte servi. */
function Repliable({ titre, controles, onRegler, className = '', ...props }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <details className={`cdoc-groupe-replie ${className}`} {...props}
      onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary>
        <ChevronRight size={16} className="cdoc-chevron" aria-hidden="true" />
        <h3 className="cdoc-groupe-titre">{`${titre} — ${compteDe(controles)}`}</h3>
      </summary>
      {ouvert && (
        <ul className="cdoc-lignes">
          {controles.map((c) => <Ligne key={c.code} controle={c} onRegler={onRegler} />)}
        </ul>
      )}
    </details>
  )
}

function Groupe({ groupe, onRegler, serre = false, montres = AUCUN }) {
  const rangees = rangerControles(groupe.controles)
  const testid = `cal-pret-groupe-${groupe.cle}`
  const estVisible = (c) => pointVisible(c) || montres.has(c.code)
  if (!rangees.some(estVisible)) {
    return <Repliable titre={groupe.libelle} controles={rangees} onRegler={onRegler} className="cdoc-groupe" data-testid={testid} />
  }
  const visibles = serre ? rangees.filter(estVisible) : rangees
  const reste = serre ? rangees.filter((c) => !estVisible(c)) : []
  return (
    <div className="cdoc-groupe" data-testid={testid}>
      <h3 className="cdoc-groupe-titre">{groupe.libelle}</h3>
      <ul className="cdoc-lignes">
        {visibles.map((c) => <Ligne key={c.code} controle={c} onRegler={onRegler} />)}
      </ul>
      {reste.length > 0 && <Repliable titre="Autres contrôles" controles={reste} onRegler={onRegler} />}
    </div>
  )
}

/** Lot 90 (B73) — une surface posée sans « Module — puissance (Wc) » : le devis la refuse, et le résultat servi le dit AVANT le
    clic (`suppose[]`). La phrase « les points à régler n'empêchent pas le devis » serait alors fausse. */
function useSurfaceSansPuissance(calepinageId) {
  const suivre = useCallback((f) => ecouterResultat(calepinageId, f), [calepinageId])
  const resultat = useSyncExternalStore(suivre, () => dernierResultat(calepinageId), () => null)
  return (Array.isArray(resultat?.suppose) ? resultat.suppose : []).find((s) => s?.code === 'puissance_module_surface') ?? null
}

function messagePied(controles, surface = null) {
  const bloquants = controles.filter((c) => c.etat === 'bloquant').length
  const aRegler = controles.filter((c) => c.etat === 'a_regler').length
  const refusent = controles.filter(bloqueLeDevis).length
  if (refusent > 0) {
    return `${refusent > 1 ? 'Ces points bloquent' : 'Ce point bloque'} le devis : à régler avant de le générer.`
  }
  if (surface) return `Le devis refusera une surface dont la puissance de module manque. À renseigner : ${surface.champ}.`
  if (bloquants > 0) {
    return `${bloquants > 1 ? 'Ces points bloquent' : 'Ce point bloque'} l’envoi au client : le devis peut être mis à jour, pas envoyé.`
  }
  if (aRegler > 0) {
    return `${aRegler > 1 ? 'Les points à régler n’empêchent' : 'Le point à régler n’empêche'} pas le devis : `
      + `${aRegler > 1 ? 'ils restent signalés' : 'il reste signalé'} tant qu’${aRegler > 1 ? 'ils ne sont' : 'il n’est'} pas réglé${aRegler > 1 ? 's' : ''}.`
  }
  return null
}

/* ACAL1830 (maquette v2 Electrique.dc.html) — la carte « Prêt à envoyer ? » EN TÊTE du panneau : le titre, la pastille
   « N points à régler » et, DANS la carte (fond or pâle), le point à régler avec son « Régler » bleu nuit (le premier de
   la liste rangée ; les suivants, discrets) ; puis la section « Contrôles · N bons » REPLIÉE (coches vertes, « ? » rond).
   Tous les contrôles servis restent à l'écran (rien n'est retiré) ; aucun compte n'est calculé hors des états servis. */
// M3 (lot 69) — le motif de « Terre et protections » se lit à côté de « Régler », pas seulement derrière le « ? » : ce qui manque,
// qui le fait. Reconnu à la case que la cible servie vise (`terre.CIBLE_JUSTIFICATION_TERRE`).
const MOTIF_EN_CLAIR = {
  'acal154-champ-justification_continuite': 'Aucune prise de terre n’est au devis : il faut confirmer, après la visite, que la terre'
    + ' existante est bonne, en cochant « Justification de la continuité de la terre existante ». Un approbateur peut déroger.',
}

// Lot 90 (B71) — `attente` : la liste se relit (onduleur changé, pose enregistrée) ; la valeur lue AVANT n'est ni montrée ni cochée.
function LigneCourte({ c, premierARegler, onRegler, suite = null, attente = false }) {
  const cible = cibleDuReglage(c) // T4-U4-007 — la cible du point servi
  const aRegler = (c.etat === 'a_regler' || c.etat === 'bloquant') && Boolean(cible?.onglet || cible?.lead)
  const motif = aRegler ? MOTIF_EN_CLAIR[cible.champ] : ''
  if (attente) {
    return (
      <li data-testid={`cal-pret-ligne-${c.code}`} data-etat="info" className="cel-pret-ligne">
        <Pastille etat="info" taille={18} />
        <span className="cel-pret-texte">
          <span className="cel-pret-titre">{c.libelle}</span>
          <span className="cel-pret-detail">en cours de vérification</span>
        </span>
      </li>
    )
  }
  return (
    <li data-testid={`cal-pret-ligne-${c.code}`} data-etat={c.etat} className="cel-pret-ligne">
      {c.etat === 'ok'
        ? <Picto nom="coche" taille={18} epaisseur={2.4} className="cel-pret-coche" />
        : <Pastille etat={c.etat} taille={18} />}
      <span className="cel-pret-texte">
        <span className="cel-pret-titre">{c.libelle}</span>
        {c.valeur_texte || suite ? (
          <span className="cel-pret-detail">{c.valeur_texte ? valeurAffichee(c) : null}{c.valeur_texte && suite ? ' · ' : null}{suite}</span>
        ) : null}
      </span>
      <Pourquoi controle={c} />
      {inviteAAffecter(c) && (
        <button type="button" data-testid={`cal-pret-affecter-${c.code}`} className="cel-pret-regler"
          onClick={() => onRegler(CIBLE_AFFECTATION)}>Affecter les chaînes</button>
      )}
      {aRegler && (
        <button type="button" data-testid={`cal-pret-regler-${c.code}`} className="cel-pret-regler"
          data-recommande={c.code === premierARegler ? 'oui' : 'non'}
          onClick={() => onRegler(cible)}>
          Régler
        </button>
      )}
      {motif && <p className="cel-pret-motif">{motif}</p>}
    </li>
  )
}

/* F3 — `attente` : une lecture est en vol. Sans ligne déjà servie, le titre est posé et seules les
   lignes sont grisées (aucun compte inventé) ; avec la lecture précédente, ses lignes restent. */
/* H3 — `avis` (nœud) : l'avis « plus de temps que prévu » posé sous le titre ; sans ligne servie, il
   remplace le squelette. Lignes rangées bloquant, à régler, bon, info (`rangerControles`) : le point à
   régler est EN TÊTE de la carte, jamais sous le pli. */
function ListeCourte({ controles, testIdCompte, onRegler, attente = false, avis = null, compte = null, unSeulPoint = false, portee = null }) {
  const [deplie, setDeplie] = useState(true)
  const sectionRef = useRef(null) // « et N autres » : déplie ET amène la liste à l'écran (elle est souvent déjà dépliée, sous le pli)
  const montrerLesAutres = () => {
    setDeplie(true)
    amenerDansLaVue(sectionRef.current, 'start')
    sectionRef.current?.querySelector('summary')?.focus({ preventScroll: true })
  }
  // Critique O (K1) — l'état de la carte (fond, pastille) : la formule unique `etatPret` (jamais « Prêt » sur un non joué).
  const etat = etatPret(controles)
  const lignes = rangerControles(controles)
  const premiere = (attente || Boolean(avis)) && controles.length === 0
  const aTraiter = lignes.filter((c) => c.etat === 'a_regler' || c.etat === 'bloquant')
  const autres = lignes.filter((c) => c.etat !== 'a_regler' && c.etat !== 'bloquant')
  const nbBons = autres.filter((c) => c.etat === 'ok').length
  // ACAL1830 (option `unSeulPoint`, maquette Electrique.dc.html) — la carte ne montre que le point le plus bloquant (ordre servi) avec
  // son « Régler » ; les autres points à régler passent dans la section « Contrôles », annoncés dans la carte (« et N autres »).
  const dansCarte = unSeulPoint ? aTraiter.slice(0, 1) : aTraiter
  const reportes = unSeulPoint ? aTraiter.slice(1) : []
  const dansSection = [...reportes, ...autres]
  // ACAL1543 — UN seul « Régler » appuyé à la fois : le premier de la liste rangée ; les autres sont discrets.
  const premierARegler = aTraiter.find((c) => c.cible?.onglet)?.code
  return (
    <section data-testid="cal-pret-a-envoyer" aria-labelledby="cel-pret-titre" aria-busy={attente || undefined} className="cel-pret">
      <div className="cel-pret-carte" data-ton={etat.ton} data-un-seul={unSeulPoint ? 'oui' : undefined}>
        <div className="cel-pret-tete">
          <h2 id="cel-pret-titre">Prêt à envoyer ?</h2>
          {!premiere && (
            <span data-testid={testIdCompte} className="cel-pret-badge" data-ton={compte ? undefined : etat.ton}
              data-lecture={compte ?? undefined}>
              {compte ? LIBELLE_LECTURE_PRET[compte] : portee ? avecPortee(etat.texte, portee) : etat.texte}
            </span>
          )}
          {compte === 'non_relu' && <BoutonRelireCompte />}
        </div>
        {avis}
        {premiere && !avis && (
          <ul className="cel-pret-lignes" data-testid="cel-pret-attente" aria-label="Lecture des contrôles en cours">
            {[0, 1, 2].map((i) => <li key={i} className="cel-pret-ligne cel-pret-squelette"><span /></li>)}
          </ul>
        )}
        {!premiere && dansCarte.length > 0 && (
          <ul className="cel-pret-lignes cel-pret-lignes-regler">
            {/* ACAL1830 — « et N autres » se lit sur la ligne de détail du point montré : la carte garde la hauteur de la maquette. */}
            {dansCarte.map((c) => (
              <LigneCourte key={c.code} c={c} premierARegler={premierARegler} onRegler={onRegler} attente={attente}
                suite={reportes.length > 0 ? (
                  <button type="button" data-testid="cal-pret-autres" className="cel-pret-autres" aria-expanded={deplie}
                    onClick={montrerLesAutres}>
                    {reportes.length > 1 ? `et ${reportes.length} autres` : 'et 1 autre'}
                  </button>
                ) : null} />
            ))}
          </ul>
        )}
        {!premiere && lignes.length === 0 && <p className="cel-pret-vide">Aucun contrôle publié pour cette étape.</p>}
      </div>
      {!premiere && dansSection.length > 0 && (
        // Maquette : TOUTES les lignes sont à l'écran, les bonnes comprises — la section est dépliée (un tap la replie).
        <details ref={sectionRef} className="cel-pret-bons" data-testid="cal-pret-bons" open={deplie}
          onToggle={(e) => setDeplie(e.currentTarget.open)}>
          <summary>{/* Décision 15/12 : un seul compte visible (la pastille « N à régler ») ; ici, aucun second chiffre. */}
          {nbBons > 0 || reportes.length > 0 ? 'Contrôles' : 'Autres contrôles'}</summary>
          <ul className="cel-pret-lignes">
            {dansSection.map((c) => <LigneCourte key={c.code} c={c} premierARegler={premierARegler} onRegler={onRegler} attente={attente} />)}
          </ul>
        </details>
      )}
    </section>
  )
}

/* Rejeu 31 (4) — « Le devis portera » (monté dans le `pied`, à côté du bouton) se rend dans l'emplacement posé ICI,
   enfant direct de la carte entre les contrôles et le pied : pleine largeur, sous les contrôles, jamais serré dans la
   colonne du bouton. Vide (aucun aperçu servi) : l'emplacement ne prend aucune place (`:empty`). */
function PiedAvecApercu({ pied, toujours = false, children }) {
  const [emplacement, setEmplacement] = useState(null)
  if (!pied && !toujours) return null
  return (
    <>
      {pied && <div ref={setEmplacement} className="cdoc-apercu-devis" />}
      <div className="cdoc-pied">
        {children}
        <EmplacementApercuDevis.Provider value={emplacement}>{pied}</EmplacementApercuDevis.Provider>
      </div>
    </>
  )
}

/* H3 — présentation par étape EN ATTENTE (aucune lecture servie encore) : le titre, des lignes grisées
   (ou l'avis « plus de temps que prévu ») et le `pied` ; aucun compte inventé. */
function AttenteGroupes({ avis, attente, pied }) {
  return (
    <section data-testid="cal-pret-a-envoyer" aria-labelledby="cdoc-pret-titre" aria-busy={attente || undefined} className="cdoc-pret">
      <div className="cdoc-pret-tete">
        <div className="cdoc-pret-titres">
          <h2 id="cdoc-pret-titre" className="cdoc-titre">Prêt à envoyer ?</h2>
        </div>
      </div>
      {avis}
      {!avis && (
        <ul className="cel-pret-lignes" data-testid="cel-pret-attente" aria-label="Lecture des contrôles en cours">
          {[0, 1, 2, 3, 4].map((i) => <li key={i} className="cel-pret-ligne cel-pret-squelette"><span /></li>)}
        </ul>
      )}
      <PiedAvecApercu pied={pied}><div className="cdoc-pied-texte" /></PiedAvecApercu>
    </section>
  )
}

/* Lot 52 (téléphone court, ACAL1725) — au-delà de ce que la colonne peut montrer, la liste défile DANS la carte (le pied
   reste en vue) ; sa hauteur est arrondie à un nombre ENTIER de rangées : tout en haut, aucune rangée n'est coupée à moitié
   au bord bas (le CSS borne la hauteur, ce calcul retranche la rangée qui dépasserait). Rien ne défile (liste entière
   visible) : aucune hauteur n'est posée. */
const RANGEES = '.cdoc-ligne, .cdoc-groupe-replie > summary'
function useRangeesEntieres(ref, dependance) {
  useLayoutEffect(() => {
    const liste = ref.current
    if (!liste) return undefined
    const ajuster = () => {
      liste.style.maxHeight = ''
      if (liste.scrollHeight <= liste.clientHeight + 1) return
      const haut = liste.getBoundingClientRect().top
      const dispo = liste.clientHeight
      let bas = 0
      liste.querySelectorAll(RANGEES).forEach((r) => {
        if (!r.offsetParent) return
        const b = r.getBoundingClientRect().bottom - haut + liste.scrollTop
        if (b <= dispo + 0.5 && b > bas) bas = b
      })
      if (bas > 0) liste.style.maxHeight = `${Math.ceil(bas)}px`
    }
    let vivant = true
    ajuster()
    document.fonts?.ready?.then(() => { if (vivant) ajuster() })
    const parent = liste.closest('.cdoc-colonne') ?? liste.parentElement
    const observeur = typeof ResizeObserver === 'function' ? new ResizeObserver(ajuster) : null
    // Une rangée ou un groupe qui change de hauteur APRÈS coup (police chargée, détail qui passe à plus de lignes, « ? » qui
    // arrive) déplace les bords : chacun est observé, comme la colonne. La liste elle-même ne l'est pas (on la règle).
    observeur?.observe(parent)
    liste.querySelectorAll(`${RANGEES}, .cdoc-groupe`).forEach((n) => observeur?.observe(n))
    return () => { vivant = false; observeur?.disconnect() }
  }, [ref, dependance])
}

/* Lot 91 (P2, ACAL1834) — la maquette liste dix contrôles, les bons compris ; ici ils sont une vingtaine, repliés. Les bons se montrent
   dans la place LIBRE entre la liste et le pied (carte qui descend au bas du cadre), un par étape puis un deuxième : jamais de quoi
   pousser « Générer le devis ». Sans place (beaucoup de points à régler, téléphone) : rien ne change. */
const MONTRES_AU_PLUS = 10
// L93 (ACAL1725) — les lignes aérées de la maquette (69 px) tant que les points à régler sont peu nombreux ; au-delà la carte reste serrée et ne défile pas.
const POINTS_AERES = 3
const RANGEE_BONNE = 53
/* L94 (T1, ACAL1725) — aucun bon montré et la carte déborde encore (bandeau, refus du devis, détails longs) : elle se resserre, un palier
   après l'autre — les groupes repliés sur une rangée, puis « Le devis portera » sur une ligne, puis les détails sur une ligne (entiers en
   info-bulle). Un point à régler ne passe jamais hors de vue. Le cadre qui regagne de la hauteur, ou d'autres contrôles : on repart de zéro. */
const PALIERS = 3
const AMPLE = { n: 0, serre: 0, cadre: 0 }
function usePlaceLibre(ref, dependance) {
  const [place, setPlace] = useState(AMPLE)
  const relire = useRef(null)
  useLayoutEffect(() => {
    let plafond = MONTRES_AU_PLUS // baisse dès qu'une rangée a fait déborder la carte : elle n'est pas reproposée (aucun va-et-vient)
    let depuisLeDebut = true
    const liste = ref.current
    const pied = liste?.parentElement?.querySelector('.cdoc-pied')
    if (!liste || !pied) return undefined
    const mesurer = () => {
      const libre = pied.getBoundingClientRect().top - liste.getBoundingClientRect().bottom
        - (liste.parentElement.querySelector('.cdoc-apercu-devis')?.getBoundingClientRect().height ?? 0) - 12
      const cadre = liste.closest('.cdoc-colonne')
      const dessous = cadre ? Math.max(0, cadre.getBoundingClientRect().bottom - liste.parentElement.getBoundingClientRect().bottom) : 0
      const page = liste.closest('.cal-coque-plein') // au-dessus de 960 px de haut, ou sur une colonne, c'est elle qui défile
      const depasse = Math.max(cadre ? cadre.scrollHeight - cadre.clientHeight : 0, page ? page.scrollHeight - page.clientHeight : 0)
      const haut = cadre?.clientHeight ?? 0
      setPlace((avant) => {
        const { n, serre } = avant
        if (serre > 0 && (depuisLeDebut || haut > avant.cadre + 1)) return AMPLE
        if (depasse > 1 && n === 0) return serre < PALIERS ? { n: 0, serre: serre + 1, cadre: haut } : avant
        if (depasse > 1) { plafond = Math.min(plafond, Math.max(0, n - Math.ceil(depasse / RANGEE_BONNE))); return { ...AMPLE, n: plafond } }
        if (serre > 0) return avant
        const suite = Math.max(Math.min(plafond, n), Math.min(plafond, n + Math.max(0, Math.floor((libre + dessous) / RANGEE_BONNE))))
        return suite === n ? avant : { ...AMPLE, n: suite }
      })
      depuisLeDebut = false
    }
    relire.current = mesurer
    mesurer()
    // Rendu AVANT l'image suivante : la rangée en trop n'est jamais peinte par-dessus le pied.
    const observeur = typeof ResizeObserver === 'function' ? new ResizeObserver(() => flushSync(mesurer)) : null
    // La carte aussi : « Le devis portera » arrive après la liste et peut la faire déborder.
    // L93 : le pied aussi — la carte garde sa hauteur quand « Devis lié » arrive, et une rangée restait 36 px sous le pied collé.
    for (const n of [liste.closest('.cdoc-colonne'), liste.parentElement, liste, pied]) if (n) observeur?.observe(n)
    return () => { relire.current = null; observeur?.disconnect() }
  }, [ref, dependance])
  // Un palier qui ne change aucune hauteur (rien de replié) n'éveille pas l'observateur : la place est relue après chacun.
  useLayoutEffect(() => { if (place.serre) relire.current?.() }, [place.serre])
  return place
}

function bonsAMontrer(groupes, place) {
  const points = groupes.flatMap((g) => g.controles).filter(pointVisible).length
  const reste = groupes.map((g) => g.controles.filter((c) => c.etat === 'ok').map((c) => c.code))
  const montres = new Set()
  const but = Math.min(place, MONTRES_AU_PLUS - points)
  while (montres.size < but && reste.some((r) => r.length)) {
    reste.forEach((r) => { if (r.length && montres.size < but) montres.add(r.shift()) })
  }
  return montres
}

export default function GroupesPretAEnvoyer({ calepinageId = null, ...props }) {
  return (
    <CalepinageDeLaListe.Provider value={calepinageId}>
      <Groupes {...props} />
    </CalepinageDeLaListe.Provider>
  )
}

function Groupes({
  groupes, testIdCompte, pied, onRegler, court = false, unSeulPoint = false, controles = [], attente = false, avis = null, compte = null,
  portee = null, // B44 (D-ACAL-378) : ce que compte la pastille de la liste courte ; celle des groupes compte toutes les étapes
}) {
  const liste = useRef(null)
  const sansPuissance = useSurfaceSansPuissance(useContext(CalepinageDeLaListe))
  const { n: place, serre } = usePlaceLibre(liste, `${court}|${attente}|${groupes?.map((g) => g.controles.map((c) => `${c.code}${c.etat}`).join()).join('/')}`)
  useRangeesEntieres(liste, `${court}|${attente}|${groupes?.map((g) => g.controles.map((c) => `${c.code}${c.etat}`).join()).join('/')}`)
  // Lot 22 (compte-pose-vivante) — `compte` ('en_cours' | 'a_relire' | 'non_relu') : le compte lu date d'une autre pose ;
  // aucun nombre ('non_relu' : la relecture a échoué, « Réessayer la lecture » est offert).
  if (court) return <ListeCourte portee={portee} controles={controles} testIdCompte={testIdCompte} onRegler={onRegler} attente={attente} avis={avis} compte={compte} unSeulPoint={unSeulPoint} />
  if ((attente || avis) && groupes.length === 0) return <AttenteGroupes avis={avis} attente={attente} pied={pied} />
  // L93 (ACAL1834) — les groupes dans l'ordre des étapes (Toit, Panneaux, Électrique, Résultats), celui de la maquette v2 et du
  // rail ; dans un groupe, les points à régler d'abord (`rangerControles`) et les bons repliés quand la place manque.
  const tous = groupes.flatMap((g) => g.controles)
  // Critique O (K1) — un contrôle non joué (« Non calculé », « Non évalué ») compte parmi les contrôles qui ne sont pas bons :
  // l'en-tête, l'anneau et la pastille disent le même état (`etatPret`).
  const avecVerdict = tous.filter((c) => ['ok', 'a_regler', 'bloquant'].includes(c.etat) || estNonJoue(c))
  const bons = avecVerdict.filter((c) => c.etat === 'ok').length
  const etat = etatPret(tous)
  const message = messagePied(tous, sansPuissance)
  const montres = bonsAMontrer(groupes, place)
  const points = tous.filter(pointVisible).length
  return (
    <section data-testid="cal-pret-a-envoyer" aria-labelledby="cdoc-pret-titre" className="cdoc-pret"
      data-aere={points <= POINTS_AERES && !serre ? 'oui' : undefined} data-serre={serre || undefined}>
      <div className="cdoc-pret-tete">
        <div className="cdoc-pret-titres">
          <h2 id="cdoc-pret-titre" className="cdoc-titre">Prêt à envoyer ?</h2>
          <span data-testid={testIdCompte} className="cdoc-sous" data-lecture={compte ?? undefined}>
            {compte ? LIBELLE_LECTURE_PRET[compte]
              : avecVerdict.length > 0 ? phraseDesBons(bons, avecVerdict.length) : 'Aucun contrôle publié pour l’instant.'}
          </span>
          {compte === 'non_relu' && <BoutonRelireCompte />}
        </div>
        {!compte && (
          <div className="cdoc-pret-etat">
            <Anneau bons={bons} total={avecVerdict.length} />
            <span className="cdoc-badge" data-ton={etat.ton} title={avecPortee(etat.texte, PORTEE_TOUTES_ETAPES)}>
              <Pastille etat={etat.ton === 'non_calcule' ? 'info' : etat.ton} taille={16} />
              {/* Q2 — « …, dont N bloquants » prend la place de la portée, gardée en info-bulle : la pastille reste à droite du titre. */}
              {tous.some((c) => c.etat === 'bloquant') ? etat.texte : avecPortee(etat.texte, PORTEE_TOUTES_ETAPES)}
            </span>
          </div>
        )}
      </div>
      {avis}
      <div ref={liste} className="cdoc-groupes" data-testid="cal-pret-groupes">
        {groupes.map((g) => <Groupe key={g.cle} groupe={g} onRegler={onRegler} serre={tous.length > 10} montres={montres} />)}
      </div>
      <PiedAvecApercu pied={pied} toujours>
        <div className="cdoc-pied-texte">
          {message && (
            <span className="cdoc-note">
              {message}
              {sansPuissance?.cible?.onglet && message.startsWith('Le devis refusera') && (
                <> <button type="button" className="cdoc-lien focus-ring" onClick={() => onRegler(sansPuissance.cible)}>Régler</button></>
              )}
            </span>
          )}
          <div role="group" aria-label="Légende" className="cdoc-legende">
            {legende(tous).map(([etat, libelle]) => (
              <span key={etat}><Pastille etat={etat} taille={16} />{libelle}</span>
            ))}
          </div>
        </div>
      </PiedAvecApercu>
    </section>
  )
}
