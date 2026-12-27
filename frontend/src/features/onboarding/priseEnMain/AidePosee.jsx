/* PEM32 — l'aide d'un geste, posée dans le flux de la page, au-dessus de son
   repère `data-aide` (maquette `Geste`). Une seule à la fois ; elle ne recouvre
   rien, ne prend pas le focus ; sans repère à l'écran, rien. */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, MessageCircle, Phone, SquarePen, X } from 'lucide-react'
import { BOUTON, JETONS, TITRE, estTechnicien, poserCarteDoree, preuveParEcran, proposeAide, reste, useAideOuverte } from './commun'
import { remettrePlusTard, signalerOuverture } from './priseEnMainApi'

// Ces gestes ont leur propre aide dans leur écran : pas une seconde ici. « Ouvrir Ma journée » est
// fait dès que l'écran s'ouvre : une bande ne ferait que répéter la carte juste en dessous (B12).
const POSEES_AILLEURS = new Set(['scanner_series', 'ouvrir_ma_journee'])

// Les aides fermées restent fermées tant que l'application est ouverte.
const fermees = new Set()
// Maquette `Geste` — aide ouverte : le bouton du geste désigné est le seul doré.
const DORE = { backgroundColor: '#e2b54a', borderColor: '#e2b54a', color: '#0c1335', fontWeight: '700' }

const horizontal = (el) => {
  const { display, flexDirection } = getComputedStyle(el)
  return display.includes('grid') || (display.includes('flex') && !flexDirection.startsWith('column'))
}

// Remonter jusqu'à un endroit où un bloc de plus ne casse pas la mise en page.
function pointDInsertion(repere) {
  let el = repere
  while (el.parentElement && el.parentElement !== document.body
    && (horizontal(el.parentElement) || /^(TABLE|THEAD|TBODY|TR)$/.test(el.parentElement.tagName))) {
    el = el.parentElement
  }
  return el
}

// Dans le palier en cours seulement : le geste suivant d'abord, puis le premier à faire dont le
// repère est là. Un geste fait, ou en file d'envoi, n'est jamais proposé.
function choisir(donnees) {
  // A-19 — la carte dépliée est sur l'écran : une seule consigne, la sienne.
  if (document.querySelector('[data-carte-detaillee]')) return null
  const palier = donnees.paliers.find((p) => p.gestes.some((g) => g.cle === donnees.geste_suivant && reste(g)))
    ?? donnees.paliers.find((p) => p.gestes.some(reste))
  const tous = (palier?.gestes ?? []).filter((g) => reste(g) && !POSEES_AILLEURS.has(g.cle))
  tous.sort((a, b) => Number(b.cle === donnees.geste_suivant) - Number(a.cle === donnees.geste_suivant))
  for (const geste of tous) {
    // Un repère « sans bande » mène au geste sans le répéter (la carte le dit sur le même écran).
    const repere = document.querySelector(`[data-aide="${geste.ancre}"]:not([data-aide-sans-bande])`)
    if (repere) return { geste, repere }
  }
  return null
}

function Bulle({ geste, onPlusTard, onFermer }) {
  const Icone = geste.cle.includes('whatsapp') ? MessageCircle : geste.cle.includes('appel') ? Phone : SquarePen
  return (
    <div role="region" aria-label="Aide pour ce geste"
      className={`${JETONS} my-4 flex flex-wrap items-start gap-x-3.5 gap-y-2 rounded-2xl bg-[var(--s)] py-3.5 pl-[18px] pr-3.5 shadow-[inset_0_0_0_2px_var(--a)]`}>
      <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-xl bg-[var(--a)] text-[color:var(--at)]"><Icone size={18} /></span>
      <div className="min-w-[200px] flex-1">
        <h2 className={`${TITRE} text-lg font-semibold`}>{geste.titre}</h2>
        <p className="m-0 mt-0.5 text-sm text-[color:var(--d)]">{geste.pourquoi}</p>
        <p className="m-0 mt-1 flex !flex-nowrap items-center gap-1.5 text-[13px] font-semibold text-[color:var(--v)]">
          <Check size={14} aria-hidden="true" className="flex-none" />Se coche tout seul quand {geste.se_coche_quand}.
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <button type="button" onClick={onPlusTard} className={`${BOUTON} bg-transparent !text-[color:var(--d)]`}>Plus tard</button>
        <button type="button" onClick={onFermer} aria-label="Fermer cette aide, vous la retrouverez sous Aide"
          className={`${BOUTON} size-11 flex-none !rounded-[11px] bg-[var(--f)] !px-0`}><X size={18} aria-hidden="true" /></button>
      </div>
    </div>
  )
}

