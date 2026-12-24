import { cloneElement, useEffect, useId, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import calepinageApi from '../../api/calepinageApi'
import useResource from '../../hooks/useResource'
import { renderTrustedSvg } from '../../lib/trustedSvg'
import { Button, Card, Dialog, DialogContent, DialogTitle, Input, Label } from '../../ui'
import RetourAtelier from './atelier/RetourAtelier'
import { motifFermeture } from './conflitEcriture'
import { telechargerBlob } from './exportImage'
import { estPanneReseau } from './brouillon'
import { toastSuccess } from '../../lib/toast'
import { PAS_RETROUVE, phraseSansReponse, RETROUVE, sansRefus } from './electrique/ecritureElectrique'
import {
  CIBLE_DU_BLOC, corpsEdition, couperTexte, echelleAjustee, echelleDeDepart, exporterSchemaPng, exporterSchemaSvg, motifDuRefusDxf, motifDuRefusPdf, nomFichierSchema,
} from './SchemaUnifilairePanel.helpers'
import EtatEcranAtelier from './atelier/EtatEcranAtelier'
import { OPTIONS_TELECHARGEMENT } from './documents/telechargement'
import CroquisSchemaGrise from './CroquisSchemaGrise'

/* ACAL44 — le motif d'un bouton d'écriture en lecture seule (devis lié figé). */

/* Le titre suit le motif servi : « aucun onduleur désigné » n'est pas une fiche incomplète. */
const SANS_ONDULEUR = /aucun onduleur désigné/i
const titreManquantes = (lignes) => (lignes.some((l) => SANS_ONDULEUR.test(l)) ? 'Onduleur à désigner' : 'Fiche technique incomplète')

/* Lot 22 (reprise 5ba094734) — « rien à dessiner » (aucun panneau posé, ou panneaux posés sans chaîne calculée) est
   servi dans `bloquants`, mais rien n'y est non conforme : le titre dit que le schéma n'est pas encore là. Même
   mécanique que « Onduleur à désigner » : le titre suit le motif servi, la phrase reste mot pour mot. */
const SANS_PANNEAU = /aucun panneau n['’]est posé/i
const SANS_DESSIN = /aucun panneau n['’]est posé|chaînes de ce calepinage ne sont pas calculées/i
const titreBloquants = (lignes) => (lignes.some((l) => SANS_DESSIN.test(l)) ? 'Schéma pas encore disponible' : 'Conception non conforme')

const LISTES = [
  { cle: 'manquantes', titre: titreManquantes },
  { cle: 'bloquants', titre: titreBloquants },
]

/* `onPoserPanneaux` : fourni par l'étape Schéma de l'atelier (qui sait ouvrir l'étape Panneaux) ; la page autonome
   n'en a pas et n'affiche aucun lien. */
export function MotifsSchema({ donnees, onPoserPanneaux = null, ferme = false }) {
  const blocs = LISTES
    .map(({ cle, titre }) => {
      const lignes = donnees?.[cle] || []
      return { titre: typeof titre === 'function' ? titre(lignes) : titre, cle, lignes }
    })
    .filter((bloc) => bloc.lignes.length > 0)
  if (!blocs.length) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="cal195-sans-motif">
        Aucun schéma pour cette conception.
      </p>
    )
  }
  const croquis = blocs.some((bloc) => bloc.cle === 'manquantes') // ACAL1028 — fiche incomplète seulement
  return (<>
    {croquis ? <CroquisSchemaGrise /> : null}
    {blocs.map((bloc) => (
    <div key={bloc.cle} className="flex flex-col gap-1" data-testid={`cal195-${bloc.cle}`}>
      <div className="flex items-center gap-2 text-sm font-medium">
        <AlertCircle size={15} aria-hidden="true" />
        {bloc.titre}
      </div>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {/* FERMETURE (R5-4) — dossier fermé : le constat, sans la consigne du serveur. */}
        {bloc.lignes.map((ligne) => <li key={ligne}>{ferme && SANS_PANNEAU.test(ligne) ? 'Aucun panneau n’est posé.' : ligne}</li>)}
      </ul>
      {!ferme && onPoserPanneaux && bloc.lignes.some((l) => SANS_PANNEAU.test(l)) ? (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={onPoserPanneaux}>
          Aller à l’étape Panneaux
        </Button>
      ) : null}
    </div>
    ))}
  </>)
}

/* ACAL1301 — LA PLANCHE DU SOUS-ÉCRAN « SCHÉMA » (maquette `Schema.dc.html`) : le MÊME SVG serveur,
   au centre, dans une carte qui le cadre ENTIER (`viewBox` gardé : rien n'est coupé), avec zoom ± et
   déplacement (glisser, ou flèches au clavier). `actions` : nœud posé à gauche du zoom (le retour au
   raccordement) ; `note` : la phrase servie sous le dessin ; sans SVG, `children` (les motifs). */
const ZOOM_MIN = 0.5
const ZOOM_MAX = 4
const PAS_ZOOM = 1.25
const PAS_CLAVIER = 40
const SANS_DECALAGE = { x: 0, y: 0 }

/* F3 (tour 2) — `dessin` : un nœud React (le schéma EN BLOCS, à l'échelle 1) posé à la place du SVG
   servi ; même zoom, même déplacement. Un glisser ne commence qu'au-delà de 4 px : un clic sur un
   bloc reste un clic (et un glisser n'en déclenche aucun). */
const SEUIL_GLISSER = 4

export function PlancheSchema({ balisage, dessin = null, largeurDessin = null, hauteurDessin = null, actions = null, note = null, children = null }) {
  // S2 (tablette) — `largeurDessin` : la largeur du schéma en blocs ; l'échelle de DÉPART le fait tenir en entier dans
  // le cadre mesuré (jamais coupé). Le zoom de l'utilisateur prend ensuite la main.
  const [ajuste, setAjuste] = useState(1)
  // P90-3 — zoom et déplacement sont tenus PAR VUE : dézoomer les blocs ne rétrécit pas le schéma détaillé.
  const mode = dessin ? 'blocs' : 'detaille'
  const [vues, setVues] = useState({})
  const { zoom: zoomUtilisateur = null, decalage = SANS_DECALAGE } = vues[mode] ?? {}
  const regler = (change) => setVues((v) => ({ ...v, [mode]: { ...v[mode], ...change(v[mode] ?? {}) } }))
  const setDecalage = (d) => regler(() => ({ decalage: d }))
  const vue = useRef(null)
  const glisse = useRef(null)
  const aGlisse = useRef(false)
  // `ajuste` = l'échelle qui fait tenir TOUT le dessin ; le départ ne descend jamais sous le plancher lisible
  // (téléphone) : le dessin déborde alors, calé sur son bord gauche (là où sont les chaînes), et se déplace au doigt
  // ou aux flèches. Le dézoom, lui, va jusqu'à l'échelle qui fait tout tenir.
  const mesure = Boolean(dessin) && Boolean(largeurDessin)
  const base = mesure ? echelleDeDepart(ajuste) : 1
  const deborde = mesure && base > ajuste + 1e-9
  const echelle = zoomUtilisateur ?? base
  const zoomMin = Math.min(ZOOM_MIN, mesure ? ajuste : 1)
  const mesurable = Boolean(dessin) && Boolean(largeurDessin)
  useEffect(() => {
    const noeud = vue.current
    if (!noeud || !mesurable) return undefined
    const mesurer = () => setAjuste(echelleAjustee(noeud.clientWidth, largeurDessin, noeud.clientHeight, hauteurDessin))
    mesurer()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observateur = new ResizeObserver(mesurer)
    observateur.observe(noeud)
    return () => observateur.disconnect()
  }, [mesurable, largeurDessin, hauteurDessin])
  const zoomer = (facteur) => {
    let suivante = Math.min(ZOOM_MAX, Math.max(zoomMin, echelle * facteur))
    // P90-2 — le dézoom s'arrête une fois sur l'échelle qui fait tout tenir : sans ce cran, elle restait hors d'atteinte.
    if (mesure && facteur < 1 && echelle > ajuste + 1e-9 && suivante < ajuste) suivante = ajuste
    regler(() => ({ zoom: suivante, ...(Math.abs(suivante - base) < 1e-9 ? { decalage: SANS_DECALAGE } : null) }))
  }
  const ajuster = () => regler(() => ({ zoom: null, decalage: SANS_DECALAGE }))
  const deplacer = (dx, dy) => regler((v) => {
    const d = v.decalage ?? SANS_DECALAGE
    return { decalage: { x: d.x + dx, y: d.y + dy } }
  })
  const auClavier = (e) => {
    const pas = { ArrowLeft: [PAS_CLAVIER, 0], ArrowRight: [-PAS_CLAVIER, 0], ArrowUp: [0, PAS_CLAVIER], ArrowDown: [0, -PAS_CLAVIER] }[e.key]
    if (pas) { e.preventDefault(); deplacer(...pas) } else if (e.key === '+' || e.key === '=') zoomer(PAS_ZOOM)
    else if (e.key === '-') zoomer(1 / PAS_ZOOM)
  }
  return (
    <section className="csch-planche" aria-labelledby="csch-titre">
      <div className="csch-tete">
        <div className="csch-titres">
          <h2 id="csch-titre">Schéma électrique</h2>
          <span>Des panneaux jusqu’au réseau · sans échelle</span>
        </div>
        <div className="csch-outils">
          {actions}
          {(dessin || balisage) && (
            <div role="group" aria-label="Zoom du schéma" className="csch-zoom">
              <button type="button" aria-label="Zoomer" onClick={() => zoomer(PAS_ZOOM)} disabled={echelle >= ZOOM_MAX}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
              <button type="button" aria-label="Dézoomer" onClick={() => zoomer(1 / PAS_ZOOM)} disabled={echelle <= zoomMin}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
              </button>
              <button type="button" className="csch-ajuster" onClick={ajuster}>Ajuster</button>
            </div>
          )}
        </div>
      </div>
      {(dessin || balisage)
        ? (
          <div className="csch-vue" ref={vue} tabIndex={0} role={dessin ? 'group' : 'img'}
            aria-label={dessin ? 'Schéma en blocs : glisser ou utiliser les flèches pour le déplacer'
              : 'Schéma unifilaire : glisser ou utiliser les flèches pour le déplacer'}
            style={mesure && hauteurDessin ? { '--csch-h-dessin': `${Math.ceil(hauteurDessin * base)}px` } : undefined}
            data-testid="csch-vue" data-echelle={echelle} data-vue={dessin ? 'blocs' : 'detaille'} onKeyDown={auClavier}
            onPointerDown={(e) => {
              aGlisse.current = false
              glisse.current = { x: e.clientX - decalage.x, y: e.clientY - decalage.y, sx: e.clientX, sy: e.clientY, pointeur: e.pointerId }
            }}
            onPointerMove={(e) => {
              const g = glisse.current
              if (!g) return
              if (!aGlisse.current) {
                if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < SEUIL_GLISSER) return
                aGlisse.current = true
                e.currentTarget.setPointerCapture?.(g.pointeur)
              }
              setDecalage({ x: e.clientX - g.x, y: e.clientY - g.y })
            }}
            onClickCapture={(e) => { if (aGlisse.current) { e.stopPropagation(); e.preventDefault() } }}
            onPointerUp={() => { glisse.current = null }} onPointerCancel={() => { glisse.current = null }}>
            {dessin
              ? (
                <div className="csch-dessin csch-dessin-blocs" data-testid="csch-blocs"
                  style={{
                    // P90-10 — la boîte ne fait que se déplacer : l'échelle est portée par la TAILLE du SVG (même `viewBox`),
                    // sinon Chromium peut garder le texte mis en page à l'échelle 1 sous un `scale()` posé après coup.
                    transform: `translate(${decalage.x}px, ${decalage.y}px)`,
                    ...(largeurDessin ? { width: largeurDessin * echelle, marginLeft: deborde ? 0 : -(largeurDessin * echelle) / 2 } : null),
                    ...(deborde ? { left: 0, transformOrigin: 'top left' } : null),
                  }}>
                  {cloneElement(dessin, { echelle })}
                </div>
              )
              : (
                <div className="csch-dessin" data-testid="csch-svg"
                  style={{ transform: `translate(${decalage.x}px, ${decalage.y}px) scale(${echelle})` }}
                  /* Le SVG du serveur, passé par `renderTrustedSvg` (VX120) comme dans le panneau. */
                  dangerouslySetInnerHTML={balisage} />
              )}
          </div>
        )
        : <div className="csch-motifs">{children}</div>}
      {deborde && (
        <p className="csch-deborde" data-testid="csch-deborde">
          Le schéma ne tient pas en entier à une taille lisible : faites-le glisser pour voir la suite.
        </p>
      )}
      {note && (
        <p className="csch-note">
          {/* ACAL1831 (lot 41) — la coche verte du pied de planche (`Schema.dc.html` l. 198). */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
            strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>
          {note}
        </p>
      )}
    </section>
  )
}

/* F3 — les pictogrammes des organes (tracés de la maquette `Schema.dc.html`, 24 × 24). */
const PICTOS = {
  parafoudre: <><rect x="6" y="3" width="12" height="14" rx="1" /><path d="M13 6l-3 4h4l-3 4M12 17v4M8 21h8" /></>,
  sectionneur: <><path d="M3 12h6M15 12h6M9 12l6-5" /><circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" /></>,
  disjoncteur: <><path d="M12 2v6M12 16v6M12 8l5 6" /><path d="M9 10h-3M9 13h-3" /></>,
  fusible: <><rect x="4" y="9" width="16" height="6" rx="1" /><path d="M2 12h2M20 12h2M7 12h10" /></>,
}

/** Un élément cliquable du schéma : ouvre la section où SA valeur se règle (clavier : Entrée / Espace). */
function Element({ cible, libelle, onOuvrir, children, testId }) {
  if (!onOuvrir) return <g aria-label={libelle} data-testid={testId}>{children}</g>
  const ouvrir = () => onOuvrir(cible)
  return (
    <g role="button" tabIndex={0} aria-label={libelle} className="csch-element" data-testid={testId}
      onClick={ouvrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrir() } }}>
      {children}
    </g>
  )
}

