import { useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, Check, Star } from 'lucide-react'
import { retenirApercu } from '../lib/fiche'
import { heureMaroc } from '../../../lib/dateLocale'
import useAppuiLong from '../lib/appuiLong'
import { duree as dureeTexte, heure } from '../lib/textes'

/* ============================================================================
   TCH104 — LA grille horaire de l'Agenda : un jour (vue Jour) ou sept (vue Semaine), une
   colonne par jour de `agenda.json` (`jours[]`). Maquettes : agenda-jour.html,
   agenda-semaine.html, composants-8.html ; classes de base.css (`.agenda`, `.semaine`,
   `.bloc`, `.maintenant`) et d'agenda.css (`.ag-*`).

   Dans une colonne :
     · les BLOCS des tâches à heure (`blocs`), hauteur = `estimation_minutes` (30 min et
       « durée non estimée » sans estimation), case « Fait : {titre} » et titre qui ouvre la fiche ;
     · les rendez-vous EXTERNES (`externes`, hors journée entière) en LECTURE SEULE : puce du
       libellé de l'agenda ; toucher → « {titre} · {HH:MM}–{HH:MM} · {libellé} · Ouvrir dans ton
       agenda d'origine » ;
     · deux blocs qui se chevauchent se partagent la largeur, au-delà « +{n} » ;
     · chaque créneau VIDE est un bouton « Ajouter à {HH:MM} » ; pendant un placement (TCH105)
       il devient « Placer à {HH:MM} » et pose la tâche choisie ;
     · la ligne « maintenant » sur la colonne d'aujourd'hui.
   Le composant ne parle jamais au serveur : il appelle les rappels de la page.
   ========================================================================== */

const DUREE_DEFAUT = 30
const JOURNEE = 24 * 60
const VOIES_VISIBLES = 2
const COURT = 30
const deux = (n) => String(n).padStart(2, '0')

