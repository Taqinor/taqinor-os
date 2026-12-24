import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, CircleDashed, ExternalLink, Info } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import { useHasPermission } from '../../../hooks/useHasPermission'
import { Button, Card } from '../../../ui'
import { BoutonOr } from '../atelier/coque/primitives'
import {
  dansLOrdreDe, dateFr, libelleReglage, motifLisible, nomSansSource, precisionValeur, referenceLisible, sourceCourte, valeurLisible,
} from './profilDepart'

/* ============================================================================
   ACAL405 (D-ACAL-31) — « DÉMARRAGE RAPIDE » : LES VALEURS PUBLIÉES PROPOSÉES.
   ----------------------------------------------------------------------------
   `GET calepinages/profil-depart/` (ACAL403, contrat
   `calepinage_profil_depart.json`) sert `{valeurs, sans_source}`. AUCUNE valeur
   n'est écrite ici : « Remplir les N réglages vides » appelle `POST` (le serveur
   ne touche que les clés VIDES), puis `onChange` fait relire les réglages. L'état
   de chaque valeur est celui que le serveur SERT (`etat` : `a_appliquer`,
   `posee_par_profil`, `deja_saisie`, lu par la référence écrite du profil) ; à
   défaut, il se lit sur les réglages SERVIS, jamais sur un brouillon. Le profil
   est relu après chaque geste.

   MAQUETTE « Démarrage rapide » : un tableau Remplir · Réglage · Valeur proposée ·
   Source · État. Les réglages portent un NOM en français courant, la valeur son
   unité à la française, la source son éditeur (« PVsyst · ouvrir ») ; la citation
   complète reste dans la ligne (dépliable) et en infobulle. Jamais de JSON, jamais
   une clé technique. Les cases « Remplir » CHOISISSENT : cochées par défaut sur chaque réglage vide, le
   geste envoie la liste des clés cochées (`POST profil-depart/` avec `cles`) ; une valeur déjà en place
   n'a pas de case active (jamais écrasée).
   ========================================================================== */

const saisie = (reglages, { section, cle }) => {
  const ligne = reglages?.[section]?.[cle]
  return Boolean(ligne) && typeof ligne === 'object'
    && ligne.valeur !== null && ligne.valeur !== undefined
}

/** L'état de la ligne : `a_appliquer` | `posee_par_profil` | `deja_saisie`. */
const etatDe = (v, reglages) => v.etat ?? (saisie(reglages, v) ? 'deja_saisie' : 'a_appliquer')

/* Les colonnes (variable `--dr-colonnes` posée sur la section) : celles de la maquette v2 en page plein écran
   (72 px · 1,3 · 1,4 · 0,75 · 1 fr, ACAL1826) ; dans la carte des Réglages (~1 136 px) « Réglage » reçoit une part
   plus large pour que les libellés ne se replient pas. */
const COLONNES = 'grid-cols-[var(--dr-colonnes)]'
const COLONNES_PAGE = '72px minmax(0,1.3fr) minmax(0,1.4fr) minmax(0,0.75fr) minmax(0,1fr)'
const COLONNES_CARTE = '64px minmax(0,1.55fr) minmax(0,1.25fr) minmax(0,0.75fr) minmax(0,1.05fr)'
const OMBRE = 'bg-[var(--cal-surface)] shadow-[var(--cal-ombre-posee)]'

/** ACAL1826 — la valeur SERVIE (`valeurLisible`, texte inchangé) au style v2 : chiffre Archivo 18/700, unité plus
    petite, puis la pastille dorée de 7 px « valeur publiée, non mesurée » (nommée par la pilule de légende de la page) —
    seulement si la référence SERVIE est une publication : une « valeur de départ supposée » n'en porte pas. */