/* Lot 43 — une étiquette de câble de la maquette (`Schema.dc.html` l. 126-130) : la tête en 600 (« entrée 1 », « 6 mm² »),
   la suite après « · » et toute ligne suivante (la longueur) en 500 couleur texte-2. Seuls les textes servis s'écrivent. */
function EtiquetteCable({ x, y, lignes }) {
  return lignes.map((t, i) => {
    if (i > 0) return <text key={`${i}-${t}`} x={x} y={y + i * 16} className="csch-t12 csch-etiquette csch-etiquette-suite">{t}</text>
    const coupe = t.indexOf(' · ')
    return (
      <text key={`${i}-${t}`} x={x} y={y} className="csch-t12 csch-gras csch-etiquette">
        {coupe < 0 ? t : t.slice(0, coupe)}
        {coupe >= 0 && <tspan className="csch-etiquette-suite">{t.slice(coupe)}</tspan>}
      </text>
    )
  })
}

/* Largeur du signe « = » / « ~ » et de son écart avant le libellé de bande (12 px Archivo 700 : 8 px + 6 px). */
const LARGEUR_SIGNE = 14

function Lignes({ x, y, lignes, pas, className, ancre = 'start' }) {
  return lignes.map((t, i) => <text key={`${i}-${t}`} x={x} y={y + i * pas} className={className} textAnchor={ancre}>{t}</text>)
}

