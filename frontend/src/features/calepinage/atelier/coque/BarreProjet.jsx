import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useMatch } from 'react-router-dom'
import usePeutGenererDevis from '../../usePeutGenererDevis'
import { destinationManque } from '../../production/lienManque'
import useDroitMetier from '../../../sav/useDroitMetier'
import { usePointsBloquantLeDevis } from '../../commun/lecturePretAEnvoyer'
import {
  EtatDevisAJour, PHRASE_ATTENTE_SIMULATION, libelleDevisOccupe, marquerClicDevisHaut, useAttenteDiteEnHaut, usePhaseDevis,
} from '../../BoutonDevis'
import { abonnerIssuesDevis, cleVerrouDevis, lireIssueDevis } from '../contexteAtelier'
import { BoutonMarine, Icone, Segmente } from './primitives'
import useTablette from './useTablette'

/* ============================================================================
   COQUE — LE BANDEAU DU PROJET (maquette v2 Main : 56 px ; au bureau il flotte sur la carte).
   « ‹ Calepinages » · nom (16 px demi-gras) + ligne 12 px · [espace] · état
   d'enregistrement (BarreEnregistrement, forme barre du haut) · Guidé | Expert ·
   « Générer le devis » BLEU NUIT (ACAL1802 : l'or est réservé au bouton d'étape). Le niveau expert reste porté par la case
   `cal-mode-expert` (contrat des tests et des specs) que le segmenté pilote.
   Rien n'est inventé : le nom et la ligne viennent du contexte servi.
   ========================================================================== */

// R41-11 — au plus le temps que la coque attend le bouton de l'étape Documents (3 s) : au-delà, rien n'est parti.
const FENETRE_CLIC_MS = 5000
// Lot 69 — un clic du haut attend que la fiche soit lue (BoutonDevis::DevisFicheNonLue) : le bouton et un statut le disent.
const MOTIF_ATTENTE_LECTURE = 'Lecture de la fiche…'
const MODES = [{ valeur: 'guide', libelle: 'Guidé' }, { valeur: 'expert', libelle: 'Expert', titre: 'Tous les réglages, et tous les documents classés par destinataire' }]
// R26-6 — en deçà, le nom du projet ne se lit plus : la pièce suivante passe dans « Plus » (ACAL2139 : il passe à la ligne).
const TITRE_MIN_PX = 96
// R26-6 — et la phrase d'attente (deux lignes au plus, `.cal-barre-attente`) garde au moins cette largeur avant tout repli.
const ATTENTE_MIN_PX = 160
const ECART_PX = 14
const SELECTEURS_REPLIABLES = { mode: ':scope > .cal-segmente', visite: ':scope > .cal-barre-entree' }

/** R26-6 — le nombre de pièces repliées après une mesure du bandeau `el` (`n` repliées) : tant qu'il déborde, ou que le nom
    n'a plus TITRE_MIN_PX, la pièce suivante passe dans « Plus » ; la dernière repliée revient quand sa largeur (mesurée avant
    le repli) tient de nouveau. Au téléphone le bandeau passe à la ligne (`flex-wrap`, 56-coque-responsive.css) : rien n'est
    replié. Sans mise en page (largeur 0), rien ne bouge. */
function prochainRepli(el, n, repliables, largeurs) {
  if (!el.clientWidth) return n
  if (window.getComputedStyle(el).flexWrap === 'wrap') return 0
  // La place du nom : la sienne et l'espace libre qui le suit ; il n'en demande pas plus que son texte entier.
  const largeur = (sel) => el.querySelector(sel)?.getBoundingClientRect().width ?? 0
  // CALX387 — un motif au repos (devis refusé, bloqué ou figé) qui a un plancher (`min-width` de `.cal-barre-motif`, au bureau)
  // cède jusqu'à lui avant tout repli : ce qu'il peut encore céder compte comme place du nom, les boutons restent.
  const motif = el.querySelector(':scope > .cal-barre-motif')
  const plancher = motif ? parseFloat(window.getComputedStyle(motif).minWidth) || 0 : 0
  const place = largeur(':scope > .cal-projet') + largeur(':scope > .cal-barre-espace')
    + (plancher && Math.max(0, motif.getBoundingClientRect().width - plancher))
  // ACAL2139 — le nom passe à la ligne (deux lignes au plus, jamais coupé) : il réclame la moitié de sa largeur sur une ligne
  // (lue en `nowrap` le temps de la mesure), plus une marge pour la coupure, et au moins TITRE_MIN_PX.
  const t = el.querySelector('.cal-projet-titre')
  const avant = t?.style.whiteSpace ?? ''
  if (t) t.style.whiteSpace = 'nowrap'
  const naturel = t?.scrollWidth ?? 0
  if (t) t.style.whiteSpace = avant
  const besoin = Math.min(naturel, Math.max(TITRE_MIN_PX, Math.ceil(naturel / 2) + 16))
  const attente = el.querySelector(`:scope > .cal-barre-attente${plancher ? ':not(.cal-barre-motif)' : ''}`)
  const attenteSerree = attente != null && attente.getBoundingClientRect().width < ATTENTE_MIN_PX
  const deborde = el.scrollWidth > el.clientWidth + 1
  if ((deborde || place < besoin || attenteSerree) && n < repliables.length) {
    largeurs[n] = el.querySelector(SELECTEURS_REPLIABLES[repliables[n]])?.getBoundingClientRect().width ?? 0
    return n + 1
  }
  if (n > 0 && !deborde && !attenteSerree && place - besoin >= (largeurs[n - 1] ?? 0) + ECART_PX) return n - 1
  return n
}