function ValeurPubliee({ texte, publiee }) {
  const coupe = /^(.*\d.*?)\s+(\D+)$/.exec(texte)
  return (
    <span className="flex items-center gap-2">
      <span className="font-display text-[18px] font-bold tracking-[-0.01em] tabular-nums">
        {coupe ? coupe[1] : texte}
        {coupe ? <span className="font-brand text-[13px] font-medium text-[color:var(--cal-texte-2)]">{` ${coupe[2]}`}</span> : null}
      </span>
      {publiee ? <span aria-hidden="true" className="h-[7px] w-[7px] flex-none rounded-full bg-[var(--cal-action)]" /> : null}
    </span>
  )
}

function Etat({ v, etat, reglages }) {
  const saisi = reglages?.[v.section]?.[v.cle]
  if (etat === 'deja_saisie') {
    const sienne = saisi && typeof saisi === 'object' && saisi.valeur !== undefined && saisi.valeur !== null
      ? ` (${valeurLisible(dansLOrdreDe(saisi.valeur, v.valeur), v.unite)})` : ''
    return (
      <span className="cal-dr-etat flex items-center gap-1.5 font-medium text-success-text" data-etiquette="État" data-testid={`acal405-etat-${v.cle}`}>
        <CircleCheck size={16} className="flex-none" aria-hidden="true" />
        {`Déjà renseigné par vous${sienne} — conservé`}
      </span>
    )
  }
  if (etat === 'posee_par_profil') {
    return (
      <span className="cal-dr-etat flex items-center gap-1.5 font-medium text-foreground" data-etiquette="État" data-testid={`acal405-etat-${v.cle}`}>
        <CircleCheck size={16} className="flex-none text-success-text" aria-hidden="true" />
        Posée par le profil (retirable)
      </span>
    )
  }
  return (
    <span className="cal-dr-etat flex items-center gap-1.5 text-muted-foreground" data-etiquette="État" data-testid={`acal405-etat-${v.cle}`}>
      <CircleDashed size={16} className="flex-none" aria-hidden="true" />
      Vide
    </span>
  )
}

/** La case « Remplir » (maquette) : cochée = sera remplie. Active seulement sur un réglage vide — une valeur
    déjà en place n'est jamais remplacée (case vide, inactive). */
/* Le bord de la case d'une valeur déjà en place : le gris soutenu de la maquette (rgb 138,148,181), dérivé du jeton.
   La maquette la laisse active (« Remplacer votre valeur ») ; D-ACAL-31 (« rien n'est écrasé ») l'éteint, visible. */
const BORD_CASE_EN_PLACE = 'border-[color:color-mix(in_srgb,var(--muted-foreground)_62%,var(--border))]'

function CaseRemplir({ etat, nom, coche, actif, onBascule }) {
  const rempli = etat === 'a_appliquer' && coche
  return (
    <label className="cal-dr-case relative mx-auto flex h-11 w-11 items-center justify-center" data-etiquette="Remplir">
      <input
        type="checkbox"
        checked={rempli}
        disabled={!actif}
        onChange={onBascule}
        aria-label={etat === 'a_appliquer' ? `Remplir : ${nom}` : `Déjà en place, non remplacé : ${nom}`}
        title={etat === 'a_appliquer' ? undefined : 'Déjà en place : jamais remplacé par une valeur publiée'}
        className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-default"
      />
      {rempli ? (
        <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md bg-foreground text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
        </span>
      ) : (
        <span className={`h-[22px] w-[22px] rounded-md border-[1.5px] bg-card peer-focus-visible:ring-2 peer-focus-visible:ring-ring ${actif ? 'border-muted-foreground' : BORD_CASE_EN_PLACE}`} aria-hidden="true" />
      )}
    </label>
  )
}