function enMinutes(texte) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(texte ?? ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

const enHeure = (minutes) => `${deux(Math.floor(minutes / 60) % 24)}:${deux(minutes % 60)}`
/** L'heure murale d'un instant ISO servi avec son décalage (« 2026-11-17T11:00:00+01:00 » → 660). */
const minutesDeLInstant = (iso) => enMinutes(String(iso ?? '').slice(11, 16))

/** Un élément commencé la veille (ou avant) : `jour.suites`, et les rendez-vous dont le début est un autre jour. Il ne recule
 *  jamais le haut de la grille — « Toute la journée » le dit déjà (« {titre} · jusqu'à 02:00 ») — et n'y est dessiné que s'il y
 *  déborde encore. */
function evenements(jour) {
  const enBloc = (t, suite) => {
    const debut = enMinutes(t.heure_debut)
    const fin = debut + (t.estimation_minutes || DUREE_DEFAUT)
    return {
      cle: `tache:${t.id}`, type: 'tache', item: t, sansDuree: !t.estimation_minutes, suite, plage: `${enHeure(debut)} – ${enHeure(fin)}`,
      debut: suite ? 0 : debut, fin: suite ? fin - JOURNEE : fin,
    }
  }
  const taches = [
    ...(jour.blocs ?? []).filter((t) => enMinutes(t.heure_debut) !== null).map((t) => enBloc(t, false)),
    ...(jour.suites ?? []).map((t) => enBloc(t, true)),
  ]
  const externes = (jour.externes ?? []).filter((e) => !e.journee_entiere).map((e) => {
    const suite = String(e.debut).slice(0, 10) < jour.jour
    const debut = suite ? 0 : minutesDeLInstant(e.debut) ?? 0
    const fin = String(e.fin).slice(0, 10) > jour.jour ? JOURNEE : minutesDeLInstant(e.fin)
    return {
      cle: `externe:${e.cle}`, type: 'externe', item: e, suite, debut, fin: fin > debut ? fin : debut + DUREE_DEFAUT,
      plage: `${String(e.debut).slice(11, 16)}–${String(e.fin).slice(11, 16)}`,
    }
  }).filter((ev) => !(ev.suite && ev.fin === JOURNEE)) // un jour entier au milieu d'un long rendez-vous : « Toute la journée » seul
  return [...taches, ...externes].sort((a, b) => a.debut - b.debut || b.fin - a.fin)
}

/** Répartit les événements en voies par groupe de chevauchement (`voie`, `voies`, `groupe`). */
function disposer(liste) {
  const groupes = []
  let courant = null
  for (const ev of liste) {
    if (!courant || ev.debut >= courant.fin) {
      courant = { membres: [], fin: ev.fin, voies: [] }
      groupes.push(courant)
    }
    let voie = courant.voies.findIndex((finVoie) => finVoie <= ev.debut)
    if (voie === -1) { voie = courant.voies.length; courant.voies.push(ev.fin) } else courant.voies[voie] = ev.fin
    courant.fin = Math.max(courant.fin, ev.fin)
    courant.membres.push({ ...ev, voie })
  }
  return groupes.flatMap((g, rang) => {
    const caches = g.membres.filter((ev) => ev.voie >= VOIES_VISIBLES)
    // « +{n} » se dit UNE fois par groupe, au bas du dernier bloc de la seconde voie (tâche ou rendez-vous)
    const porteur = caches.length ? g.membres.filter((ev) => ev.voie === VOIES_VISIBLES - 1).at(-1) : null
    return g.membres.map((ev) => ({ ...ev, voies: g.voies.length, groupe: rang, caches: ev === porteur ? caches : [] }))
  })
}

/** R3-120 — Jour ET Semaine : deux blocs qui se chevauchent se rangent côte à côte en deux voies ÉGALES (comme Apple
 *  Calendrier et Notion Calendar) et ne se recouvrent jamais. La cascade décalée de 10 % de la passe visuelle n° 7
 *  recouvrait le titre du premier bloc ; la Semaine garantit désormais des colonnes de jour d'au moins 120 px
 *  (`colonnesSemaine`), assez pour deux voies lisibles. */
function position(ev, debutGrille, finGrille) {
  const debut = Math.max(ev.debut, debutGrille * 60)
  const fin = Math.min(ev.fin, finGrille * 60)
  const style = {
    top: `calc(var(--tch-heure-h) * ${(debut - debutGrille * 60) / 60} + 1px)`,
    height: `calc(var(--tch-heure-h) * ${Math.max(fin - debut, 15) / 60} - 2px)`,
  }
  if (ev.voies >= 2) {
    if (ev.voie === 0) style.right = 'calc(50% + 1px)'
    else style.left = 'calc(50% + 1px)'
  }
  return style
}

/** Classes d'un bloc : `court` (≤ 30 min), `h1` (≤ 1 h), `en-voies` (il partage sa colonne avec un autre bloc). */
const classesBloc = (ev) => [
  ev.fin - ev.debut <= COURT ? 'court' : (ev.fin - ev.debut <= 60 ? 'h1' : ''),
  ev.voies >= 2 ? 'en-voies' : '',
]

/** TT-62 — glisser un bloc À LA SOURIS (jamais au doigt ni au clavier, qui gardent « Déplacer » et la fiche). La tâche saisie
 *  est retenue hors de React, sans rendu (même raison que R3-120), avec l'écart entre le pointeur et le haut du bloc. La
 *  COLONNE reçoit le dépôt — sur un vide comme sur un bloc — et pose le haut du bloc au quart d'heure le plus proche. */
const PAS_GLISSER = 15
const aLaSouris = () => Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches)

function glisserBloc(saisie, item) {
  return {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer?.setData('text/plain', item.titre) // Firefox n'amorce aucun glisser sans donnée
      saisie.current = { item, ecart: e.clientY - e.currentTarget.getBoundingClientRect().top }
    },
    onDragEnd: () => { saisie.current = null },
  }
}

function depotDeBloc(saisie, jour, debut, fin, onPoser) {
  return {
    onDragOver: (e) => { if (saisie.current) e.preventDefault() },
    onDropCapture: (e) => {
      if (!saisie.current) return // une tâche venue de « À placer » : le créneau s'en charge
      e.preventDefault()
      e.stopPropagation()
      const { item, ecart } = saisie.current
      saisie.current = null
      const colonne = e.currentTarget
      colonne.querySelectorAll('[data-survol]').forEach((c) => { delete c.dataset.survol })
      const boite = colonne.getBoundingClientRect()
      const brut = debut * 60 + ((e.clientY - ecart - boite.top) / boite.height) * (fin - debut) * 60
      const m = Math.min(fin * 60 - PAS_GLISSER, Math.max(debut * 60, Math.round(brut / PAS_GLISSER) * PAS_GLISSER))
      if (jour === item.jour_prevu && m === enMinutes(item.heure_debut)) return // lâché à sa place
      onPoser(item, jour, enHeure(m))
    },
  }
}

/** regles.md §1.7 — tirer le BAS d'un bloc à la souris change sa durée, par pas de 15 min dans [15, 960] ; au doigt et au clavier
 *  la fiche et « 30 min · 1 h · 2 h » la changent. Rien n'est rendu pendant le geste : le bloc suit le pointeur, la poignée dit la
 *  durée (`data-duree`), et la page n'écrit qu'au lâcher. Échap abandonne. La mesure est prise dans la COLONNE : la grille peut
 *  défiler pendant le geste. */