export default function AidePosee({ donnees, ecran = '' }) {
  const [pose, setPose] = useState(null)
  const [muette, setMuette] = useState('') // écran sur lequel on a fermé
  const [plusTard, setPlusTard] = useState(false)
  const aideOuverte = useAideOuverte()
  const actif = Boolean(donnees && proposeAide() && !donnees.plus_tard_le && !plusTard && muette !== `${ecran}|`)

  useEffect(() => {
    if (!actif) return undefined
    let courant = null
    let hote = null
    const retirer = () => { hote?.remove(); hote = null }
    const placer = () => {
      const trouve = choisir(donnees)
      const geste = trouve && !fermees.has(trouve.geste.cle) ? trouve : null
      if (geste?.repere === courant && (!geste || hote?.isConnected)) return
      retirer()
      courant = geste?.repere ?? null
      if (geste) {
        // Maquette `Geste` — dans une liste qui le demande, la bande se pose en tête de liste.
        const cible = geste.repere.closest('[data-aide-tete]')?.firstElementChild ?? pointDInsertion(geste.repere)
        hote = document.createElement(/^(UL|OL)$/.test(cible.parentElement.tagName) ? 'li' : 'div')
        hote.style.listStyle = 'none'
        hote.dataset.aideBulle = geste.geste.ancre // « Le faire maintenant » la montre avec son repère
        cible.parentElement.insertBefore(hote, cible)
        // Une nouveauté montrée est une nouveauté vue : le serveur la garde.
        if (geste.geste.etat === 'nouveau' && !preuveParEcran(geste.geste)) Promise.resolve(signalerOuverture(geste.geste.cle)).catch(() => {})
      }
      setPose(geste ? { geste: geste.geste, hote, repere: courant } : null)
    }
    placer()
    const veille = new MutationObserver(placer)
    veille.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-aide', 'data-carte-detaillee'] })
    return () => { veille.disconnect(); retirer(); setPose(null) }
  }, [actif, donnees])

  useEffect(() => {
    if (!pose) return undefined
    const echap = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return // une fenêtre ouverte passe d'abord
      fermees.add(pose.geste.cle)
      setMuette(`${ecran}|`)
    }
    document.addEventListener('keydown', echap)
    return () => document.removeEventListener('keydown', echap)
  }, [pose, ecran])

  // « ? Aide » ouverte, ou un repère qui le demande (WhatsApp de l'exemple) : un seul doré (K15).
  const designe = aideOuverte || pose?.repere.hasAttribute('data-aide-dore')
  const aDorer = actif && designe && !estTechnicien(donnees) ? pose?.repere : null
  useEffect(() => {
    if (!aDorer) return undefined
    Object.assign(aDorer.style, DORE)
    const rendre = poserCarteDoree()
    return () => { Object.keys(DORE).forEach((k) => { aDorer.style[k] = '' }); rendre() }
  }, [aDorer])

  if (!actif || !pose) return null
  const fermer = () => { fermees.add(pose.geste.cle); setMuette(`${ecran}|`) }
  const remettre = () => {
    Promise.resolve(remettrePlusTard()).catch(() => {})
    setPlusTard(true)
  }
  return createPortal(<Bulle geste={pose.geste} onPlusTard={remettre} onFermer={fermer} />, pose.hote)
}