function LigneProfil({ v, reglages, coche, peut, onBascule }) {
  const { nom, aide } = libelleReglage(v.cle)
  const etat = etatDe(v, reglages)
  const precision = precisionValeur(v.valeur)
  const citation = `${referenceLisible(v.reference)} — ${v.url} — lu le ${dateFr(v.date_lecture)}`
  return (
    <div
      className={`cal-dr-ligne grid ${COLONNES} items-center border-b border-border px-2 pr-5 text-sm min-h-[var(--dr-ligne)]`}
      data-testid={`acal405-valeur-${v.cle}`}
    >
      <CaseRemplir etat={etat} nom={nom} coche={coche} actif={peut && etat === 'a_appliquer'} onBascule={onBascule} />
      <span className="cal-dr-nom flex flex-col pr-3">
        <span className="font-semibold">{nom}</span>
        {aide ? <span className="text-xs text-muted-foreground">{aide}</span> : null}
      </span>
      <span className="cal-dr-valeur flex flex-col pr-3" data-etiquette="Valeur">
        <ValeurPubliee texte={valeurLisible(v.valeur, v.unite)} publiee={!/suppos/i.test(sourceCourte(v.reference))} />
        {precision ? <span className="text-xs text-muted-foreground">{precision}</span> : null}
      </span>
      <span className="cal-dr-source flex flex-col pr-5" data-etiquette="Source">
        {/* La citation complète (page, URL entière, date de lecture) : en infobulle et pour les lecteurs
            d'écran — plus de ligne dépliable qui allongerait chaque rangée. Le libellé passe à la ligne
            (`min-w-0`), « ouvrir » garde sa taille et son écart : il ne colle plus à la colonne État. */}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0" title={citation}>
          {/* Lot 40 (ACAL1311) — une valeur SUPPOSÉE se dit « Valeur supposée » (une ligne, comme « PVsyst ouvrir » de la
              maquette v2) ; la référence servie entière reste dans l'infobulle et la citation lue par les lecteurs d'écran. */}
          <span className="min-w-0 font-semibold">{/suppos/i.test(sourceCourte(v.reference)) ? 'Valeur supposée' : sourceCourte(v.reference)}</span>
          <a href={v.url} target="_blank" rel="noreferrer"
            className="inline-flex min-h-[44px] flex-none items-center gap-1 text-sm text-info underline underline-offset-2 hover:text-foreground"
            aria-label={`Ouvrir la source : ${sourceCourte(v.reference)}`}>
            ouvrir<ExternalLink size={14} aria-hidden="true" />
          </a>
          <span className="sr-only" data-testid={`acal405-citation-${v.cle}`}>{`Citation complète : ${citation}`}</span>
        </span>
      </span>
      <Etat v={v} etat={etat} reglages={reglages} />
    </div>
  )
}

/** La lecture du profil est en cours : des lignes grises à la place des réglages (aucune annonce de résultat). */
function LignesEnLecture() {
  return Array.from({ length: 6 }, (_, rang) => (
    <div key={rang} className={`grid ${COLONNES} min-h-[var(--dr-ligne)] animate-pulse items-center border-b border-border px-2 pr-5`}
      aria-hidden="true" data-testid="acal405-ligne-en-lecture">
      <span className="mx-auto h-[22px] w-[22px] rounded-md bg-muted" />
      <span className="flex flex-col gap-1.5 pr-3"><span className="h-4 w-3/5 rounded bg-muted" /><span className="h-3 w-4/5 rounded bg-muted" /></span>
      <span className="h-5 w-1/3 rounded bg-muted" />
      <span className="h-4 w-1/2 rounded bg-muted" />
      <span className="h-4 w-2/3 rounded bg-muted" />
    </div>
  ))
}