const DUREE_MINI = 15
const DUREE_MAXI = 960
function etirerBloc(e, item, heures, onEtirer) {
  if (e.button !== 0) return
  e.stopPropagation()
  const poignee = e.currentTarget
  const bloc = poignee.parentElement
  const colonne = bloc.closest('.ag-colonne')
  const auPointeur = (y) => y - colonne.getBoundingClientRect().top
  const minuteParPixel = (heures * 60) / colonne.getBoundingClientRect().height
  const depart = auPointeur(e.clientY)
  const initiale = item.estimation_minutes || DUREE_DEFAUT
  const hauteur = bloc.style.height
  let minutes = initiale
  const suivre = (m) => {
    const brut = initiale + (auPointeur(m.clientY) - depart) * minuteParPixel
    minutes = Math.min(DUREE_MAXI, Math.max(DUREE_MINI, Math.round(brut / PAS_GLISSER) * PAS_GLISSER))
    if (Math.abs(auPointeur(m.clientY) - depart) < 4) minutes = initiale // un simple clic ne change rien
    poignee.dataset.duree = dureeTexte(minutes)
    bloc.style.height = `calc(var(--tch-heure-h) * ${minutes / 60} - 2px)`
  }
  const finir = (garder) => {
    window.removeEventListener('pointermove', suivre)
    window.removeEventListener('pointerup', lacher)
    window.removeEventListener('pointercancel', abandonner)
    window.removeEventListener('keydown', surEchap, true)
    delete poignee.dataset.duree
    bloc.style.height = hauteur
    if (garder && minutes !== initiale) onEtirer(item, minutes)
  }
  const lacher = () => finir(true)
  const abandonner = () => finir(false)
  const surEchap = (k) => { if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); finir(false) } }
  window.addEventListener('pointermove', suivre)
  window.addEventListener('pointerup', lacher)
  window.addEventListener('pointercancel', abandonner)
  window.addEventListener('keydown', surEchap, true)
}

/** `mousedown` refusé : sinon le navigateur commence le glisser du bloc entier et coupe le geste (`pointercancel`). */
function PoigneeDuree({ item, heures, onEtirer }) {
  return (
    <span className="ag-etirer" aria-hidden="true" onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => etirerBloc(e, item, heures, onEtirer)} />
  )
}

function BlocTache({ ev, style, choisi, deplacable = false, glisser = null, heures, onEtirer = null, onAppuiLong = null, onCocher, onOuvrir, onDeplacer }) {
  const { item } = ev
  // textes.md §2.8 « iPhone : bloc → Déplacer → créneau » : l'appui long choisit le bloc, le créneau touché ensuite le reprend
  const appui = useAppuiLong(() => onAppuiLong?.(item), { clicDroit: false })
  const fait = item.statut === 'fait'
  const plage = ev.sansDuree ? `${heure(item.heure_debut)} · durée non estimée` : ev.plage
  const classes = ['bloc', ...classesBloc(ev), fait ? 'fait-bloc' : '', choisi ? 'choisi' : '',
    item.essentielle ? 'essentielle' : '', ev.caches.length ? 'a-plus' : '', deplacable ? 'deplacable' : ''].filter(Boolean).join(' ')
  return (
    <div className={classes} data-p={item.projet?.couleur || undefined} style={style} data-bloc={item.id} {...glisser}
      {...(onAppuiLong ? appui.gestes : null)}>
      <button
        type="button"
        className="ag-bc"
        role="checkbox"
        aria-checked={fait}
        aria-label={`Fait : ${item.titre}`}
        onClick={() => onCocher?.(item)}
      >
        <Check aria-hidden="true" />
      </button>
      {/* R3-132 — en mode « placer » (une tâche est choisie), toucher un bloc déjà posé le DÉPLACE (il devient la tâche choisie) ;
          sinon il ouvre sa fiche. Le nom accessible dit le geste et garde le titre et la plage visibles. */}
      <button type="button" className="ag-bt" aria-label={deplacable ? `Déplacer ${item.titre} · ${plage}` : undefined}
        onClick={() => {
          if (deplacable) { onDeplacer?.(item); return }
          retenirApercu(item) // la fiche s'ouvre à l'instant sur cet aperçu (titre, jour, heure, ★), comme depuis une liste
          onOuvrir?.(item)
        }}>
        <b>{item.titre}</b>
        <small className="chiffres">{plage}</small>
      </button>
      {item.essentielle ? <Star className="i i-14 etoile" role="img" aria-label="Essentielle" /> : null}
      {onEtirer ? <PoigneeDuree item={item} heures={heures} onEtirer={onEtirer} /> : null}
    </div>
  )
}