function Coffret({ titre, boite, onOuvrir, cleCible }) {
  const { x, y, l, h, organes = [], detail = null } = boite
  const contenu = organes.length ? organes.map((o) => o.nom.toLowerCase()).join(' et ') : (detail ?? []).join(' ')
  return (
    <Element cible={cleCible} libelle={contenu ? `${titre} : ${contenu}` : titre} onOuvrir={onOuvrir}
      testId={`csch-bloc-${boite.cle ?? 'coffret_dc'}`}>
      <rect x={x} y={y} width={l} height={h} rx="16" className="csch-boite" />
      <text x={x + 12} y={y + 28} className="csch-t14 csch-titre-boite">{titre}</text>
      {detail && <Lignes x={x + 12} y={y + 50} lignes={detail} pas={16} className="csch-t12 csch-attenue" />}
      {organes.map((o, i) => {
        const oy = y + 42 + i * 66
        // lot22 (R76 D1) — un nom plus long que la place (« Coupure d'urgence DC (arrêt rapide) ») se coupe en deux lignes DANS
        // la boîte de l'organe (il en sortait et passait sous l'étiquette « entrée 1 ») ; la ligne de détail descend d'autant,
        // et ne garde qu'une ligne quand le nom en prend deux : tout tient dans les 56 px de la boîte.
        const nom = couperTexte(o.nom, 17, 2)
        const decal = (nom.length - 1) * 14
        return (
          <g key={o.clef}>
            <rect x={x + 12} y={oy} width={l - 24} height="56" rx="11" className="csch-organe" />
            <g transform={`translate(${x + 20} ${oy + 16})`} className="csch-picto">{PICTOS[o.picto]}</g>
            <text x={x + 54} y={oy + 20} className="csch-t14">
              {nom.map((ligne, k) => (
                <tspan key={k} x={x + 54} dy={k === 0 ? 0 : 14}>{k < nom.length - 1 ? `${ligne} ` : ligne}</tspan>
              ))}
            </text>
            <Lignes x={x + 54} y={oy + 36 + decal} lignes={couperTexte(o.detail, 19, nom.length > 1 ? 1 : 2)} pas={14} className="csch-t12 csch-attenue" />
          </g>
        )
      })}
    </Element>
  )
}