/** Le réglage tapé À LA MAIN : aucune valeur publiée n'existe, la ligne le dit et mène à la saisie. */
function LigneSansSource({ sansSource }) {
  return (
    <div className={`cal-dr-ligne grid ${COLONNES} items-center bg-muted/30 px-2 pr-5 text-sm min-h-[var(--dr-ligne)]`}>
      <label className="cal-dr-case relative mx-auto flex h-11 w-11 items-center justify-center" data-etiquette="Remplir">
        <input type="checkbox" disabled aria-label="Aucune valeur publiée : à saisir par vous"
          className="absolute inset-0 m-0 opacity-0" />
        <span className="h-[22px] w-[22px] rounded-md border-[1.5px] border-dashed border-border bg-muted" aria-hidden="true" />
      </label>
      <span className="cal-dr-nom flex flex-col pr-3">
        <span className="font-semibold">{`${sansSource.length} autres réglages`}</span>
        <span className="text-xs text-muted-foreground">Rien n’est proposé tant qu’aucune page publiée ne donne de valeur</span>
      </span>
      <span className="cal-dr-valeur flex flex-col pr-3" data-etiquette="Valeur">
        <span className="font-semibold text-warning-text">Aucune valeur publiée — à saisir par vous</span>
        <span className="text-xs text-muted-foreground">Rien n’est proposé : une valeur tapée de mémoire serait inventée</span>
      </span>
      <span className="cal-dr-source text-muted-foreground" data-etiquette="Source">—</span>
      <span className="cal-dr-etat flex items-center gap-3" data-etiquette="État">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CircleDashed size={16} className="flex-none" aria-hidden="true" />
          À saisir
        </span>
        <a href="/calepinage/reglages#calx69-section-simulation"
          className="flex h-11 items-center rounded-[10px] border border-border px-3.5 font-semibold text-foreground no-underline hover:bg-muted"
          data-testid="acal405-saisir">
          Saisir
        </a>
      </span>
    </div>
  )
}