/** R2-112 — l'adresse d'un rendez-vous (si l'agenda en sert une) ne devient un lien que si elle est http(s). */
const adresseSure = (url) => (/^https?:\/\//i.test(String(url ?? '')) ? url : null)

/** R3-133 — la bulle s'ouvre sous le bloc ; si elle déborderait du bas de l'écran (fin de journée), elle se RETOURNE vers le
 *  haut (son bas sur le bas du bloc). Mesure du rendu réel, avant la peinture ; la classe est posée sur le nœud (React ne la
 *  touche pas : `className` ne change pas). */
function Bulle({ style, versGauche, children, ...reste }) {
  const noeud = useRef(null)
  useLayoutEffect(() => {
    const b = noeud.current
    const r = b.getBoundingClientRect()
    if (r.bottom > window.innerHeight - 8 && r.height <= r.top) b.classList.add('vers-haut')
  }, [])
  return (
    <div ref={noeud} className={versGauche ? 'ag-bulle vers-gauche' : 'ag-bulle'} style={{ top: style.top, '--h-bloc': style.height }} {...reste}>
      {children}
    </div>
  )
}

/** « +{n} » — les éléments d'un chevauchement au-delà de deux voies : un bouton, qui les liste (toucher une tâche l'ouvre). */
function Reste({ ev, style, ouvert, versGauche, onBasculer, onOuvrir }) {
  return (
    <>
      <div className="ag-plus-cadre" style={style}>
        <button type="button" className="ag-plus chiffres" aria-expanded={ouvert} aria-label={`+${ev.caches.length} de plus`} onClick={onBasculer}>
          {`+${ev.caches.length}`}
        </button>
      </div>
      {ouvert ? (
        <Bulle style={style} versGauche={versGauche} role="group" aria-label={`+${ev.caches.length} de plus`}>
          {ev.caches.map((cache) => {
            const texte = `${cache.plage} · ${cache.item.titre}`
            if (cache.type === 'externe') return <p key={cache.cle}>{texte}</p>
            return (
              <button key={cache.cle} type="button" onClick={() => { retenirApercu(cache.item); onOuvrir?.(cache.item) }}>{texte}</button>
            )
          })}
        </Bulle>
      ) : null}
    </>
  )
}

function BlocExterne({ ev, style, ouvert, versGauche, onBasculer }) {
  const { item, plage } = ev
  const adresse = adresseSure(item.url)
  const classes = ['bloc', 'erp', 'ag-externe', ...classesBloc(ev)].filter(Boolean).join(' ')
  return (
    <>
      <button
        type="button"
        className={classes}
        style={style}
        aria-expanded={ouvert}
        aria-label={`${item.titre} · ${plage} · ${item.agenda}`}
        onClick={onBasculer}
      >
        {/* TT-113 — le calendrier dit « rendez-vous » sans la couleur (en Semaine, la case des tâches est masquée) */}
        <b><CalendarDays className="i i-14 ag-rdv" aria-hidden="true" />{item.titre}</b>
        <small className="chiffres">{plage}</small>
        <span className="ag-agenda">{item.agenda}</span>
      </button>
      {ouvert ? (
        <Bulle style={style} versGauche={versGauche} role="status">
          {`${item.titre} · ${plage} · ${item.agenda}`}
          {adresse ? (
            <>
              {' · '}
              <a href={adresse} target="_blank" rel="noopener noreferrer">Ouvrir dans ton agenda d&apos;origine</a>
            </>
          ) : null}
        </Bulle>
      ) : null}
    </>
  )
}

/** TT-106 — les bornes (heures pleines) de la grille : `debut`–`fin`, élargies seulement si un bloc ou un rendez-vous en sort. */
function bornes(jours, debut, fin) {
  const tout = jours.flatMap(evenements)
  return [
    Math.min(debut, ...tout.filter((ev) => !ev.suite).map((ev) => Math.floor(ev.debut / 60))),
    Math.min(24, Math.max(fin, ...tout.map((ev) => Math.ceil(ev.fin / 60)))),
  ]
}

/** R2-107 — les heures (en minutes) où un créneau vide est offert : toutes, ou (`libres`) seulement celles qui ne
 *  tombent pas SOUS un bloc ou un rendez-vous (un créneau caché sous un bloc ne se voit ni ne se touche). */
function heuresOffertes(jour, debut, fin, pas, libres) {
  const occupes = libres ? evenements(jour) : []
  const heures = []
  for (let m = debut * 60; m < fin * 60; m += pas) {
    if (!occupes.some((ev) => ev.debut <= m && m < ev.fin)) heures.push(m)
  }
  return heures
}

/** R3-120 — un glisser qui passe sur un créneau le surligne SANS état React (aucun rendu pendant un glisser : le
 *  navigateur annule un glisser dont la page se redessine à son début) ; l'attribut part à la sortie ou au dépôt. */
const survolerCreneau = (e, oui) => {
  if (oui) e.currentTarget.dataset.survol = 'oui'
  else delete e.currentTarget.dataset.survol
}

function Creneaux({ jour, debut, heures, pas, plusieurs, placement, onDepot, arret, onArret, onCreneau }) {
  const verbe = placement ? 'Placer' : 'Ajouter'
  // `onDepot(jour, 'HH:MM')` : la page sait quelle tâche on glisse ; le dépôt marche sans que la tâche soit « choisie »
  const deposer = onDepot ?? placement?.onPoser
  return heures.map((m) => {
    const h = enHeure(m)
    const libelle = `${verbe} à ${h}`
    return (
      <button
        key={m}
        type="button"
        className={placement ? 'ag-creneau-vide cible' : 'ag-creneau-vide'}
        data-m={m}
        tabIndex={arret.jour === jour.jour && arret.m === m ? 0 : -1}
        style={{
          top: `calc(var(--tch-heure-h) * ${(m - debut * 60) / 60})`,
          height: `calc(var(--tch-heure-h) * ${pas / 60})`,
        }}
        aria-label={plusieurs ? `${libelle} · ${plusieurs}` : libelle}
        onFocus={() => onArret({ jour: jour.jour, m })}
        onClick={() => (placement ? placement.onPoser(jour.jour, h) : onCreneau?.(jour.jour, h))}
        onDragOver={deposer ? (e) => e.preventDefault() : undefined}
        onDragEnter={deposer ? (e) => survolerCreneau(e, true) : undefined}
        onDragLeave={deposer ? (e) => survolerCreneau(e, false) : undefined}
        onDrop={deposer ? (e) => { e.preventDefault(); survolerCreneau(e, false); deposer(jour.jour, h) } : undefined}
      >
        <span>{libelle}</span>
      </button>
    )
  })
}

/** TT-85 — minutes depuis minuit à Casablanca, jamais à l'horloge de l'appareil (un téléphone resté en UTC+1). */
const minutesMaroc = (instant) => {
  const [h, min] = heureMaroc(instant).split(':').map(Number)
  return h * 60 + min
}

function Maintenant({ maintenant, debut, fin }) {
  if (!maintenant) return null
  const m = minutesMaroc(maintenant)
  if (m < debut * 60 || m > fin * 60) return null
  return (
    <div className="maintenant" style={{ top: `calc(var(--tch-heure-h) * ${(m - debut * 60) / 60})` }}>
      <span className="maintenant-heure chiffres">{enHeure(m)}</span>
    </div>
  )
}

/** R3-131 — dans la Semaine l'heure courante s'écrit UNE fois, dans la gouttière des heures, à la hauteur de la ligne « maintenant »
 *  (comme Apple Calendrier) : posée à gauche de la colonne d'aujourd'hui elle tombait sur la colonne de la veille, par-dessus
 *  un bloc. La Semaine masque donc `.maintenant-heure` (agenda.css) ; le Jour garde la sienne. */
function EtiquetteMaintenant({ maintenant, debut, fin }) {
  const m = minutesMaroc(maintenant)
  if (m < debut * 60 || m > fin * 60) return null
  return (
    <span className="maintenant-gouttiere chiffres" style={{ top: `calc(var(--tch-heure-h) * ${(m - debut * 60) / 60})` }}>{enHeure(m)}</span>
  )
}

/** PT-12 — pendant le Ramadan, un voile sur les heures hors de la fenêtre d'appels (`appels_ramadan`) : sous les créneaux, sans
 *  toucher à rien — on peut toujours y ajouter, y placer, y glisser. La phrase, elle, est dans la page. */
function HorsAppels({ plage, debut, fin }) {
  const de = enMinutes(plage?.debut)
  const a = enMinutes(plage?.fin)
  if (de === null || a === null) return null
  const voile = (du, au) => {
    const haut = Math.max(du, debut * 60)
    const bas = Math.min(au, fin * 60)
    return bas > haut ? (
      <span key={du} className="ag-hors-appels" aria-hidden="true"
        style={{ top: `calc(var(--tch-heure-h) * ${(haut - debut * 60) / 60})`, height: `calc(var(--tch-heure-h) * ${(bas - haut) / 60})` }} />
    ) : null
  }
  return [voile(0, de), voile(a, JOURNEE)]
}

function Colonne({ jour, nomJour, props, versGauche = false }) {
  const { aujourdhui, maintenant, debut, fin, pas, placement, onDepot, choisi, onCreneau, onCocher, onOuvrir, onDeplacer } = props
  const { saisie, onGlisserBloc, onEtirerBloc, onAppuiLong } = props
  const heures = props.heuresParJour[jour.jour]
  const [ouvert, setOuvert] = useState(null)
  const repos = !jour.ouvre || jour.ferie
  const disposes = disposer(evenements(jour).filter((ev) => ev.fin > debut * 60)).filter((ev) => ev.voie < VOIES_VISIBLES)
  const basculer = (cle) => setOuvert((actuel) => (actuel === cle ? null : cle))
  return (
    <div
      className={['agenda-grille', 'ag-colonne', props.plusieurs ? 'semaine-col' : '', repos ? 'repos-col' : ''].filter(Boolean).join(' ')}
      style={{ height: `calc(var(--tch-heure-h) * ${fin - debut})` }}
      data-jour={jour.jour}
      {...(onGlisserBloc ? depotDeBloc(saisie, jour.jour, debut, fin, onGlisserBloc) : null)}
    >
      <HorsAppels plage={jour.appels_ramadan} debut={debut} fin={fin} />
      <Creneaux
        jour={jour} debut={debut} heures={heures} pas={pas} plusieurs={props.plusieurs ? nomJour : ''}
        placement={placement} onDepot={onDepot} arret={props.arret} onArret={props.onArret} onCreneau={onCreneau}
      />
      {disposes.map((ev) => {
        const style = position(ev, debut, fin)
        if (ev.type === 'externe') {
          return (
            <BlocExterne
              key={ev.cle} ev={ev} style={style} ouvert={ouvert === ev.cle} versGauche={versGauche}
              onBasculer={() => basculer(ev.cle)}
            />
          )
        }
        const ouvertAuGeste = !ev.suite && ev.item.statut !== 'fait' // un bloc fini, ou la suite de la veille, ne bouge pas
        return (
          <BlocTache key={ev.cle} ev={ev} style={style} choisi={choisi === ev.item.id}
            heures={fin - debut} onEtirer={ouvertAuGeste && aLaSouris() ? onEtirerBloc : null}
            onAppuiLong={ouvertAuGeste && !placement ? onAppuiLong : null}
            glisser={onGlisserBloc && ouvertAuGeste && aLaSouris() ? glisserBloc(saisie, ev.item) : null}
            deplacable={Boolean(placement && onDeplacer)} onCocher={onCocher} onOuvrir={onOuvrir} onDeplacer={onDeplacer} />
        )
      })}
      {disposes.filter((ev) => ev.caches.length).map((ev) => (
        <Reste key={`reste:${ev.cle}`} ev={ev} style={position(ev, debut, fin)} ouvert={ouvert === `reste:${ev.cle}`} versGauche={versGauche}
          onBasculer={() => basculer(`reste:${ev.cle}`)} onOuvrir={onOuvrir} />
      ))}
      {jour.jour === aujourdhui ? <Maintenant maintenant={maintenant} debut={debut} fin={fin} /> : null}
    </div>
  )
}

/** « mar. 17 » → « mar. » + chiffre en gras (tête de colonne de la Semaine). */
function TeteJour({ nom }) {
  const [abr, ...reste] = String(nom).split(' ')
  return reste.length ? <>{abr} <b>{reste.join(' ')}</b></> : <b>{abr}</b>
}

/** R3-121 — l'en-tête d'un jour PASSÉ dit ce qui y a été fait : « {n} faites », le nombre servi (`faites_nb`, la même
 *  somme que Mon rythme) ; jamais deviné, jamais dans une colonne étroite (jour non travaillé vide). */
function faitesDuJour(jour, aujourdhui, etroit) {
  // R4-40 — « 0 faite » ne dit rien (et répété sur chaque jour passé vide, il alourdit la rangée) : seulement un compte > 0
  if (etroit || jour.jour >= aujourdhui || !Number.isInteger(jour.faites_nb) || jour.faites_nb < 1) return ''
  return `${jour.faites_nb} ${jour.faites_nb >= 2 ? 'faites' : 'faite'}`
}

/** R3-120 (passe visuelle n° 36 reprise) — colonnes de la Semaine : gouttière des heures de 56 px, chaque jour travaillé
 *  d'AU MOINS 120 px (un titre lisible, deux voies côte à côte), un jour non travaillé étroit (56 px, à demi-part)
 *  seulement s'il est VIDE — un week-end qui porte une tâche, un rendez-vous ou une échéance garde une colonne entière
 *  (R2-108). La rangée « Toute la journée » suit les mêmes colonnes (`subgrid`). */
const jourEtroit = (j) => j.ouvre === false
  && !['blocs', 'sans_heure', 'echeances', 'toute_la_journee', 'externes'].some((cle) => j[cle]?.length)
  && !(j.faites_nb > 0) // R3-125 : un week-end où il a travaillé garde une colonne entière
const colonnesSemaine = (jours) => ['56px', ...jours.map((j) => (jourEtroit(j) ? 'minmax(56px, 0.5fr)' : 'minmax(120px, 1fr)'))].join(' ')

/**
 * `jours` : les jours d'`agenda.json` ; `nomsJours` : `{iso: « mar. 17 »}` (tête de la Semaine) ;
 * `placement` : `{ onPoser(jour, 'HH:MM') }` pendant « Placer à une heure » (TCH105), sinon nul ;
 * `onDepot(jour, 'HH:MM')` : le dépôt d'une tâche glissée depuis « À placer » (R3-120), accepté sans état « placement » ;
 * `ligneJournee` : la rangée « Toute la journée » de la Semaine, posée sous la tête des jours, dans la grille ;
 * `onGlisserBloc(item, jour, 'HH:MM')` : un bloc glissé à la souris vers une autre heure (TT-62) ;
 * `onGlisserBloc(item, jour, null)` : lâché dans la rangée « Toute la journée » (`data-journee`), le bloc perd son heure ;
 * `onEtirerBloc(item, minutes)` : le bas d'un bloc tiré à la souris ; `onAppuiLong(item)` : un bloc tenu au doigt ;
 * `creneauxLibres` : n'offrir aucun créneau sous un bloc ou un rendez-vous (R2-107 ; l'Agenda le demande).
 */
/** R2-107 — au clavier la grille est UN seul arrêt de Tab (créneau d'arrêt, `tabIndex=0`) ; ↑ ↓ passent d'un créneau à
 *  l'autre dans le jour, ← → au même moment du jour voisin, Début / Fin aux bouts. Entrée ou Espace le valident (bouton). */
function surTouche(e) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const creneau = e.target?.closest?.('.ag-creneau-vide')
  const colonne = creneau?.closest('.ag-colonne')
  if (!colonne) return
  const dans = (col) => [...col.querySelectorAll('.ag-creneau-vide')]
  let suivant = null
  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    const liste = dans(colonne)
    const rang = liste.indexOf(creneau)
    suivant = { ArrowDown: liste[rang + 1], ArrowUp: liste[rang - 1], Home: liste[0], End: liste[liste.length - 1] }[e.key]
  } else if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const colonnes = [...colonne.parentElement.querySelectorAll('.ag-colonne')]
    const voisine = colonnes[colonnes.indexOf(colonne) + (e.key === 'ArrowRight' ? 1 : -1)]
    const m = Number(creneau.dataset.m)
    suivant = voisine ? dans(voisine).reduce((meilleur, c) => (
      !meilleur || Math.abs(Number(c.dataset.m) - m) < Math.abs(Number(meilleur.dataset.m) - m) ? c : meilleur), null) : null
  }
  if (!suivant) return
  e.preventDefault()
  suivant.focus()
}