function Onduleur({ o, onOuvrir }) {
  const lignes = [...o.designation, ...(o.entrees ? [o.entrees] : [])]
  // Pile verticale centrée : pictogramme 64, « Onduleur » 15, puissance 30 (`Schema.dc.html` l. 162-165), lignes 12, pastille 26.
  const total = 88 + (o.puissance ? 38 : 0) + 22 + Math.max(0, lignes.length - 1) * 16 + 10 + 26
  const icone = o.y + Math.max(16, (o.h - total) / 2)
  const cx = o.x + o.l / 2
  const titre = icone + 88
  const puissance = o.puissance ? titre + 38 : null
  // Le chiffre servi en grand, son unité « kW » à part (500 14 px, texte-2) : le texte lu reste « 10 kW ».
  const [, chiffre, unite] = /^(.*?)( kW)?$/.exec(o.puissance ?? '')
  const designation = (puissance ?? titre) + 22
  const pilule = designation + Math.max(0, lignes.length - 1) * 16 + 10
  return (
    <Element cible={CIBLE_DU_BLOC.onduleur} onOuvrir={onOuvrir} testId="csch-bloc-onduleur"
      libelle={['Onduleur', o.puissance, ...o.designation, o.entrees].filter(Boolean).join(', ')}>
      <rect x={o.x} y={o.y} width={o.l} height={o.h} rx="18" className="csch-boite csch-boite-onduleur" />
      <g transform={`translate(${cx - 32} ${icone})`} className="csch-picto csch-picto-fin">
        <rect x="4" y="4" width="56" height="56" rx="4" /><path d="M8 56L56 8" /><path d="M14 18h16M14 24h16" /><path d="M36 46c3-5 6-5 9 0s6 5 9 0" />
      </g>
      <text x={cx} y={titre} textAnchor="middle" className="csch-t16 csch-onduleur-titre">Onduleur</text>
      {puissance !== null && (
        <text x={cx} y={puissance} textAnchor="middle" className="csch-t20 csch-onduleur-puissance">
          {chiffre}{unite && <tspan className="csch-onduleur-unite">{unite}</tspan>}
        </text>
      )}
      <Lignes x={cx} y={designation} lignes={lignes} pas={16} className="csch-t12 csch-attenue" ancre="middle" />
      <rect x={cx - 64} y={pilule} width="128" height="26" rx="13" className="csch-pilule" />
      <text x={cx} y={pilule + 17} textAnchor="middle" className="csch-t12 csch-pilule-texte">continu → alternatif</text>
    </Element>
  )
}

/* LOT 6 — la batterie : une carte du même langage que les autres, reliée à l'onduleur par une liaison NEUTRE à
   double flèche (charge / décharge). Seules les lignes servies existent (`plan.batterie.lignes`) : aucune valeur
   absente n'est remplacée. Aucune protection : le serveur n'en calcule aucune. */
function Batterie({ b, onOuvrir, idFleche }) {
  const lib = ['Batterie', ...b.lignes].join(', ')
  return (
    <>
      <polyline points={b.lien.map((p) => p.join(',')).join(' ')} className="csch-liaison csch-liaison-batterie"
        markerStart={`url(#${idFleche})`} markerEnd={`url(#${idFleche})`} data-testid="csch-lien-batterie" />
      <Element cible={CIBLE_DU_BLOC.batterie} onOuvrir={onOuvrir} testId="csch-bloc-batterie" libelle={lib}>
        <rect x={b.x} y={b.y} width={b.l} height={b.h} rx="16" className="csch-boite" />
        <g transform={`translate(${b.x + 12} ${b.y + 10})`} className="csch-picto">
          <rect x="1" y="4" width="20" height="11" rx="2" /><path d="M23 7v5M5 8v3M9 8v3M13 8v3" />
        </g>
        <text x={b.x + 44} y={b.y + 24} className="csch-t14">Batterie</text>
        <Lignes x={b.x + 12} y={b.y + 52} lignes={b.lignes} pas={16} className="csch-t12 csch-attenue" />
      </Element>
    </>
  )
}

/* Côté réseau pas encore servi : la boîte en creux (pointillés), son nom, « à calculer » — aucune valeur. */
function BlocACalculer({ b }) {
  const cx = b.x + b.l / 2
  const titre = b.titre ?? []
  const total = titre.length * 17 + 18
  const y0 = b.y + (b.h - total) / 2
  return (
    <g data-testid={`csch-bloc-${b.cle}`} data-a-calculer="true"
      aria-label={`${titre.join(' ')} : à calculer`}>
      <rect x={b.x} y={b.y} width={b.l} height={b.h} rx="16" className="csch-boite csch-boite-creux" />
      <Lignes x={cx} y={y0 + 14} lignes={titre} pas={17} className="csch-t14 csch-attenue" ancre="middle" />
      <text x={cx} y={y0 + titre.length * 17 + 14} textAnchor="middle" className="csch-t12 csch-attenue">à calculer</text>
    </g>
  )
}

function BlocAc({ b, onOuvrir }) {
  if (b.aCalculer) return <BlocACalculer b={b} />
  const cx = b.x + b.l / 2
  if (b.cle === 'coffret_ac') return <Coffret titre="Coffret côté réseau" boite={b} onOuvrir={onOuvrir} cleCible={CIBLE_DU_BLOC.coffret} />
  const titre = b.titre ?? []
  const detail = b.detail ?? []
  const icone = b.cle === 'tgbt' || b.aConfirmer ? 0 : 40
  const total = icone + (icone ? 6 : 0) + titre.length * 17 + detail.length * 16
  const y0 = b.y + (b.h - total) / 2
  return (
    <Element cible={CIBLE_DU_BLOC.reseau} onOuvrir={onOuvrir} testId={`csch-bloc-${b.cle}`}
      libelle={[...titre, ...detail].join(' ')}>
      <rect x={b.x} y={b.y} width={b.l} height={b.h} rx="16" className="csch-boite" />
      {b.cle === 'compteur' && (
        <g transform={`translate(${cx - 18} ${y0 + 2})`} className="csch-picto csch-picto-fin">
          <circle cx="18" cy="18" r="15" /><path d="M11 21l3-6 3 6M20 15v6M20 18h5" />
        </g>
      )}
      {b.cle === 'reseau' && (
        <g transform={`translate(${cx - 18} ${y0})`} className="csch-picto csch-picto-fin">
          <path d="M18 2L8 38M18 2l10 36M6 12h24M9 22h18M12 30l12 0M10 22l14 8M26 22l-14 8" />
        </g>
      )}
      <Lignes x={cx} y={y0 + icone + (icone ? 6 : 0) + 14} lignes={titre} pas={17} className="csch-t14" ancre="middle" />
      <Lignes x={cx} y={y0 + icone + (icone ? 6 : 0) + titre.length * 17 + 12} lignes={detail} pas={16} className="csch-t12 csch-attenue" ancre="middle" />
      {/* Étage moyenne tension : bloc servi mais « à confirmer » — la pastille le dit. */}
      {b.aConfirmer && (
        <>
          <rect x={cx - 46} y={b.y + b.h - 30} width="92" height="22" rx="11" className="csch-pilule" />
          <text x={cx} y={b.y + b.h - 15} textAnchor="middle" className="csch-t12 csch-pilule-texte">à confirmer</text>
        </>
      )}
    </Element>
  )
}