export default function DemarrageRapide({ reglages, peutApprouver, onChange, autonome, onLecture }) {
  const [profil, setProfil] = useState(null)
  const [erreur, setErreur] = useState(null)
  // La LECTURE du profil (≈ 8 s sous charge) : en cours tant que ni profil ni échec ; l'échec a sa place dans le tableau.
  const [echecLecture, setEchecLecture] = useState(false)
  const [message, setMessage] = useState(null)
  const [occupe, setOccupe] = useState(false)
  // Les clés DÉCOCHÉES par la personne : tout réglage vide est coché d'office (maquette).
  const [decoches, setDecoches] = useState(() => new Set())
  const basculer = (cle) => setDecoches((avant) => {
    const apres = new Set(avant)
    if (apres.has(cle)) apres.delete(cle)
    else apres.add(cle)
    return apres
  })

  const [lecture, setLecture] = useState(0)
  // Le droit d'approuver : celui que l'appelant donne, à défaut celui de la personne connectée
  // (l'écran seul, `/calepinage/reglages/demarrage-rapide`, n'a pas d'appelant).
  const droit = useHasPermission('calepinage_approuver')
  const peut = peutApprouver ?? droit
  // Seul sur sa route : titre de page et fil d'Ariane ; dans Réglages : une carte parmi les autres.
  const seul = autonome ?? (typeof window !== 'undefined'
    && /\/demarrage-rapide\/?$/.test(window.location.pathname))
  // T4-B4-003 — venu de Résultats (« Remplir 4 des 6 réglages vides ») : `?reglages=` désigne LES réglages de ce
  // calepinage ; eux seuls partent cochés, la page annonce donc le même nombre. Les autres restent cochables.
  const retenues = useMemo(() => {
    if (!seul || typeof window === 'undefined') return null
    const liste = new URLSearchParams(window.location.search).get('reglages')
    return liste ? new Set(liste.split(',').filter(Boolean)) : null
  }, [seul])
  // `decoches` garde les cases BASCULÉES par la personne, à partir de l'état de départ (tout coché, ou les retenues).
  const estCoche = (cle) => (retenues ? retenues.has(cle) : true) !== decoches.has(cle)

  useEffect(() => {
    let annule = false
    Promise.resolve(calepinageApi.parametres.profilDepart())
      .then((res) => {
        if (annule) return
        // Une réponse SANS `data` n'est pas un profil : la lecture se termine quand même (échec + « Réessayer »).
        if (res?.data && typeof res.data === 'object') { setProfil(res.data); setEchecLecture(false) }
        else setEchecLecture(true)
      })
      .catch(() => { if (!annule) setEchecLecture(true) })
    return () => { annule = true }
  }, [lecture])
  const relire = () => { setEchecLecture(false); setProfil(null); setLecture((n) => n + 1) }
  // ACAL1737 — la page qui nous porte sait quand la carte a pris sa hauteur (profil lu OU échec) : un défilement vers
  // une ancre placée plus bas ne part qu'ensuite, sinon la carte grandit après lui et repousse la section hors écran.
  const lectureFinie = profil !== null || echecLecture
  useEffect(() => { if (lectureFinie) onLecture?.() }, [lectureFinie, onLecture])

  // Seul sur sa route : la page est une colonne qui remplit la fenêtre (titre, tableau qui défile dans sa carte,
  // pied collé en bas — maquette), quelle que soit la hauteur de la fenêtre.
  const racine = useRef(null)
  const [hauteur, setHauteur] = useState(null)
  const defilantDe = (n) => { let p = n?.parentElement; while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement; return p }
  useLayoutEffect(() => {
    if (!seul) return undefined
    // ACAL1344 — le bas utile est celui du CONTENU du défilant de l'ERP (son bas moins sa marge basse), pas
    // celui de la fenêtre : sinon la marge du cadre déborde et la page défile de quelques pixels.
    const mesurer = () => {
      const haut = racine.current?.getBoundingClientRect().top ?? 0
      const cadre = defilantDe(racine.current)
      const bas = cadre
        ? cadre.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(cadre).paddingBottom) || 0)
        : window.innerHeight - 24
      setHauteur(Math.max(360, Math.floor(bas - haut)))
    }
    mesurer()
    window.addEventListener('resize', mesurer)
    // Le haut de la carte bouge quand une police arrive ou qu'une barre apparaît au-dessus : on remesure alors.
    const veilleur = typeof ResizeObserver === 'function' ? new ResizeObserver(mesurer) : null
    if (veilleur && racine.current?.parentElement) veilleur.observe(racine.current.parentElement)
    return () => { window.removeEventListener('resize', mesurer); veilleur?.disconnect() }
  }, [seul])

  const agir = async (appel, phrase) => {
    setOccupe(true)
    setMessage(null)
    setErreur(null)
    try {
      const res = await appel()
      setMessage(phrase(res?.data ?? {}))
      setLecture((n) => n + 1)
      await onChange?.()
    } catch (e) {
      const detail = e?.response?.data?.detail
      setErreur(typeof detail === 'string' && detail
        ? detail : 'Le geste n’a pas pu être fait : rien n’a changé.')
    } finally {
      setOccupe(false)
    }
  }

  const valeurs = Array.isArray(profil?.valeurs) ? profil.valeurs : []
  const sansSource = Array.isArray(profil?.sans_source) ? profil.sans_source : []
  // N : les réglages vides que « Remplir » va réellement remplir (lus sur l'état servi).
  const vides = valeurs.filter((v) => etatDe(v, reglages) === 'a_appliquer')
  const nbVides = vides.length
  // Des valeurs posées par le profil : seules elles se retirent.
  const aPose = valeurs.some((v) => etatDe(v, reglages) === 'posee_par_profil')
  const choisies = vides.filter((v) => estCoche(v.cle)).map((v) => v.cle)
  const nbChoisies = choisies.length
  const Titre = seul ? 'h1' : 'h2'
  const enLecture = profil === null && !echecLecture

  const libelleAppliquer = () => {
    if (enLecture || echecLecture) return 'Remplir les réglages vides'
    if (nbVides === 0) return 'Aucun réglage à remplir'
    if (nbChoisies === 0) return 'Aucun réglage coché'
    return `Remplir ${nbChoisies === 1 ? 'le réglage' : `les ${nbChoisies} réglages`} ${nbChoisies === nbVides ? 'vide' : 'coché'}${nbChoisies === 1 ? '' : 's'}`
  }

  return (
    <Card ref={racine}
      className={seul ? 'cal-reglages flex flex-col gap-[18px] border-0 bg-transparent p-0 shadow-none' : 'cal-reglages mt-5 space-y-4 p-4'}
      style={seul && hauteur ? { height: hauteur } : undefined}
      data-testid="acal405-demarrage">
      {autonome === true ? (
        <nav aria-label="Fil d’Ariane" className="flex items-center gap-3 text-sm text-muted-foreground">
          <a href="/calepinage/reglages" className="text-muted-foreground no-underline hover:underline">Réglages</a>
          <span aria-hidden="true">/</span>
          <a href="/calepinage" className="text-muted-foreground no-underline hover:underline">Calepinage</a>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-foreground" aria-current="page">Démarrage rapide</span>
        </nav>
      ) : null}
      <div className={seul ? 'flex flex-col items-start gap-3 px-4 pt-3.5 sm:flex-row sm:items-end sm:justify-between sm:gap-8 sm:px-7' : ''}>
      <div className="flex flex-col gap-1.5">
        <Titre className={seul ? 'font-display text-[32px] font-bold leading-[1.15] tracking-[-0.02em]' : 'text-base font-semibold text-foreground'}>
          Démarrage rapide
        </Titre>
        <p className={seul ? 'max-w-[1010px] text-[15px] leading-[1.55] text-[color:var(--cal-texte-2)]' : 'max-w-[860px] text-xs text-muted-foreground'}>
          Les réglages encore vides peuvent recevoir une valeur publiée par un logiciel de référence,
          toujours affichée avec sa source.<br />
          Vous la remplacerez par vos propres mesures quand vous les aurez ; ce que vous avez déjà
          saisi n’est jamais écrasé.
        </p>
      </div>
      {seul ? (
        <span className="flex h-[34px] flex-none items-center gap-2 rounded-full border border-[color:var(--cal-surveiller-filet)] bg-[var(--cal-surveiller-fond)] px-3.5 text-[13px] font-medium text-[color:var(--cal-surveiller-texte)]">
          <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-[var(--cal-action)]" />valeur publiée, non mesurée
        </span>
      ) : null}
      </div>
      {erreur && (
        <p role="alert" className="text-xs text-destructive" data-testid="acal405-erreur">{erreur}</p>
      )}

      {/* Le tableau défile DANS sa carte (en-tête collé) : le titre en haut et le pied (boutons) en bas
          restent à l'écran, comme la maquette, quelle que soit la hauteur de la fenêtre. `relative` (ACAL1908) : la section
          est le bloc conteneur des citations `sr-only` (absolues) de ses lignes — sans cela le défilant de l'ERP
          (`.layout-content`, positionné) les comptait dans son propre défilement : 11 px de page qui défile à 1440 × 900. */}
      <section aria-label="Réglages proposés" aria-busy={enLecture}
        style={{ '--dr-colonnes': seul ? COLONNES_PAGE : COLONNES_CARTE, '--dr-ligne': seul ? '65px' : '60px' }}
        className={`relative overflow-auto ${seul ? `min-h-[180px] min-w-0 shrink rounded-[22px] ${OMBRE}` : 'rounded-[14px] border border-border bg-card'}`}>
        <div className="cal-dr-tableau sm:min-w-[760px]">
          <div className={`cal-dr-entete sticky top-0 z-10 grid ${COLONNES} h-[46px] items-center border-b border-border ${seul ? 'bg-[var(--cal-surface)]' : 'bg-background'} px-2 pr-5 text-xs font-semibold text-muted-foreground`}>
            <span className="text-center">Remplir</span><span>Réglage</span><span>Valeur proposée</span>
            <span>Source</span><span>État</span>
          </div>
          {enLecture ? <LignesEnLecture /> : null}
          {echecLecture ? (
            <div role="alert" className="flex flex-col items-start gap-3 px-6 py-8 text-sm" data-testid="acal405-echec-lecture">
              <span className="text-foreground">Les réglages proposés n’ont pas pu être lus.</span>
              <Button type="button" variant="outline" className="h-11 rounded-[10px]" onClick={relire}
                data-testid="acal405-reessayer">
                Réessayer
              </Button>
            </div>
          ) : null}
          {valeurs.map((v) => (
            <LigneProfil key={`${v.section}-${v.cle}`} v={v} reglages={reglages} peut={peut}
              coche={estCoche(v.cle)} onBascule={() => basculer(v.cle)} />
          ))}
          {sansSource.length > 0 && <LigneSansSource sansSource={sansSource} />}
          {sansSource.length > 0 && (
        <details className="border-t border-border px-4 py-2 text-xs" data-testid="acal405-sans-source">
          <summary className="cursor-pointer text-muted-foreground">
            {sansSource.length} réglages sans valeur publiée (à saisir par vous)
          </summary>
          <ul className="mt-1 space-y-1">
            {sansSource.map((s) => <li key={`${s.section}-${s.cle}`}>{nomSansSource(s.cle)} — {motifLisible(s.motif)}</li>)}
          </ul>
        </details>
          )}
        </div>
      </section>

      {/* ACAL1311 — « Retirer le profil » n'a pas de place dans le pied de la maquette v2 (info, « Tout saisir à la main »,
          « Remplir… ») : il est offert à part, seulement quand le profil a posé au moins une valeur à retirer. */}
      {peut && aPose ? (
        <div className="flex flex-none justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={occupe || enLecture || echecLecture}
            className="h-11 rounded-[10px] px-3 text-sm text-muted-foreground"
            data-testid="acal405-retirer"
            onClick={() => agir(
              () => calepinageApi.parametres.retirerProfilDepart(),
              (d) => `${(d.retirees || []).length} valeurs retirées`,
            )}
          >
            Retirer le profil
          </Button>
        </div>
      ) : null}

      <div data-testid="acal405-pied" className={`mt-auto flex flex-none flex-wrap items-center gap-4 ${seul ? `min-h-[76px] rounded-[var(--cal-rayon-panneau)] py-3 pl-6 pr-3 ${OMBRE}` : ''}`}>
        <span className={`flex min-w-[260px] flex-1 items-start gap-2.5 text-muted-foreground ${seul ? 'text-[13px] leading-normal' : 'text-sm leading-snug'}`}>
          <Info size={18} className="mt-0.5 flex-none" aria-hidden="true" />
          Tant qu’une valeur publiée sert, le résultat porte la mention « valeur publiée, non mesurée ».
          Tout reste modifiable dans Réglages › Calepinage.
        </span>
        <a
          href="/calepinage/reglages#calx69-section-simulation"
          className="flex h-[52px] items-center max-sm:w-full max-sm:justify-center rounded-[var(--cal-rayon-pile)] border border-[color:var(--cal-filet-fort)] bg-card px-5 text-[15px] font-semibold text-foreground no-underline hover:bg-muted"
          data-testid="acal405-saisir-main"
        >
          Tout saisir à la main
        </a>
        {peut && (
          <BoutonOr
            fleche
            disabled={occupe || enLecture || echecLecture || nbChoisies === 0}
            className="cal-bouton-or-grand px-6 max-sm:w-full max-sm:justify-center"
            data-testid="acal405-appliquer"
            onClick={() => agir(
              () => calepinageApi.parametres.appliquerProfilDepart(choisies),
              (d) => `${(d.appliquees || []).length} valeurs appliquées`,
            )}
          >
            {libelleAppliquer()}
          </BoutonOr>
        )}
        {message && (
          <p role="status" className="basis-full text-sm font-medium text-foreground" data-testid="acal405-message">{message}</p>
        )}
      </div>
    </Card>
  )
}