/** R26-6 — relit le bandeau à chaque changement de taille du bandeau, du nom ou de l'espace libre ; chaque repli change le
    nom, donc relance la mesure jusqu'à l'équilibre. */
function useRepli(ref, repliables, actif) {
  const [nb, setNb] = useState(0)
  const largeurs = useRef([])
  const cle = repliables.join(' ')
  useEffect(() => {
    const el = ref.current
    if (!actif || !el || typeof ResizeObserver !== 'function') return undefined
    const liste = cle.split(' ')
    const ro = new ResizeObserver(() => setNb((n) => prochainRepli(el, Math.min(n, liste.length), liste, largeurs.current)))
    ro.observe(el)
    // Le nom et l'espace libre changent de taille dès qu'une pièce entre, sort ou change de largeur.
    el.querySelectorAll(':scope > :is(.cal-projet, .cal-barre-espace)').forEach((p) => ro.observe(p))
    return () => ro.disconnect()
  }, [ref, actif, cle])
  return Math.min(nb, repliables.length)
}

/** R26-6 — le menu « Plus » du bandeau : les pièces qui ne tiennent pas, entières et actives (aucune n'est cachée). */
function MenuPlus({ children }) {
  const ref = useRef(null)
  useEffect(() => {
    const fermer = (e) => { if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false }
    const echap = (e) => { if (e.key === 'Escape' && ref.current?.open) ref.current.open = false }
    document.addEventListener('pointerdown', fermer)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('pointerdown', fermer); document.removeEventListener('keydown', echap) }
  }, [])
  return (
    <details ref={ref} className="cal-barre-plus">
      <summary className="cal-barre-plus-bouton">Plus</summary>
      <div className="cal-barre-plus-menu">{children}</div>
    </details>
  )
}

/** Vrai au doigt (`pointer: coarse`) : l'entrée du bandeau est alors « Relevé » (puis « Montrer au client »), sinon « Montrer au client » seul. */
function useAuDoigt() {
  const lire = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && !!window.matchMedia('(pointer: coarse)')?.matches
  const [doigt, setDoigt] = useState(lire)
  useEffect(() => {
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null
    if (!mq?.addEventListener) return undefined
    const suivre = () => setDoigt(!!mq.matches)
    mq.addEventListener('change', suivre)
    return () => mq.removeEventListener('change', suivre)
  }, [])
  return doigt
}

/** ACAL1809 — l'écran de visite (au doigt) ou de présentation (à la souris) d'UN toucher depuis le bandeau : les deux
    liens n'étaient qu'au fond d'« Avancé ». Seulement sur `/calepinage/:id` (jamais en mode devis ou lead). */