/* ACAL1301 — la phrase du côté réseau (« choisissez la norme… ») est coupée en lignes : un `<text>` SVG ne
   revient jamais à la ligne, et sa fin passait sous la carte Onduleur. La largeur disponible est celle qui sépare le
   départ du texte de la première carte qui occupe les lignes qu'il prendrait (ou du bord du dessin). */
export const X_ETIQUETTE_RESEAU = 212
export const MARGE_ETIQUETTE = 16
export const PAS_LIGNE_ETIQUETTE = 16
export const LARGEUR_CARACTERE = 7.2 // 12 px × 0,6 : une borne HAUTE de la chasse du texte `csch-t12`
const LIGNES_RESERVEES = 3

// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé (testable) (ACAL1301)
export function largeurEtiquetteReseau(plan, yTitre, x0 = X_ETIQUETTE_RESEAU) {
  const haut = yTitre - 12
  const bas = yTitre + (LIGNES_RESERVEES - 1) * PAS_LIGNE_ETIQUETTE + 4
  const cartes = [plan.onduleur, plan.batterie, plan.coffretDc, ...(plan.blocsAc ?? [])]
    .filter((c) => c && [c.x, c.y, c.l, c.h].every(Number.isFinite) && c.x + c.l > x0 && c.y < bas && c.y + c.h > haut)
  const droite = Math.min(plan.largeur, ...cartes.map((c) => Math.max(c.x, x0))) - MARGE_ETIQUETTE
  return droite - x0
}

/** Les lignes de la phrase, entière (jamais de « … ») : `couperTexte` (mots entiers) à la largeur disponible. */
// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé (testable) (ACAL1301)
export function lignesEtiquetteReseau(plan, y, texte, x0 = X_ETIQUETTE_RESEAU) {
  const parLigne = Math.max(1, Math.floor(largeurEtiquetteReseau(plan, y, x0) / LARGEUR_CARACTERE))
  return couperTexte(texte, parLigne, 12)
}

/* Où se pose la phrase : la boîte en creux « Réseau du distributeur » est trop étroite pour la porter (elle porte déjà son
   nom et « à calculer ») — la phrase se pose SOUS elle, alignée sur son bord gauche ; sans cette boîte, sur la ligne du titre
   de la bande, comme avant. */
// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé (testable)
export function placeEtiquetteReseau(plan, yTitre) {
  const boite = (plan.blocsAc ?? []).find((b) => b && b.aCalculer && b.cle === 'reseau' && [b.x, b.y, b.l, b.h].every(Number.isFinite))
  return boite ? { x: boite.x, y: boite.y + boite.h + 20 } : { x: X_ETIQUETTE_RESEAU, y: yTitre }
}

function EtiquetteReseau({ plan, y, texte, className, testId = undefined }) {
  const { x, y: yy } = placeEtiquetteReseau(plan, y)
  const lignes = lignesEtiquetteReseau(plan, yy, texte, x)
  return (
    <text x={x} y={yy} className={className} data-testid={testId}>
      {lignes.map((l, i) => <tspan key={`${i}-${l}`} x={x} dy={i === 0 ? 0 : PAS_LIGNE_ETIQUETTE}>{i < lignes.length - 1 ? `${l} ` : l}</tspan>)}
    </text>
  )
}