/** Défile la grille de `delta` px (instantané). À part : le lint des hooks refuse qu'un hook modifie un nœud lu de son argument. */
function decaler(cadre, delta) { cadre.scrollTop += delta }

/** R4-40 / TT-61 — au bureau, la grille s'ouvre PRÈS DE MAINTENANT : ELLE défile (une fois, au montage), dans son propre
 *  cadre (agenda.css), pour que la ligne « maintenant » tombe à 40 % de sa hauteur — la page ne bouge pas : titre et
 *  « Jour / Semaine / Mois » restent à l'écran. Ni sur iPhone (la page défile), ni sans « aujourd'hui » (pas de ligne). */
function useOuvrirPresDeMaintenant(racine) {
  useLayoutEffect(() => {
    const grille = racine.current
    const ligne = grille?.querySelector('.maintenant')
    if (!ligne || !window.matchMedia?.('(min-width: 769px)').matches) return
    const cadre = grille.getBoundingClientRect()
    const r = ligne.getBoundingClientRect()
    const enteteGrille = grille.querySelector('.semaine-tete')?.firstElementChild?.getBoundingClientRect().height ?? 0
    const haut = cadre.top + enteteGrille + 24
    const bas = cadre.bottom - 96
    if (r.top >= haut && r.top <= bas) return // déjà en vue : on ne bouge rien
    decaler(grille, r.top - (cadre.top + (cadre.height - enteteGrille) * 0.4 + enteteGrille))
  }, [racine])
}

