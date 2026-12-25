import { useEffect, useId, useRef } from 'react'
import { ETAPES } from '../parcoursGuide'
import { decisionGesteTiroir } from './gesteTiroir'
import { useFicheObstacleEnVue } from './ficheObstacleEnVue' // M3

/* Coque — le panneau d'étape de droite (maquette v2 Main : 384 px, flottant au bureau).
   En-tête : cinq traits de progression (ACAL1803), « Étape N sur 5 » (12 px), titre Archivo 24 px ;
   corps qui défile seul ; pied collé en bas (bouton doré 52 px). Porte l'id historique
   `rp9-studio-inspecteur` (specs).
   `refCorps` / `refPied` : les nœuds que la coque ouvre aux portails `<DansPanneau>` / `<PiedEtape>`.
   TIROIR (maquette Tablette, et téléphone) — `tiroir` : le même panneau devient le tiroir du bas
   (56-coque-responsive.css) : une poignée qui l'agrandit ou le réduit, puis UNE rangée « titre ·
   contrôle principal (`refControle`, portail `<EnTeteEtape>`) · bouton d'action », les cartes de
   l'étape dessous. Les mêmes enfants, aux mêmes places de l'arbre : rien n'est remonté au passage.
   TABLETTE (ACAL2093, maquette v2 Tablette) — hors tiroir, la même poignée (`cal-tiroir-poignee`) se pose sur le BORD
   GAUCHE du panneau flottant (28 × 64 px, visible à la tablette et en Expert au bureau : 56-coque-responsive.css) : un toucher
   replie le panneau (`replie`, tenu par la coque, qui recadre la carte), un second le rouvre. */
/** ACAL1803 — les cinq traits de progression de la tête d'étape (maquettes v2) : un par étape du parcours, `fait`
    (lu sur `etats` servis par parcours/), `actif` (l'étape affichée), sinon `a-venir`. Décoratif : « Étape N sur 5 »
    dit la même chose en texte. */
export function ProgressionEtapes({ numero, etats = {} }) {
  return (
    <div className="cal-progression-etapes" data-testid="cal-progression-etapes" aria-hidden="true">
      {ETAPES.map((e, i) => (
        <span key={e.cle} data-etat={i + 1 === numero ? 'actif' : (etats[e.cle] === 'fait' ? 'fait' : 'a-venir')} />
      ))}
    </div>
  )
}

/** Capture le pointeur sur la poignée ; rend `false` quand le navigateur la refuse (pointeur déjà levé, événement
    synthétique) : le geste reste alors lisible sans capture. */
function capturerLeDoigt(e) {
  try {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    return true
  } catch {
    return false
  }
}

/** Les poignées de geste du tiroir : la poignée (bouton) ET la rangée du titre. Le toucher de la poignée reste son `click`
    (clavier compris) ; un balayage la dépasse sans déclencher le `click` qui suit ; la rangée du titre, qui n'a aucun
    contrôle, prend aussi le toucher. `touch-action: none` (56-coque-responsive.css) garde le geste au tiroir. */
function useGesteTiroir({ tiroir, deplie, onDeplier }) {
  const depart = useRef(null)
  const balaye = useRef(false)
  const appliquer = (decision) => {
    if (decision === 'ouvrir') onDeplier?.(true)
    else if (decision === 'fermer') onDeplier?.(false)
    else if (decision === 'basculer') onDeplier?.(!deplie)
  }
  const bas = (e) => {
    depart.current = e.clientY
    balaye.current = false
    capturerLeDoigt(e)
  }
  const lever = (e, { toucher }) => {
    if (depart.current == null) return
    const decision = decisionGesteTiroir({ dy: e.clientY - depart.current, deplie })
    depart.current = null
    if (decision === 'basculer') { if (toucher) appliquer(decision); return }
    balaye.current = true
    // Le `click` qui suit un balayage tombe dans l'instant ; passé ce délai (un balayage tactile n'en émet aucun), le drapeau
    // retombe : l'activation suivante (clavier, lecteur d'écran) n'est jamais avalée.
    window.setTimeout(() => { balaye.current = false }, 350)
    appliquer(decision)
  }
  if (!tiroir) return {}
  return {
    poignee: {
      onPointerDown: bas,
      onPointerUp: (e) => lever(e, { toucher: false }),
      onPointerCancel: () => { depart.current = null },
      onClick: (e) => { if (balaye.current && e.detail !== 0) { balaye.current = false; return } balaye.current = false; onDeplier?.(!deplie) }, // detail 0 = clavier / lecteur d'écran : jamais avalé
    },
    tete: {
      onPointerDown: bas,
      onPointerUp: (e) => lever(e, { toucher: true }),
      onPointerCancel: () => { depart.current = null },
    },
  }
}

/** TEL-COUCHE L3 — paysage court, le corps fait 200 px : un refus (`<id du champ>-refus`, écrit au `change` par le script)
    ramène son champ et son motif dans la vue. Écoute native : la fiche est posée là par le constructeur, hors de React. */