function EntreeVisite({ id }) {
  const doigt = useAuDoigt()
  const releve = { vers: 'releve', testid: 'cal-barre-releve', libelle: 'Relevé', titre: 'Relevé de visite',
    picto: <><path d="M9 4h6a1 1 0 011 1v1H8V5a1 1 0 011-1z" /><path d="M8 6H6a1 1 0 00-1 1v13a1 1 0 001 1h12a1 1 0 001-1V7a1 1 0 00-1-1h-2" /><path d="M9 12h6M9 16h4" /></> }
  const client = { vers: 'client', testid: 'cal-barre-montrer-client', libelle: 'Montrer au client', titre: 'Montrer au client',
    picto: <><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 16v4" /></> }
  // ACAL2176 — au doigt, « Montrer au client » reste atteignable d'un toucher à côté de « Relevé » : même lien, même route que
  // celui d'« Avancé » (`AtelierPanneaux.jsx`), cible de 44 px (56-coque-responsive.css), nom lu par les lecteurs d'écran.
  return (doigt ? [releve, client] : [client]).map((pose) => (
    <Link key={pose.vers} to={`/calepinage/${id}/${pose.vers}`} className="cal-barre-entree" data-testid={pose.testid} title={pose.titre}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{pose.picto}</svg>
      <span className="cal-barre-entree-texte">{pose.libelle}</span>
    </Link>
  ))
}

/** ACAL1835 — tablette : « Plein écran » et « Remettre le nord » quittent la carte pour « Plus » (22 commandes au plus,
    D-ACAL-283). Le geste reste celui du bouton de la carte, masqué par la feuille (56-coque-responsive.css) : il est cliqué. */
function CommandesCarte() {
  const geste = (selecteur) => (e) => {
    document.querySelector(selecteur)?.click()
    e.currentTarget.closest('details').open = false
  }
  return (
    <div className="cal-barre-plus-carte">
      <button type="button" className="cal-barre-entree" onClick={geste('.cal-carte-plein-ecran')}>Plein écran</button>
      <button type="button" className="cal-barre-entree" onClick={geste('#rp9-compass')}>Remettre le nord</button>
      {/* Lot 90 (B22) — le geste du titre de la légende (étape Panneaux seulement, 56-coque-responsive.css). */}
      <button type="button" className="cal-barre-entree cal-barre-soleil" onClick={geste('#rp9-heatmap-toggle')}>Colorer selon l’ensoleillement</button>
    </div>
  )
}

/* L94 (W2, L93G-21) — « Générer le devis » devenait « Resynchroniser le devis » en cours de chargement et poussait Guidé | Expert de
   45 px. Le bouton garde la largeur du plus court : la suite (« le devis ») reste lue (nom accessible), elle ne se dessine plus. */
const SUITE_DU_LIBELLE = /^(Resynchroniser|Resynchronisation|Génération)( (?:le|du) devis)(.*)$/
function libelleCourt(libelle) {
  const m = SUITE_DU_LIBELLE.exec(libelle)
  return m ? <span>{m[1]}<span className="cal-libelle-suite">{m[2]}</span>{m[3]}</span> : libelle
}

/** ACAL2181 (L94) — un motif au repos : à 1280 px, sa case ne tient que son début (« Aucun panneau posé »), qui se lit entier au lieu d'être
    coupé au milieu d'un mot ; la suite reste dans l'info-bulle et pour les lecteurs d'écran (feuille 56). */
function MotifAuRepos({ texte }) {
  const [debut, ...suite] = texte.split(' : ')
  return suite.length ? <>{debut}<span className="cal-barre-motif-suite"> : {suite.join(' : ')}</span></> : texte
}

export default function BarreProjet({
  retour, titre, sousTitre = '', onEcart = null, enregistrement = null, expert = false, onExpert,
  libelleDevis = 'Générer le devis', onDevis = null, lienDevis = null, devisEnCours = false, cache = false, attenteSimulation = false, attenteLecture = false,
  // R41-8 — `{id, reference}` du brouillon lié À JOUR (serveur : `devis_lie.a_jour`), scène non modifiée ; sinon `null`.
  devisAJour = null,
  // ACAL2112 — motif servi (`devis_refus_connu`) : le devis serait refusé ; bouton désactivé, motif dit à côté.
  refusDevis = null,
  // ACAL351 S-H — la phrase du devis lié FIGÉ (« Devis accepté : lecture seule », `projet.phraseDevisFige`) ; sinon `null`.
  devisFige = null,
  // Q1 — pourquoi le dernier clic du haut n'a rien lancé (`CoqueAtelier::cliquerBoutonDevisQuandPret`) ; `null` sinon.
  motifClic = null,
}) {
  const calepinageId = useMatch('/calepinage/:id')?.params.id ?? null
  // D-ACAL-106 — le Technicien relève et ne chiffre pas : sans `calepinage_gerer` (garde de `generer-devis`), « Générer le devis » n'est pas proposé (le serveur reste l'autorité).
  const peutDevis = usePeutGenererDevis()
  // R41-10 — occupé du clic au 201 ou à l'échec final : pendant la simulation aussi (la relance n'est pas un clic).
  // R41-11 — et DÈS le clic : la coque peut attendre jusqu'à 3 s que le bouton de l'étape Documents soit monté avant de le
  // cliquer (`clicEnAttente`, rendu au plus tard après FENETRE_CLIC_MS si rien n'est parti), puis la phase du geste
  // (`usePhaseDevis` : enregistrement préalable, puis envoi) tient le bouton jusqu'au 201 ou à l'échec final.
  const phase = usePhaseDevis()
  const [clicEnAttente, setClicEnAttente] = useState(false)
  const gesteParti = devisEnCours || attenteSimulation || phase != null
  if (clicEnAttente && gesteParti) setClicEnAttente(false) // ajustement pendant le rendu : le geste a pris le relais
  useEffect(() => {
    if (!clicEnAttente) return undefined
    const minuterie = setTimeout(() => setClicEnAttente(false), FENETRE_CLIC_MS)
    return () => clearTimeout(minuterie)
  }, [clicEnAttente])
  const occupe = gesteParti || clicEnAttente || attenteLecture
  // ACAL2078 — le libellé du bouton AU REPOS fait foi pour tout le geste : après le 201 le devis est lié, `libelleDevis` passe à
  // « Resynchroniser » alors que le geste lancé était une génération (le bas dit encore « Génération du devis… »).
  const [libelleAuRepos, setLibelleAuRepos] = useState(libelleDevis)
  if (!occupe && libelleAuRepos !== libelleDevis) setLibelleAuRepos(libelleDevis)
  const cliquer = () => { if (occupe) return; setClicEnAttente(true); marquerClicDevisHaut(); onDevis() }
  // R41-13 — le MÊME libellé que le bouton du bas pour le même état (`libelleDevisOccupe`, partagé).
  // Le clic du haut précède la publication du bas : la première phase du geste est l'enregistrement.
  const libelleOccupe = attenteLecture && !gesteParti ? MOTIF_ATTENTE_LECTURE
    : libelleDevisOccupe(phase ?? (clicEnAttente ? 'enregistrement' : null),
      { attente: attenteSimulation, resynchro: libelleAuRepos === 'Resynchroniser le devis' })
  const attenteDiteEnHaut = useAttenteDiteEnHaut()
  // Lot 69 (parcours-suite) — la règle du bouton du pied (BoutonDevis, `bloqueAvant`) : un point que « Prêt à envoyer ? » sert
  // BLOQUANT refuserait le devis (409) ; sans droit de dérogation (`calepinage_approuver`, le droit que le serveur sert en
  // `permissions.peut_deroger`), le bouton du haut se désactive et dit le même motif court. Lecture absente ou périmée : rien.
  const peutDeroger = useDroitMetier('calepinage_approuver')
  const bloquants = usePointsBloquantLeDevis(calepinageId)
  // Q1 — la raison se lit aussi pour qui peut déroger (son bouton reste actif) ; le nom du point mène à son réglage.
  const bloque = bloquants?.length > 0
    ? { noms: [...new Set(bloquants.map((p) => p.libelle).filter(Boolean))].join(', ') || 'un point à régler',
      lien: bloquants[0].cible?.onglet ? destinationManque(calepinageId, { cible: bloquants[0].cible }) : null } : null
  const phraseBloque = bloque && `Devis bloqué : ${bloque.noms}.`
  // L94 (Y1, ACAL1286) — entier dans le bandeau : le premier point et combien d'autres ; la liste complète est dans l'info-bulle.
  const autres = new Set(bloquants?.map((p) => p.libelle).filter(Boolean)).size - 1
  const nomsCourts = autres > 0 ? `${bloquants.find((p) => p.libelle).libelle} et ${autres} autre${autres > 1 ? 's' : ''}` : bloque?.noms
  // L93 — le bouton de l'étape (Documents), monté et désactivé : celui-ci l'est aussi, avec la même raison.
  const verrou = useSyncExternalStore(abonnerIssuesDevis, () => lireIssueDevis(cleVerrouDevis(calepinageId)))
  const motifBloque = peutDeroger ? verrou?.motif ?? null : phraseBloque
  // R26-6 — ce qui ne tient pas passe dans « Plus », dans cet ordre : Guidé | Expert, puis l'entrée de visite (ACAL1809 : elle
  // reste à un toucher tant qu'elle tient). Le titre, le retour, l'enregistrement et le devis restent toujours dans le bandeau.
  const refBandeau = useRef(null)
  const repliables = calepinageId ? ['mode', 'visite'] : ['mode']
  // P89-9 — sur tablette, l'entrée de visite est toujours dans « Plus ».
  const tablette = useTablette()
  // Lot 91 (P1, D-ACAL-233) — Guidé | Expert reste dans le bandeau, comme sur Tablette.dc.html ; il ne passe dans « Plus » que faute de place.
  const mesures = tablette ? ['mode'] : repliables
  const nbReplies = useRepli(refBandeau, mesures, !cache)
  const replie = new Set(mesures.slice(0, nbReplies))
  if (tablette && calepinageId) replie.add('visite')
  const entree = () => calepinageId && <EntreeVisite id={calepinageId} />
  const segmente = () => (
    <Segmente libelle="Mode" options={MODES} valeur={expert ? 'expert' : 'guide'} onChange={(v) => onExpert(v === 'expert')} />
  )
  return (
    <header ref={refBandeau} className="cal-barre-projet" data-testid="cal-barre-projet" hidden={cache || undefined}
      data-replie={replie.size || undefined}>
      {/* « ‹ Calepinages » referme l'atelier comme le geste qui l'a ouvert (`retour.onClick`, qui
          confirme d'abord une conception non enregistrée) ; à défaut, un lien vers la liste. */}
      {retour.onClick ? (
        <button type="button" onClick={retour.onClick} className="cal-retour" title={`Retour aux ${retour.libelle.toLowerCase()}`} data-testid="cal-retour-liste">
          <Icone nom="retour" taille={18} epaisseur={2} />
          <span className="cal-retour-texte">{retour.libelle}</span>
        </button>
      ) : (
        <Link to={retour.to} className="cal-retour" title={`Retour aux ${retour.libelle.toLowerCase()}`} data-testid="cal-retour-liste">
          <Icone nom="retour" taille={18} epaisseur={2} />
          <span className="cal-retour-texte">{retour.libelle}</span>
        </Link>
      )}
      <h1 className="cal-projet">
        <span className="cal-projet-titre" data-testid="cal-projet-titre" title={titre || undefined}>{titre}</span>
        {/* ACAL2139 — à 820 px le sous-titre est coupé (« … ») : son texte entier reste lu en info-bulle. */}
        {sousTitre && !onEcart && <span className="cal-projet-sous-titre" data-testid="cal-projet-sous-titre" title={sousTitre}>{sousTitre}</span>}
        {/* Lot 90 (B69) — la pose et le devis lié n'ont pas le même nombre de panneaux : la ligne le dit ET mène au geste. */}
        {sousTitre && onEcart && (
          <button type="button" className="cal-projet-sous-titre cal-projet-ecart" data-testid="cal-projet-sous-titre" onClick={onEcart.onClick}
            title={`${sousTitre}. ${onEcart.geste}`} aria-label={`${sousTitre}. ${onEcart.geste}`}>{sousTitre}</button>
        )}
      </h1>
      <span className="cal-barre-espace" aria-hidden="true" />
      {/* ACAL2181 puis L94 (W3) — le motif au repos se pose dans l'espace libre, à GAUCHE de tous les boutons : ni « Montrer au client »,
          ni « Enregistrer », ni Guidé | Expert ne bougent quand il arrive (au téléphone, sa ligne reste sous le bouton : `order`, feuille 56). */}
      {/* ACAL351 S-H — devis lié figé : DIT ici, en clair, à la place du bouton principal (aucun contrôle de plus). */}
      {devisFige && <p className="cal-barre-attente cal-barre-motif" title={devisFige}><MotifAuRepos texte={devisFige} /></p>}
      {onDevis && peutDevis && refusDevis && !occupe && !devisAJour && (
        <p className="cal-barre-attente cal-barre-motif" role="status" title={refusDevis} data-testid="cal-devis-refus-connu-haut"><MotifAuRepos texte={refusDevis} /></p>
      )}
      {onDevis && peutDevis && phraseBloque && !refusDevis && !occupe && !devisAJour && (
        <p className="cal-barre-attente cal-barre-motif" role="status" title={phraseBloque} data-testid="cal-devis-bloque-avant-haut">
          {/* L93K (ACAL1835, ACAL1312) — tablette : deux mots, un texte ; le lien vers le réglage est dans « Plus » (22 commandes au plus). */}
          {tablette && bloque.lien ? <strong>Devis bloqué</strong>
            /* L94 (Y1, ACAL1286) — bureau guidé : un texte. L'étape à régler est déjà dans le rail (« N à régler ») ; un lien de plus portait
               l'écran à 36 commandes pour 35. En Expert il reste. */
            : <>Devis bloqué : {expert && bloque.lien ? <Link {...bloque.lien} className="font-semibold underline">{nomsCourts}</Link> : <strong>{nomsCourts}</strong>}.</>}
        </p>
      )}
      {onDevis && peutDevis && (motifClic || verrou?.motif) && !phraseBloque && !refusDevis && !occupe && (
        <p className="cal-barre-attente cal-barre-motif" role={motifClic ? 'alert' : 'status'} title={motifClic || verrou.motif}>{motifClic || <MotifAuRepos texte={verrou.motif} />}</p>
      )}
      {/* Maquette v2 (Main.dc.html) : l'entrée « Relevé / Montrer au client » n'y est pas dessinée ; posée à GAUCHE de l'enregistrement,
          elle ne pousse plus le segmenté Guidé / Expert (1125 px à 1440 px de large) ni « Générer le devis » vers la gauche. */}
      {!replie.has('visite') && entree()}
      {enregistrement}
      {/* Miroir du segmenté (contrat `cal-mode-expert` des tests) : hors du parcours clavier et sans boîte (le
          segmenté est LE contrôle ; un seul arrêt de tabulation, un seul contrôle compté à l'écran). */}
      <label className="sr-only cal-case-expert" aria-hidden="true">
        <input type="checkbox" data-testid="cal-mode-expert" checked={expert} tabIndex={-1}
          onChange={(e) => onExpert(e.target.checked)} />
        Mode expert
      </label>
      {!replie.has('mode') && segmente()}
      {(replie.size > 0 || tablette) && (
        <MenuPlus>
          {replie.has('mode') && segmente()}
          {replie.has('visite') && entree()}
          {tablette && <CommandesCarte />}
          {tablette && bloque?.lien && <Link {...bloque.lien} className="cal-barre-entree" title={phraseBloque}>{`À régler : ${nomsCourts}`}</Link>}
        </MenuPlus>
      )}
      {/* R41-10 — la phrase d'attente DANS le bandeau (plus une bulle posée sur l'étape), ne se lit ici que si l'attente vient
          de CE bouton (le bas se tait alors). R41-12 — posée JUSTE AVANT le bouton cliqué (elle était à ~486 px, contre
          l'espace libre) ; c'est elle qui rétrécit la première (CSS `.cal-barre-attente`), jamais le titre du projet. */}
      {onDevis && peutDevis && attenteSimulation && attenteDiteEnHaut && (
        <p className="cal-barre-attente" role="status" data-testid="cal-devis-attente-simulation-haut" title={PHRASE_ATTENTE_SIMULATION}>
          {PHRASE_ATTENTE_SIMULATION}
        </p>
      )}
      {onDevis && peutDevis && attenteLecture && !gesteParti && (
        <p className="cal-barre-attente" role="status" data-testid="cal-devis-attente-lecture-haut">{MOTIF_ATTENTE_LECTURE}</p>
      )}
      {/* R41-8 — le devis lié porte déjà la pose enregistrée : l'ÉTAT se dit (référence, « Ouvrir le devis ») ; « Resynchroniser
          le devis » reste à portée, en lien discret (jamais le bouton marine qui invite à agir). Pendant le geste : le bouton d'avant. */}
      {onDevis && peutDevis && devisAJour && !occupe ? (
        // R41-23 — le même rendu que le bas (BoutonDevis::EtatDevisAJour) : les deux bandes disent la même chose.
        <EtatDevisAJour devis={devisAJour} onResynchroniser={cliquer} suffixe="-haut" gabarit="Générer le devis"
          calepinageId={calepinageId} />
      ) : onDevis && peutDevis && (
        <BoutonMarine onClick={cliquer} className="cal-bouton-devis"
          data-testid="cal-generer-devis-haut" disabled={occupe || refusDevis != null || motifBloque != null || verrou != null}
          title={occupe ? undefined : refusDevis || motifBloque || (SUITE_DU_LIBELLE.test(libelleDevis) ? libelleDevis : undefined)}
          aria-busy={occupe || undefined}>
          {libelleCourt(occupe ? libelleOccupe : libelleDevis)}
        </BoutonMarine>
      )}
      {/* Lot 69 — lead agricole : à la place du bouton, le renvoi vers le devis agricole (décidé par `LienDevisAgricole`). */}
      {lienDevis}
    </header>
  )
}