/** F3 — le schéma en blocs de la maquette `Schema.dc.html`, dessiné depuis `planSchemaEnBlocs` (données servies). */
export function SchemaEnBlocs({ plan, onOuvrir = null, coteReseau = null, echelle = 1 }) {
  const { largeur, hauteur, bandes, chaines, coffretDc, onduleur, blocsAc, liaisons, terre } = plan
  const xMax = terre ? Math.max(...terre.descentes.map(([x]) => x)) : 0
  // Plusieurs dessins peuvent être montés ensemble (fiches devis ouvertes) : un identifiant de flèche par instance.
  const idFleche = `csch-fleche-${useId().replace(/:/g, '')}`
  const idQuadrillage = `${idFleche}-quadrillage`
  return (
    <svg width={largeur * echelle} height={hauteur * echelle} viewBox={`0 0 ${largeur} ${hauteur}`} className="csch-blocs-svg"
      style={echelle === 1 ? undefined : { width: largeur * echelle, height: hauteur * echelle }}
      xmlns="http://www.w3.org/2000/svg">
      <defs>
        {/* ACAL1831 (lot 41) — le quadrillage des bandes (`Schema.dc.html` l. 87 : motif de 16 px, traits à 4,5 %). */}
        <pattern id={idQuadrillage} width="16" height="16" patternUnits="userSpaceOnUse" className="csch-quadrillage">
          <path d="M16 0H0V16" />
        </pattern>
        {plan.batterie && (
          <marker id={idFleche} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1L10 5L0 9z" className="csch-fleche" />
          </marker>
        )}
      </defs>
      {bandes.map((b) => (
        <g key={b.cle}>
          <rect x="0.5" y={b.y + 0.5} width={largeur - 1} height={b.h - 1} rx="16" className="csch-bande" />
          <rect x="0.5" y={b.y + 0.5} width={largeur - 1} height={b.h - 1} rx="16" className="csch-bande-quadrillage" fill={`url(#${idQuadrillage})`} />
          {/* Lot 40 (fidélité Schéma, point 8) — le libellé de la bande sur sa pastille blanche (`Schema.dc.html` : h 24, rayon 12) ;
              largeur estimée à 7 px par signe en 12 px gras, plus 12 px de marge de chaque côté. */}
          {/* Lot 43 — le signe du courant devant le libellé (`Schema.dc.html` l. 122-123 : Archivo 700, 6 px avant le texte). */}
          <rect x="4" y={b.y + 6} width={b.libelle.length * 7 + 24 + LARGEUR_SIGNE} height="24" rx="12" className="csch-bande-pastille" data-testid={`csch-bande-pastille-${b.cle}`} />
          <text x="14" y={b.y + 22} className="csch-t12 csch-bande-signe" aria-hidden="true">{b.cle === 'ac' ? '~' : '='}</text>
          <text x={14 + LARGEUR_SIGNE} y={b.y + 22} className="csch-t12 csch-gras csch-attenue">{b.libelle}</text>
          {/* Côté réseau pas encore calculé : UNE ligne, sur la ligne du titre de la bande, et le geste qui le dimensionne. */}
          {b.cle === 'ac' && plan.coteReseauACalculer && coteReseau && (
            coteReseau.onOuvrir
              ? (
                <g role="button" tabIndex={0} className="csch-element csch-a-calculer" data-testid="csch-a-calculer"
                  onClick={coteReseau.onOuvrir}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); coteReseau.onOuvrir() } }}>
                  <EtiquetteReseau plan={plan} y={b.y + 22} texte={coteReseau.texte} className="csch-t12 csch-lien-svg csch-etiquette" />
                </g>
              )
              : <EtiquetteReseau plan={plan} y={b.y + 22} texte={coteReseau.texte} className="csch-t12 csch-attenue csch-etiquette" testId="csch-a-calculer" />
          )}
        </g>
      ))}
      {terre && (
        <g className="csch-terre" aria-hidden="true">
          <path d={`M${terre.x1} ${terre.y}H${xMax}`} />
          {terre.descentes.map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y}V${terre.y}`} />)}
          <g transform={`translate(${terre.x1 - 14} ${terre.y})`} className="csch-terre-symbole"><path d="M14 0v8M3 8h22M7 14h14M11 20h6" /></g>
        </g>
      )}
      {liaisons.map((l) => (
        <polyline key={l.cle} points={l.points.map((p) => p.join(',')).join(' ')}
          className={l.couleur ? 'csch-liaison' : `csch-liaison csch-liaison-ac${l.aCalculer ? ' csch-liaison-creux' : ''}`} style={l.couleur ? { stroke: l.couleur } : undefined} />
      ))}
      {liaisons.filter((l) => l.etiquette).map((l) => (
        <Element key={`e-${l.cle}`} cible={CIBLE_DU_BLOC.cable} onOuvrir={onOuvrir} libelle={`Câble : ${l.etiquette.lignes.join(', ')}`}>
          <EtiquetteCable x={l.etiquette.x} y={l.etiquette.y} lignes={l.etiquette.lignes} />
        </Element>
      ))}
      {chaines.map((c) => (
        <Element key={c.chaine} cible={CIBLE_DU_BLOC.chaine} onOuvrir={onOuvrir} testId={`csch-chaine-${c.chaine}`}
          libelle={`${c.libelle}${c.mppt == null ? '' : `, entrée ${c.mppt} de l'onduleur`}`}>
          <rect x={c.x} y={c.y} width="214" height={c.h} rx="14" className="csch-zone" />
          <rect x={c.x + 9} y={c.y + 12} width="10" height="10" rx="5" className="csch-couleur" style={c.couleur ? { fill: c.couleur } : undefined} />
          <text x={c.x + 26} y={c.y + 22} className="csch-t14">{c.libelle}</text>
          {Array.from({ length: c.glyphes.n }, (_, i) => (
            <rect key={i} x={c.x + 8 + i * (c.glyphes.l + c.glyphes.gap)} y={c.y + 32} width={c.glyphes.l} height={c.hGlyphe} rx="2"
              className="csch-glyphe" style={c.couleur ? { fill: c.couleur } : undefined} />
          ))}
          {c.detail && <text x={c.x + 8} y={c.y + c.yDetail} className="csch-t12 csch-attenue">{c.detail}</text>}
        </Element>
      ))}
      {coffretDc && <Coffret titre="Coffret côté panneaux" boite={coffretDc} onOuvrir={onOuvrir} cleCible={CIBLE_DU_BLOC.coffret} />}
      <Onduleur o={onduleur} onOuvrir={onOuvrir} />
      {plan.batterie && <Batterie b={plan.batterie} onOuvrir={onOuvrir} idFleche={idFleche} />}
      {blocsAc.map((b) => <BlocAc key={b.cle} b={b} onOuvrir={onOuvrir} />)}
      {terre && <text x={terre.x1 + 20} y={terre.y + 19} className="csch-t12 csch-gras csch-etiquette csch-terre-texte">{terre.libelle}</text>}
    </svg>
  )
}

/** La planche relue porte-t-elle chaque libellé et repère envoyés ? `true`, `false`, ou `null` quand rien ne permet de le
    dire : un champ remis à vide reprend le défaut du serveur, inconnu ici. Le serveur réduit les espaces d'un texte. */
function editionEnregistree(corps, blocs) {
  const range = (t) => String(t ?? '').trim().replace(/\s+/g, ' ')
  const envois = [['libelles', 'titre'], ['reperes', 'repere']].flatMap(([rubrique, cle]) => (
    Object.entries(corps[rubrique] ?? {}).map(([clef, v]) => [v, (blocs ?? []).find((b) => b.clef === clef)?.[cle]])))
  if (envois.some(([v, lu]) => v !== null && range(lu) !== range(v))) return false
  return envois.some(([v]) => v === null) ? null : true
}

function EditionSchema({ id, donnees, onPoste, lectureSeule = false, fermeture = null }) {
  const blocs = Array.isArray(donnees?.blocs) ? donnees.blocs : []
  const [saisie, setSaisie] = useState({ libelles: {}, reperes: {} })
  const [erreurs, setErreurs] = useState({})
  const [enCours, setEnCours] = useState(false)
  if (blocs.length === 0) return null

  const corps = corpsEdition(blocs, saisie)
  const modifie = Object.keys(corps).length > 0
  const poser = (rubrique, clef, valeur) => setSaisie((s) => ({ ...s, [rubrique]: { ...s[rubrique], [clef]: valeur } }))

  const enregistrer = (evenement) => {
    evenement.preventDefault()
    setEnCours(true)
    setErreurs({})
    const accueillir = (donneesServies) => {
      onPoste(donneesServies)
      setSaisie({ libelles: {}, reperes: {} })
    }
    calepinageApi.calepinages.enregistrerEditionSld(id, corps, { suppressErrorToast: true })
      .then((reponse) => accueillir(reponse?.data))
      .catch(async (err) => {
        // Un délai dépassé ou une 5xx n'est pas un refus : la planche est relue avant de dire quoi que ce soit.
        if (sansRefus(err)) {
          const relu = await Promise.resolve(calepinageApi.calepinages.schemaUnifilaire(id, { suppressErrorToast: true })).catch(() => null)
          const verdict = relu?.data ? editionEnregistree(corps, relu.data.blocs) : null
          if (verdict) {
            accueillir(relu.data)
            toastSuccess(RETROUVE)
          } else {
            setErreurs({ edition: verdict === false && !estPanneReseau(err) ? PAS_RETROUVE : phraseSansReponse(err) })
          }
          return
        }
        const donneesRefus = err?.response?.data
        const parChamp = {}
        if (donneesRefus && typeof donneesRefus === 'object') {
          for (const [cle, m] of Object.entries(donneesRefus)) parChamp[cle] = Array.isArray(m) ? m.join(' ') : String(m)
        }
        setErreurs(Object.keys(parChamp).length ? parChamp : { edition: 'Édition non enregistrée : le serveur n’a pas accepté la saisie.' })
      })
      .finally(() => setEnCours(false))
  }

  const refus = (rubrique, clef) => erreurs[`edition.${rubrique}.${clef}`]
  const connus = new Set(blocs.flatMap((b) => [`edition.libelles.${b.clef}`, `edition.reperes.${b.clef}`]))
  const generaux = Object.entries(erreurs).filter(([cle]) => !connus.has(cle))

  return (
    <form className="flex flex-col gap-3" onSubmit={enregistrer} data-testid="acal161-edition">
      <h3 className="text-sm font-semibold">Libellés et repères des blocs</h3>
      {generaux.map(([cle, m]) => (
        <p key={cle} role="alert" className="text-sm text-destructive" data-testid="acal161-bandeau">{cle === 'edition' ? m : `${cle} : ${m}`}</p>
      ))}
      <ul className="flex flex-col gap-2">
        {blocs.map((bloc) => (
          <li key={bloc.clef} className="grid gap-2 sm:grid-cols-2" data-testid={`acal161-bloc-${bloc.clef}`}>
            {[['libelles', 'titre', 'Libellé'], ['reperes', 'repere', 'Repère']].map(([rubrique, cle, libelle]) => (
              <div key={rubrique} className="flex flex-col gap-1">
                {/* R64 D4 — le bloc est nommé comme sur la planche (titre servi), jamais par sa clef. */}
                <Label htmlFor={`acal161-${rubrique}-${bloc.clef}`}>{`${libelle} — ${bloc.titre || bloc.repere || 'bloc sans libellé'}`}</Label>
                <Input
                  id={`acal161-${rubrique}-${bloc.clef}`}
                  value={saisie[rubrique][bloc.clef] ?? (bloc[cle] ?? '')}
                  invalid={Boolean(refus(rubrique, bloc.clef))}
                  onChange={(e) => poser(rubrique, bloc.clef, e.target.value)}
                />
                {refus(rubrique, bloc.clef)
                  ? <p className="text-xs text-destructive" data-testid={`acal161-erreur-${rubrique}-${bloc.clef}`}>{refus(rubrique, bloc.clef)}</p>
                  : null}
              </div>
            ))}
          </li>
        ))}
      </ul>
      <div>
        <Button
          type="submit"
          disabled={lectureSeule || !modifie || enCours}
          title={lectureSeule ? motifFermeture(fermeture) : undefined}
          data-testid="acal161-enregistrer"
        >
          {enCours ? 'Enregistrement…' : 'Enregistrer l’édition'}
        </Button>
      </div>
    </form>
  )
}

export default function SchemaUnifilairePanel({ calepinageId, lectureSeule = false, fermeture = null }) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  const { data: lu, loading, error } = useResource(
    () => calepinageApi.calepinages.schemaUnifilaire(id), id,
    { select: (r) => r.data, errorMessage: 'Schéma unifilaire indisponible.' },
  )
  // ACAL161 — la réponse du POST d'édition (le MÊME document, édition appliquée) remplace
  // la lecture : le SVG relu porte le texte, sans second GET.
  const [poste, setPoste] = useState(null)
  const data = poste ?? lu

  const balisage = renderTrustedSvg(data?.svg)
  const [motifExport, setMotifExport] = useState(null)
  const [dxfEnCours, setDxfEnCours] = useState(false)
  const [pdfEnCours, setPdfEnCours] = useState(false)
  // ACAL1301 — le serveur refuse le PDF (409) : le bouton se dit indisponible et garde la raison servie.
  const [pdfRefus, setPdfRefus] = useState(null)
  // R64 — la vignette tient dans la largeur du panneau (illisible) : un clic l'ouvre en grand.
  const [agrandi, setAgrandi] = useState(false)

  // CALX236 — le clic sérialise le SVG déjà reçu (`data.svg`) : aucun second
  // appel à `schemaUnifilaire()`, aucune route neuve.
  const exporterPng = () => {
    setMotifExport(null)
    exporterSchemaPng(data.svg, nomFichierSchema(data?.calepinage, 'png'))
      .catch((err) => setMotifExport(err?.message || 'Export PNG impossible sur ce navigateur.'))
  }
  const telechargerSvg = () => {
    exporterSchemaSvg(data.svg, nomFichierSchema(data?.calepinage, 'svg'))
  }
  // CALX235 — le SEUL appel réseau de ce panneau : le DXF est produit par le
  // serveur depuis le même dessin, il n'est pas dans le DOM.
  const telechargerDxf = () => {
    setMotifExport(null)
    setDxfEnCours(true)
    calepinageApi.calepinages.sldDxf(id, OPTIONS_TELECHARGEMENT)
      .then((reponse) => {
        telechargerBlob(reponse.data, nomFichierSchema(data?.calepinage, 'dxf'))
      })
      .catch(async (err) => { setMotifExport(await motifDuRefusDxf(err)) })
      .finally(() => setDxfEnCours(false))
  }

  // ACAL1301 — le PDF du schéma (`schema-unifilaire.pdf/`) : le même dessin, rendu par le serveur.
  const telechargerPdf = () => {
    setMotifExport(null)
    setPdfRefus(null)
    setPdfEnCours(true)
    calepinageApi.calepinages.sldPdf(id, OPTIONS_TELECHARGEMENT)
      .then((reponse) => { telechargerBlob(reponse.data, nomFichierSchema(data?.calepinage, 'pdf')) })
      .catch(async (err) => {
        const motif = await motifDuRefusPdf(err)
        if (err?.response?.status === 409) setPdfRefus(motif)
        else setMotifExport(motif)
      })
      .finally(() => setPdfEnCours(false))
  }

  if (loading || error) {
    return <EtatEcranAtelier id={id} loading={loading} error={error} testIdErreur="cal195-erreur" />
  }

  return (
    <>
      <RetourAtelier calepinageId={id} />
      <Card className="flex min-w-0 max-w-full flex-col gap-3 p-4" data-testid="cal195-panneau">
      <h2 className="text-base font-semibold">Schéma unifilaire</h2>
      {balisage
        ? (
          <>
            {/* R64 — la vignette est un BOUTON : clic (ou Entrée, Espace) ouvre la même planche en grand, dans
                `PlancheSchema` (le SVG servi, zoom et déplacement), au lieu d'une vignette illisible. */}
            <div
              data-testid="cal195-svg"
              role="button"
              tabIndex={0}
              aria-label="Agrandir le schéma unifilaire"
              title="Agrandir le schéma"
              onClick={() => setAgrandi(true)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAgrandi(true) } }}
              className="max-w-full cursor-zoom-in overflow-x-auto rounded-md focus-ring [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full [&_text]:hidden"
              /* D7 (R86) — dans la vignette les libellés du schéma tombent à 2-4 px, illisibles : on les masque
                 (CSS seul, le SVG servi et les exports ne changent pas) ; la planche agrandie les montre. */
              /* Le SVG vient du serveur, jamais d'une saisie. Il passe malgré
                 tout par `renderTrustedSvg` (VX120, défense en profondeur) :
                 un balisage capable d'exécuter du code n'est PAS inséré — on
                 montre alors les motifs plutôt qu'un cadre piégé. */
              dangerouslySetInnerHTML={balisage}
            />
            <p className="text-xs text-muted-foreground" data-testid="cal195-agrandir-indice">
              Les libellés se lisent dans la vue agrandie : cliquez sur le schéma pour l’ouvrir.
            </p>
            <Dialog open={agrandi} onOpenChange={setAgrandi}>
              <DialogContent className="w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] p-2" aria-describedby={undefined}>
                <DialogTitle className="sr-only">Schéma unifilaire agrandi</DialogTitle>
                <div className="flex h-[calc(100dvh-6rem)] min-h-0 flex-col">
                  <PlancheSchema balisage={balisage} />
                </div>
              </DialogContent>
            </Dialog>
            {/* CALX236 — les boutons n'existent QUE quand un schéma est
                affiché : `svg` nul n'a rien à exporter. */}
            <div className="flex flex-wrap gap-2" data-testid="calx236-export">
              <Button type="button" onClick={exporterPng} data-testid="calx236-exporter-png">
                Exporter en PNG
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={telechargerSvg}
                data-testid="calx236-telecharger-svg"
              >
                Télécharger le SVG
              </Button>
              {/* ACAL1301 — « Télécharger (PDF) » : le schéma rendu par le serveur ; refusé (409), il se dit indisponible. */}
              <Button
                type="button"
                variant="outline"
                onClick={telechargerPdf}
                disabled={pdfEnCours || pdfRefus !== null}
                title={pdfRefus ?? undefined}
                data-testid="calx235-telecharger-pdf"
              >
                {pdfEnCours ? 'Préparation du PDF…' : 'Télécharger (PDF)'}
              </Button>
              {/* CALX235/236 — le DXF : même dessin, repris par un bureau
                  d'études. Produit par le serveur, donc un appel réseau. */}
              <Button
                type="button"
                variant="outline"
                onClick={telechargerDxf}
                disabled={dxfEnCours}
                data-testid="calx235-telecharger-dxf"
              >
                {dxfEnCours ? 'Préparation du DXF…' : 'Télécharger le DXF'}
              </Button>
            </div>
            {pdfRefus ? <p className="text-sm text-destructive" data-testid="calx235-pdf-indisponible">{pdfRefus}</p> : null}
            {motifExport
              ? <p className="text-sm text-destructive" data-testid="calx236-erreur-export">{motifExport}</p>
              : null}
            <EditionSchema id={id} donnees={data} onPoste={setPoste} lectureSeule={lectureSeule} fermeture={fermeture} />
          </>
        )
        : <MotifsSchema donnees={data} ferme={lectureSeule} />}
    </Card>
    </>
  )
}