export default function GrilleAgenda({
  jours, aujourdhui, maintenant = null, debut: debutVoulu = 7, fin: finVoulue = 21, pas = 30, nomsJours = {},
  placement = null, onDepot = undefined, choisi = null, ligneJournee = null, creneauxLibres = false, onCreneau, onCocher, onOuvrir,
  onDeplacer = undefined, onGlisserBloc = undefined, onEtirerBloc = undefined, onAppuiLong = undefined,
}) {
  const racine = useRef(null)
  const saisie = useRef(null) // TT-62 — le bloc en cours de glisser (d'une colonne à l'autre en Semaine)
  useOuvrirPresDeMaintenant(racine)
  const plusieurs = jours.length > 1
  const [debut, fin] = bornes(jours, debutVoulu, finVoulue)
  const heures = []
  for (let h = debut; h < fin; h += 1) heures.push(h)
  const heuresParJour = Object.fromEntries(jours.map((j) => [j.jour, heuresOffertes(j, debut, fin, pas, creneauxLibres)]))
  // l'arrêt de Tab : le dernier créneau focalisé s'il existe encore, sinon le premier créneau offert
  const [dernier, setDernier] = useState(null)
  const premier = jours.map((j) => ({ jour: j.jour, m: heuresParJour[j.jour][0] })).find((c) => c.m !== undefined) ?? { jour: null, m: null }
  const arret = dernier && heuresParJour[dernier.jour]?.includes(dernier.m) ? dernier : premier
  const props = {
    aujourdhui, maintenant, debut, fin, pas, placement, onDepot, choisi, onCreneau, onCocher, onOuvrir, onDeplacer, plusieurs,
    heuresParJour, arret, onArret: setDernier, saisie, onGlisserBloc, onEtirerBloc, onAppuiLong,
  }
  // le dépôt sur la rangée « Toute la journée » : un bloc de la grille, ou une tâche glissée depuis « À placer »
  const caseJournee = (e) => (onGlisserBloc ? e.target.closest?.('[data-journee]') : null)
  const deposerSansHeure = (e) => {
    const jour = caseJournee(e)?.dataset.journee
    if (!jour) return
    e.preventDefault()
    const item = saisie.current?.item
    saisie.current = null
    if (item) onGlisserBloc(item, jour, null)
    else onDepot?.(jour, null)
  }
  return (
    <div ref={racine} className={plusieurs ? 'semaine grille-agenda chiffres' : 'agenda grille-agenda chiffres'}
      style={plusieurs ? { gridTemplateColumns: colonnesSemaine(jours) } : undefined} onKeyDown={surTouche}
      onDragOver={(e) => { if (caseJournee(e)) e.preventDefault() }} onDrop={deposerSansHeure}>
      {plusieurs ? (
        <div className="semaine-tete">
          <div />
          {jours.map((j) => {
            const faites = faitesDuJour(j, aujourdhui, jourEtroit(j))
            return (
              <div
                key={j.jour}
                className={[!j.ouvre || j.ferie ? 'repos' : '', jourEtroit(j) ? 'etroit' : ''].filter(Boolean).join(' ') || undefined}
                aria-current={j.jour === aujourdhui ? 'date' : undefined}
              >
                <TeteJour nom={nomsJours[j.jour] ?? j.jour} />
                {j.ferie ? <small className="ag-ferie">Férié</small> : null}
                {faites ? <small className="ag-faites chiffres">{faites}</small> : null}
              </div>
            )
          })}
        </div>
      ) : null}
      {plusieurs ? ligneJournee : null}
      <div className="agenda-heures" aria-hidden="true">
        {heures.map((h) => <div key={h}>{`${deux(h)}:00`}</div>)}
        {plusieurs && maintenant && jours.some((j) => j.jour === aujourdhui)
          ? <EtiquetteMaintenant maintenant={maintenant} debut={debut} fin={fin} /> : null}
      </div>
      {/* R2-112 — la bulle d'un rendez-vous des colonnes de droite s'ouvre vers la gauche : jamais coupée par l'écran */}
      {jours.map((j, rang) => (
        <Colonne key={j.jour} jour={j} nomJour={nomsJours[j.jour] ?? j.jour} props={props} versGauche={rang >= jours.length / 2} />
      ))}
    </div>
  )
}