const PAYSAGE_COURT = '(orientation: landscape) and (max-height: 520px) and (min-width: 640px) and (max-width: 1023px)'
function useRefusEnVue() {
  const ref = useRef(null)
  useEffect(() => {
    const corps = ref.current
    const voir = ({ target }) => {
      if (!window.matchMedia?.(PAYSAGE_COURT).matches) return
      window.requestAnimationFrame(() => {
        const refus = target.id && corps.querySelector(`#${target.id}-refus`)
        if (!refus || refus.hidden || !refus.textContent) return
        const vue = corps.getBoundingClientRect()
        const haut = target.getBoundingClientRect().top
        const bas = refus.getBoundingClientRect().bottom
        if (haut < vue.top) corps.scrollTop -= vue.top - haut
        else if (bas > vue.bottom) corps.scrollTop += Math.min(bas - vue.bottom, haut - vue.top)
      })
    }
    corps?.addEventListener('change', voir)
    return () => corps?.removeEventListener('change', voir)
  }, [])
  return ref
}

export default function PanneauEtape({
  numero = null, total = 5, titre, cache = false, refCorps, refPied, children, pied = null,
  tiroir = false, deplie = false, onDeplier = null, refControle = null, etats = {}, replie = false, onReplier = null,
  aRegler = 0, resume = null,
}) {
  const geste = useGesteTiroir({ tiroir, deplie, onDeplier })
  const corps = useRefusEnVue()
  const ouvrirFiche = useRef(null)
  useEffect(() => { ouvrirFiche.current = () => (tiroir ? onDeplier?.(true) : onReplier?.(false)) })
  useFicheObstacleEnVue(corps, ouvrirFiche)
  const idARegler = useId()
  const idResume = useId()
  // ACAL1807 — ce que la puce de Panneaux signale (elle vit en tête du corps au téléphone) : dit en court sous les valeurs, tiroir réduit.
  const valeurs = (resume ?? []).filter((v) => !v.avis)
  // Un avis que la ligne des valeurs dit déjà (« simulation en cours ») n’est pas répété dessous : la poignée reste sur une ligne.
  const dits = new Set(valeurs.filter((v) => !v.phrase).map((v) => String(v.court ?? v.valeur).toLowerCase()))
  const signales = deplie ? [] : (resume ?? []).filter((v) => v.avis)
  const avis = signales.filter((v) => !dits.has(String(v.court).toLowerCase()))
  const decrit = [valeurs.length + avis.length > 0 && idResume, aRegler > 0 && idARegler].filter(Boolean).join(' ') || undefined
  return (
    <aside id="rp9-studio-inspecteur" aria-label={titre || 'Étape'} hidden={cache}
      className="cal-panneau-etape" data-testid="cal-panneau-etape"
      data-tiroir={tiroir ? '1' : undefined} data-deplie={tiroir ? (deplie ? '1' : '0') : undefined}
      data-replie={!tiroir && onReplier && replie ? '1' : undefined}>
      {!tiroir && onReplier && (
        <button type="button" className="cal-tiroir-poignee" data-bord="gauche" aria-expanded={!replie}
          aria-label={replie ? "Rouvrir le panneau de l'étape" : "Replier le panneau de l'étape"}
          onClick={() => onReplier(!replie)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        </button>
      )}
      {tiroir && (
        <button type="button" className="cal-tiroir-poignee" aria-expanded={deplie}
          aria-label="Agrandir ou réduire le panneau du bas" aria-describedby={decrit}
          {...geste.poignee}>
          <span aria-hidden="true" />
          {/* ACAL2143 — le compte du rail (total), visible tiroir fermé, dans la poignée : ni boîte flottante ni carte couverte. */}
          {/* ACAL2138 — les trois valeurs de la carte résumé, telles qu'elle les affiche (court : par l'unité) ; nommées au lecteur d'écran. */}
          {valeurs.length + avis.length > 0 && (
            <span id={idResume} className="cal-tiroir-resume" data-testid="cal-tiroir-resume">
              {valeurs.length > 0 && <span aria-hidden="true">{valeurs.filter((v) => !v.phrase).map((v) => v.court ?? v.valeur).join(' · ')}</span>}
              {valeurs.filter((v) => v.phrase).map((v) => <span key={v.libelle} className="cal-tiroir-phrase" aria-hidden="true">{`${v.libelle} ${v.valeur}`}</span>)}
              {avis.length > 0 && (
                <span aria-hidden="true" className="cal-tiroir-avis">
                  {`${avis[0].court}${avis.length > 1 ? ` et ${avis.length - 1} autre${avis.length > 2 ? 's' : ''} avis` : ''} · toucher pour lire`}
                </span>
              )}
              <span className="sr-only">{[...valeurs, ...signales].map((v) => `${v.libelle} : ${v.valeur}`).join(' ; ')}</span>
            </span>
          )}
          {aRegler > 0 && <span id={idARegler} className="cal-tiroir-a-regler">{`${aRegler} à régler`}</span>}
        </button>
      )}
      {titre && (
        <div className="cal-panneau-etape-tete" {...geste.tete}>
          {numero && !cache && !tiroir && <ProgressionEtapes numero={numero} etats={etats} />}
          {numero && <p className="cal-panneau-etape-rang">{`Étape ${numero} sur ${total}`}</p>}
          <h2 className="cal-panneau-etape-titre" data-testid="cal-panneau-etape-titre">{titre}</h2>
        </div>
      )}
      {tiroir && <div ref={refControle} className="cal-panneau-etape-controle" />}
      <div ref={corps} className="cal-panneau-etape-corps">
        <div ref={refCorps} className="cal-panneau-etape-emplacement" />
        {children}
      </div>
      <div ref={refPied} className="cal-panneau-etape-pied">{pied}</div>
    </aside>
  )
}
