// WR10 — Planification & logistique chantiers/interventions : câble les
// endpoints de scheduling/logistique qui n'avaient aucune UI. Regroupe en
// onglets le calendrier dispatch techniciens (FG68), « ma tournée » (FG73),
// le plan de charge / conflits / nivellement (FG299-301), le planning
// camionnettes (FG303) et deux outils par chantier (suggestion de régime
// loi 82-21 N43 + génération des interventions standard FG79). La synthèse
// coût/marge (FG71, INTERNE admin-only) vit dans un onglet séparé, jamais
// exposée hors du rôle admin. SOLMVP41 — le Gantt multi-chantier (FG74) est
// parti : il dépendait de `features/gestion_projet/gantt` (Groupe SOLMVP).
//
// Ne touche PAS à InstallationDetail.jsx / InstallationsPage.jsx (Group CH
// possède la refonte du statut/stepper) : ce module est une surface neuve,
// autonome, réutilisant le kit ui/ existant (Card, Tabs, DataTable, Select…).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor,
  useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import { useHasPermission, useIsAdmin, useIsAdminOrResponsable, useCanListAssignableUsers, useEstTechnicien } from '../../hooks/useHasPermission'
import { Link } from 'react-router-dom'
import crmApi from '../../api/crmApi'
import useDroitMetier from '../../features/sav/useDroitMetier'
import useLitChantiers from '../../features/installations/useLitChantiers'
import { ecritureOuverte } from '../../features/installations/ecritures'
import {
  CalendarRange, Navigation, Users, AlertTriangle, Scale, Truck,
  Wrench, Gauge, GripVertical, ChevronDown,
} from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import fetchAllPages from '../../utils/fetchAllPages'
import toutesLesPages from '../parametres/toutesLesPages'
import {
  CardHeader, CardTitle, CardDescription, Badge, Spinner, EmptyState, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
  Input, Button, toast,
  // APX28 — confirmation avant d'écrire un créneau (fenêtre de RDV client).
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
  CarteContenu,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '../../ui'
// APX28 — mobile = grille en lecture seule (aucun glisser-déposer au pouce).
import { useIsMobile } from '../../ui/ResponsiveDialog'
// APX29 — carte + liste des arrêts, partagée avec « Ma journée ».
import TourneeStops from '../../features/installations/TourneeStops'
import { toastWithUndo } from '../../lib/toast'
import { formatDate } from '../../lib/format'
import { HEURE_DEBUT, HEURE_FIN, NON_ASSIGNE, SLOT_PX, blocGeometry, chevauchements, colKey, deuxChiffres, moveInterventionLocal, payloadDeplacement } from './PlanificationPage.helpers'
import {
  jourFr, abrege, quantieme, moisFr, majuscule, minuscule, decaler, dateLongue, kwc, pluriel, norme, correspond, lundiDe, jalonsAvant, jalonsLus, jalonDeplace, joursOuverts, nomJalon, jugerRemede, NON_COMMENCEES, remedesDe, titreMois, moisVoisin, absencesDeLaLigne, conflitsDe, sansMotifs, placerCartes, joursSansDate, joursSuivis, joursDeplaces, dejaPris, direPris, duAu, cleLigne, ligneVisee, direAbsences, direPlaces, prenomDe, compteDuPropose, enPersonnes, raisonRemede, phraseConflit, bandeMeteo,
  refusServeur, auLarge, direArret, direRelus, direSansMessage, joursPerimes,
} from './PlanningSemaine.helpers'
import { Alerte, BandeEquipe, BandeMeteo, Coche, PiedAPlacer, PlanningCarte, PlanningMois } from './PlanningSemaine.vues'
import RechercheAilleurs from './PlanningRecherche'
import DialoguePosition from './PlanningPosition'
import { dateDuJourMaroc, heureMaroc, todayLocalIso } from '../../lib/dateLocale'
import { TableauLignes } from '../../ui/TableauDefilant'
// Après la planification : le message au client, prêt, jamais envoyé seul.
import ApercuWhatsAppDialog from '../../components/ApercuWhatsAppDialog'
import { useCadrePlein } from '../../features/installations/coque/contexteCoque'
import { ActionEnteteModule, AJourModule, DansEnteteModule, ChampRechercheModule } from '../../features/installations/coque/EnteteModule'

function todayISO() {
  return todayLocalIso()
}

function mondayOf(date) {
  const d = new Date(date)
  const day = (d.getDay() + 6) % 7 // 0 = lundi
  d.setDate(d.getDate() - day)
  return d
}

function isoOf(d) { return todayLocalIso(d) }

function defaultWeek() {
  const today = dateDuJourMaroc()
  const debut = mondayOf(today)
  const fin = new Date(debut)
  fin.setDate(fin.getDate() + 6)
  return { debut: isoOf(debut), fin: isoOf(fin) }
}

 // 1 h = 44 px (une cible de dépôt tactile ≥ 44 px)
const HEURES = Array.from(
  { length: HEURE_FIN - HEURE_DEBUT }, (_, i) => HEURE_DEBUT + i)
// Hauteurs FIXES de l'en-tête de colonne et de la bande « Sans créneau » : la
// gouttière des heures se cale dessus, sinon les libellés dérivent dès qu'une
// colonne a plus d'interventions sans horaire qu'une autre.
const ENTETE_PX = 68
const BANDE_PX = 88
const GUTTER_TOP_PX = ENTETE_PX + BANDE_PX + 2 

// Carte intervention draggable — l'original reste en place (fantôme) pendant
// que le DragOverlay suit le pointeur.
function DispatchCard({ iv, technicienId, conflit = false, compact = false, style, draggable: ouvert = true }) {
  // La route de CETTE intervention la refuserait : ni poignée, ni glisser.
  const draggable = ouvert && ecritureOuverte(iv, 'redater')
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `iv-${iv.id}`,
    data: { iv, fromTechnicien: technicienId },
    disabled: !draggable,
  })
  const titre = iv.installation_reference ?? `#${iv.id}`
  const fenetre = iv.fenetre_debut
    ? `${String(iv.fenetre_debut).slice(0, 5)}${iv.fenetre_fin ? `–${String(iv.fenetre_fin).slice(0, 5)}` : ''}`
    : null
  return (
    <div ref={setNodeRef} style={style}
      data-testid={`iv-${iv.id}`}
      data-conflit={conflit ? 'true' : undefined}
      className={[
        'flex items-center gap-2 overflow-hidden rounded border px-2 py-1.5 text-sm',
        conflit
          ? 'border-destructive bg-destructive/10 text-destructive-foreground'
          : 'border-border bg-card',
        isDragging ? 'opacity-40' : '',
        compact ? 'text-xs' : '',
      ].join(' ')}
      title={[iv.client_nom, titre, fenetre ?? formatDate(iv.date_prevue), conflit && 'chevauchement de créneau'].filter(Boolean).join(' — ')}>
      {draggable && (
        <button type="button" {...listeners} {...attributes}
          className="shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-label={`Déplacer l'intervention ${titre}`}>
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      )}
      {/* Le CLIENT d'abord, sur sa ligne : la référence en tête mangeait toute la largeur (« CHT-20261… »). */}
      <span className="flex min-w-0 flex-1 flex-col leading-tight" data-testid={`iv-libelle-${iv.id}`}>
        <span className={`font-semibold ${style ? 'truncate' : 'line-clamp-2 break-words'}`}>{iv.client_nom ?? 'Client à renseigner'}</span>
        <span className="truncate text-[11px] text-muted-foreground">{titre}</span>
        {/* À droite du nom, la date ne lui laissait qu'une lettre dans une colonne de 160 px. */}
        <span className="truncate text-[11px] text-muted-foreground">{fenetre ?? formatDate(iv.date_prevue)}</span>
      </span>
      {conflit && <AlertTriangle className="size-3.5 shrink-0 text-destructive" aria-label="Conflit" />}
    </div>
  )
}

// APX28 — l'ancienne colonne-technicien en kanban (VX251) est remplacée par les
// colonnes de la grille horaire ci-dessous : même cible de dépôt « technicien
// seul » (bande « Sans créneau »), plus les cases d'heure.

// APX28 — une case d'heure de la grille : c'est ELLE la cible de dépôt qui
// donne un CRÉNEAU (et pas seulement un technicien).
function CaseHoraire({ techKey, heure }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${techKey}:${heure}` })
  return (
    <div ref={setNodeRef}
      data-testid={`slot-${techKey}-${heure}`}
      style={{ height: `${SLOT_PX}px` }}
      className={`border-t border-border/60 ${isOver ? 'bg-primary/15' : ''}`} />
  )
}

// APX28 — bande « Sans créneau » : les interventions dont l'heure n'est PAS
// connue (aucune fenêtre XFSM5 servie). Blocs séquencés à hauteur fixe — on ne
// les pose jamais sur l'axe à une heure inventée. Déposer ici = affectation au
// technicien seule (comportement VX251 d'origine, conservé).
function BandeSansCreneau({ techKey, interventions, draggable, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${techKey}` })
  return (
    <div ref={setNodeRef} data-testid={`sans-creneau-${techKey}`}
      style={{ height: `${BANDE_PX}px` }}
      className={`flex flex-col gap-1 overflow-y-auto border-b border-dashed border-border p-1 ${isOver ? 'bg-primary/10' : ''}`}>
      {interventions.length === 0 ? (
        <span className="px-1 py-2 text-[11px] text-muted-foreground">
          {draggable ? 'Déposez ici (sans créneau)' : 'Aucune intervention sans créneau'}
        </span>
      ) : children}
    </div>
  )
}

// APX28 — la grille du JOUR : axe 7 h → 19 h × colonnes techniciens.
function GrilleJour({ data, jour, estAujourdhui, draggable }) {
  const [h, min] = heureMaroc(new Date()).split(':').map(Number)
  const minutesMaintenant = h * 60 + min
  const ligneNow = estAujourdhui
    && minutesMaintenant >= HEURE_DEBUT * 60 && minutesMaintenant <= HEURE_FIN * 60
    ? ((minutesMaintenant - HEURE_DEBUT * 60) / 60) * SLOT_PX
    : null

  return (
    <div className="overflow-x-auto" data-testid="grille-jour" data-jour={jour}>
      <div className="flex min-w-max gap-2">
        {/* Gouttière des heures */}
        <div className="shrink-0" style={{ paddingTop: `${GUTTER_TOP_PX}px` }} aria-hidden="true">
          {HEURES.map((h) => (
            <div key={h} style={{ height: `${SLOT_PX}px` }}
              className="w-12 border-t border-transparent pr-2 text-right text-[11px] tabular-nums text-muted-foreground">
              {deuxChiffres(h)}:00
            </div>
          ))}
        </div>

        {(data ?? []).map((grp) => {
          const key = colKey(grp)
          const enConflit = chevauchements(grp.interventions)
          const surAxe = grp.interventions.filter((iv) => blocGeometry(iv))
          const sansCreneau = grp.interventions.filter((iv) => !blocGeometry(iv))
          return (
            <div key={key} className="w-56 shrink-0" data-testid={`col-${key}`}>
              <div style={{ height: `${ENTETE_PX}px` }}
                className="flex flex-col justify-center gap-1 rounded-t-lg border border-b-0 border-border bg-muted/40 px-2">
                <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {grp.technicien.nom}
                  <Badge tone="primary">{grp.interventions.length}</Badge>
                </span>
                {enConflit.size > 0 && (
                  <Badge tone="danger">
                    <AlertTriangle className="size-3" aria-hidden="true" />
                    {enConflit.size} en conflit
                  </Badge>
                )}
              </div>
              <div className="border-x border-border">
                <BandeSansCreneau techKey={key} interventions={sansCreneau} draggable={draggable}>
                  {sansCreneau.map((iv) => (
                    <DispatchCard key={iv.id} iv={iv} technicienId={key} compact
                      draggable={draggable} />
                  ))}
                </BandeSansCreneau>
              </div>
              <div className="relative border-x border-b border-border">
                {HEURES.map((h) => <CaseHoraire key={h} techKey={key} heure={h} />)}
                {ligneNow != null && (
                  <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-destructive"
                    style={{ top: `${ligneNow}px` }} data-testid="ligne-maintenant" aria-hidden="true" />
                )}
                {surAxe.map((iv) => {
                  const geo = blocGeometry(iv)
                  return (
                    <div key={iv.id} className="absolute inset-x-1"
                      style={{ top: `${geo.topPx}px`, height: `${geo.heightPx}px` }}>
                      <DispatchCard iv={iv} technicienId={key} compact
                        draggable={draggable}
                        conflit={enConflit.has(iv.id)}
                        style={{ height: '100%' }} />
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// APX28 — semaine CONDENSÉE : lignes = techniciens, colonnes = les 7 jours.
// Déposer une carte dans une case = changer de technicien ET/OU de jour.
// Une plage du 24 au 31 se montre en entier ; au-delà de deux semaines, l'écran le dit.
const JOURS_MAX = 14
function SemaineCondensee({ data, jours, draggable }) {
  return (
    <div className="overflow-x-auto" data-testid="grille-semaine">
      <div className="min-w-max">
        <div className="flex gap-2 pl-42">
          {jours.map((j) => (
            <div key={j.iso} className={`w-36 shrink-0 px-1 pb-1 text-center text-xs font-semibold ${j.aujourdhui ? 'text-primary' : 'text-muted-foreground'}`}>
              {j.label}{j.aujourdhui ? ' · aujourd’hui' : ''}
            </div>
          ))}
        </div>
        {(data ?? []).map((grp) => {
          const key = colKey(grp)
          return (
            <div key={key} className="flex gap-2 border-t border-border py-1">
              <div className="flex w-40 shrink-0 items-center gap-1.5 px-1 text-sm font-medium">
                <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{grp.technicien.nom}</span>
                <Badge tone="primary">{grp.interventions.length}</Badge>
              </div>
              {jours.map((j) => (
                <CaseJour key={j.iso} techKey={key} jour={j.iso}
                  interventions={grp.interventions.filter((iv) => iv.date_prevue === j.iso)}
                  draggable={draggable} />
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CaseJour({ techKey, jour, interventions, draggable }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${techKey}:${jour}` })
  return (
    <div ref={setNodeRef} data-testid={`day-${techKey}-${jour}`}
      className={`flex min-h-11 w-36 shrink-0 flex-col gap-1 rounded border border-dashed border-border p-1 ${isOver ? 'bg-primary/15' : ''}`}>
      {interventions.map((iv) => (
        <DispatchCard key={iv.id} iv={iv} technicienId={techKey} compact draggable={draggable} />
      ))}
    </div>
  )
}

function CalendrierTab() {
  // APX28 — deux vues : Jour (grille horaire) et Semaine condensée.
  const [mode, setMode] = useState('jour')
  const [jour, setJour] = useState(todayISO)
  const [range, setRange] = useState(defaultWeek)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeIv, setActiveIv] = useState(null)
  // APX28 — dépôt sur un créneau : confirmé avant d'écrire (le PATCH pose une
  // fenêtre de RDV, une donnée que le client voit).
  const [pendingDrop, setPendingDrop] = useState(null)
  // Mobile = lecture seule (pas de glisser-déposer au pouce sur une grille).
  const isMobile = useIsMobile()
  // ADRG21 — glisser une carte peut changer son technicien : `technicien_assign`.
  const peutAffecter = useHasPermission('technicien_assign')
  // Aucune carte que ce compte peut redater : pas d'invite à glisser.
  const draggable = !isMobile && peutAffecter && (data ?? []).some((g) => g.interventions?.some((iv) => ecritureOuverte(iv, 'redater')))

  const debut = mode === 'jour' ? jour : range.debut
  const fin = mode === 'jour' ? jour : range.fin

  // Fetch du calendrier au changement de plage : `setLoading(true)` ouvre le
  // cycle et `finally` le referme — motif de chargement standard, borne par
  // le drapeau `alive`, sans cascade possible.
  useEffect(() => {
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début du chargement du calendrier (drapeau alive, pas de cascade) (D-ENF22)
    setLoading(true)
    installationsApi.getCalendrierInterventions(debut, fin)
      .then((r) => { if (alive) { setData(r.data ?? []); setError(null) } })
      .catch(() => { if (alive) setError('Impossible de charger le calendrier.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [debut, fin])

  const jours = useMemo(() => {
    const out = []
    const d = new Date(range.debut)
    const aujourdhui = todayISO()
    for (let i = 0; i < JOURS_MAX && !Number.isNaN(d.getTime()); i += 1) {
      const iso = isoOf(d)
      if (iso > range.fin) break
      out.push({
        iso,
        label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' }),
        aujourdhui: iso === aujourdhui,
      })
      d.setDate(d.getDate() + 1)
    }
    return out
  }, [range.debut, range.fin])

  // distance 6px : un clic simple n'entraîne pas de drag ; sur mobile appui
  // long 150 ms pour glisser, le scroll reste naturel. Même réglage que le
  // Kanban CRM.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  )

  const handleDragStart = ({ active }) => {
    setActiveIv(active.data.current?.iv ?? null)
  }

  // VX251 — réaffectation TECHNICIEN seule (dépôt hors grille horaire) :
  // optimiste + undo 6 s, comportement d'origine inchangé.
  const reaffecter = (iv, fromKey, toKey) => {
    setData((prev) => moveInterventionLocal(prev, iv.id, fromKey, toKey))
    const nouveauTechnicien = toKey === NON_ASSIGNE ? null : Number(toKey)
    installationsApi.updateIntervention(iv.id, { technicien: nouveauTechnicien })
      .catch((err) => {
        setData((prev) => moveInterventionLocal(prev, iv.id, toKey, fromKey))
        toast.error(refusServeur(err, 'Réaffectation impossible — réessayez.').texte)
      })
    const ancienTechnicien = fromKey === NON_ASSIGNE ? null : Number(fromKey)
    const cibleNom = data?.find((g) => colKey(g) === toKey)?.technicien?.nom ?? 'non assigné'
    toastWithUndo({
      message: `Intervention réaffectée à ${cibleNom}.`,
      onUndo: () => {
        setData((prev) => moveInterventionLocal(prev, iv.id, toKey, fromKey))
        installationsApi.updateIntervention(iv.id, { technicien: ancienTechnicien })
          .catch((err) => toast.error(refusServeur(err, 'Annulation impossible — réessayez.').texte))
      },
    })
  }

  const handleDragEnd = ({ active, over }) => {
    setActiveIv(null)
    const iv = active.data.current?.iv
    const fromKey = String(active.data.current?.fromTechnicien ?? NON_ASSIGNE)
    if (!iv || !over) return
    const overId = String(over.id)

    // APX28 — dépôt sur une case d'heure : on demande confirmation (le PATCH
    // écrit une fenêtre de RDV) avant d'écrire quoi que ce soit.
    if (overId.startsWith('slot:')) {
      const [, toKey, heureStr] = overId.split(':')
      setPendingDrop({ iv, fromKey, toKey, heure: Number(heureStr), jour: debut })
      return
    }
    // APX28 — dépôt sur une case de la semaine condensée : technicien + jour.
    if (overId.startsWith('day:')) {
      const [, toKey, jourIso] = overId.split(':')
      if (toKey === fromKey && jourIso === iv.date_prevue) return
      setPendingDrop({ iv, fromKey, toKey, jour: jourIso, heure: null })
      return
    }
    const toKey = overId.startsWith('col:') ? overId.slice(4) : overId
    if (toKey === fromKey) return // déposé dans la même colonne : aucun effet
    reaffecter(iv, fromKey, toKey)
  }

  // APX28 — application du dépôt confirmé : UN SEUL PATCH sur l'endpoint
  // EXISTANT (`updateIntervention`) — aucune écriture serveur nouvelle.
  const confirmerDrop = () => {
    const drop = pendingDrop
    setPendingDrop(null)
    if (!drop) return
    const { iv, fromKey, toKey, heure, jour: jourCible } = drop
    const avant = {
      technicien: fromKey === NON_ASSIGNE ? null : Number(fromKey),
      date_prevue: iv.date_prevue ?? null,
      fenetre_debut: iv.fenetre_debut ?? null,
      fenetre_fin: iv.fenetre_fin ?? null,
    }
    const apres = payloadDeplacement(toKey, jourCible, heure)
    // Optimiste : la carte change de colonne ET porte tout de suite son créneau.
    setData((prev) => {
      const deplacee = toKey === fromKey ? prev : moveInterventionLocal(prev, iv.id, fromKey, toKey)
      return (deplacee ?? []).map((grp) => ({
        ...grp,
        interventions: grp.interventions.map((x) => (
          String(x.id) === String(iv.id) ? { ...x, ...apres } : x)),
      }))
    })
    installationsApi.updateIntervention(iv.id, apres)
      .catch((err) => {
        setData((prev) => {
          const remise = toKey === fromKey ? prev : moveInterventionLocal(prev, iv.id, toKey, fromKey)
          return (remise ?? []).map((grp) => ({
            ...grp,
            interventions: grp.interventions.map((x) => (
              String(x.id) === String(iv.id) ? { ...x, ...avant } : x)),
          }))
        })
        toast.error(refusServeur(err, 'Placement impossible — réessayez.').texte)
      })
    toastWithUndo({
      message: heure != null
        ? `Intervention placée à ${deuxChiffres(heure)}:00.`
        : `Intervention déplacée au ${formatDate(jourCible)}.`,
      onUndo: () => {
        setData((prev) => {
          const remise = toKey === fromKey ? prev : moveInterventionLocal(prev, iv.id, toKey, fromKey)
          return (remise ?? []).map((grp) => ({
            ...grp,
            interventions: grp.interventions.map((x) => (
              String(x.id) === String(iv.id) ? { ...x, ...avant } : x)),
          }))
        })
        installationsApi.updateIntervention(iv.id, { ...avant, annulation_deplacement: true }) // ACSV14
          .catch((err) => toast.error(refusServeur(err, 'Annulation impossible — réessayez.').texte))
      },
    })
  }

  const estAujourdhui = jour === todayISO()
  const contenu = mode === 'jour'
    ? <GrilleJour data={data} jour={jour} estAujourdhui={estAujourdhui} draggable={draggable} />
    : <SemaineCondensee data={data} jours={jours} draggable={draggable} />

  return (
    <div className="flex flex-col gap-3" data-testid="calendrier-techniciens">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Vue du calendrier">
          <button type="button" onClick={() => setMode('jour')}
            aria-pressed={mode === 'jour'}
            className={`min-h-11 px-3 text-sm ${mode === 'jour' ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>
            Jour
          </button>
          <button type="button" onClick={() => setMode('semaine')}
            aria-pressed={mode === 'semaine'}
            className={`min-h-11 px-3 text-sm ${mode === 'semaine' ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>
            Semaine
          </button>
        </div>
        {mode === 'jour' ? (
          <>
            <Input type="date" value={jour} aria-label="Jour"
              onChange={(e) => setJour(e.target.value)} className="w-40" />
            {estAujourdhui && <Badge tone="primary">Aujourd’hui</Badge>}
          </>
        ) : (
          <>
            <Input type="date" value={range.debut} aria-label="Du"
              onChange={(e) => setRange((r) => ({ ...r, debut: e.target.value }))} className="w-40" />
            <span className="text-muted-foreground">→</span>
            <Input type="date" value={range.fin} aria-label="Au"
              onChange={(e) => setRange((r) => ({ ...r, fin: e.target.value }))} className="w-40" />
            {jours.length === JOURS_MAX && jours[JOURS_MAX - 1].iso < range.fin && <span className="text-xs text-muted-foreground">{`${JOURS_MAX} jours affichés au plus, jusqu’au ${formatDate(jours[JOURS_MAX - 1].iso)}.`}</span>}
          </>
        )}
      </div>
      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner className="size-4" /> Chargement…</p>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Calendrier indisponible" description={error} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={CalendarRange} title="Aucune intervention sur la période" />
      ) : !draggable ? (
        <>
          <p className="text-xs text-muted-foreground">
            {isMobile ? 'Lecture seule sur mobile — la replanification se fait au bureau.'
              : peutAffecter ? 'Lecture seule : votre compte ne peut déplacer aucune de ces interventions.'
                : 'Lecture seule : déplacer une intervention demande le droit « Assigner techniciens ».'}
          </p>
          {contenu}
        </>
      ) : (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveIv(null)}>
          <p className="text-xs text-muted-foreground">
            Glissez une intervention vers un autre technicien, ou sur une case d’heure
            pour lui poser un créneau. Les interventions sans horaire connu restent
            dans la bande « Sans créneau ».
          </p>
          {contenu}
          <DragOverlay>
            {activeIv ? (
              <div className="rounded border border-primary bg-background px-2 py-1.5 text-sm shadow-lg">
                {activeIv.client_nom ?? 'Client à renseigner'} — {activeIv.installation_reference ?? `#${activeIv.id}`}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* APX28 — confirmation avant écriture (le créneau posé est une donnée
          client : fenêtre de RDV XFSM5). */}
      <AlertDialog open={!!pendingDrop} onOpenChange={(o) => { if (!o) setPendingDrop(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la replanification</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDrop && (pendingDrop.heure != null
                ? `Placer l'intervention ${pendingDrop.iv.installation_reference ?? `#${pendingDrop.iv.id}`} `
                  + `le ${formatDate(pendingDrop.jour)} de ${deuxChiffres(pendingDrop.heure)}:00 `
                  + `à ${deuxChiffres(pendingDrop.heure + 1)}:00 (fenêtre de RDV) ?`
                : `Déplacer l'intervention ${pendingDrop.iv.installation_reference ?? `#${pendingDrop.iv.id}`} `
                  + `au ${formatDate(pendingDrop.jour)} ?`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmerDrop}>Confirmer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ── FG73 — Ma tournée ─────────────────────────────────────────────────────────
function MaTourneeTab() {
  const [date, setDate] = useState(todayISO)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    installationsApi.getMaTournee(date)
      .then((r) => { if (alive) { setData(r.data ?? { stops: [] }); setError(null) } })
      .catch(() => { if (alive) setError('Impossible de charger votre tournée.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [date])

  return (
    <div className="flex flex-col gap-3" data-testid="ma-tournee">
      <Input type="date" value={date} aria-label="Date de la tournée"
        onChange={(e) => setDate(e.target.value)} className="w-40" />
      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner className="size-4" /> Chargement…</p>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Tournée indisponible" description={error} />
      ) : (data?.stops ?? []).length === 0 ? (
        <EmptyState icon={Navigation} title="Aucun arrêt ce jour" description="Vos interventions du jour, ordonnées géographiquement, apparaîtront ici." />
      ) : (
        // APX29 — carte + liste, composant PARTAGÉ avec « Ma journée » (la
        // liste numérotée était dupliquée entre les deux écrans).
        <TourneeStops stops={data.stops} />
      )}
    </div>
  )
}

// ── FG299/300/301 — Plan de charge, conflits, nivellement ───────────────────
function ChargeTab() {
  const [range, setRange] = useState(defaultWeek)
  const [heures, setHeures] = useState('8')
  const [plan, setPlan] = useState(null)
  const [conflits, setConflits] = useState(null)
  const [nivellement, setNivellement] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    const params = { debut: range.debut, fin: range.fin, heures_par_jour: heures || undefined }
    Promise.all([
      installationsApi.getPlanDeCharge(params),
      installationsApi.getConflitsAffectation({ debut: range.debut, fin: range.fin }),
      installationsApi.getNivellementCharge(params),
    ])
      .then(([p, c, n]) => {
        if (!alive) return
        setPlan(p.data); setConflits(c.data); setNivellement(n.data); setError(null)
      })
      .catch(() => { if (alive) setError('Impossible de charger le plan de charge.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [range.debut, range.fin, heures])

  return (
    <div className="flex flex-col gap-4" data-testid="plan-de-charge">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={range.debut} aria-label="Du"
          onChange={(e) => setRange((r) => ({ ...r, debut: e.target.value }))} className="w-40" />
        <span className="text-muted-foreground">→</span>
        <Input type="date" value={range.fin} aria-label="Au"
          onChange={(e) => setRange((r) => ({ ...r, fin: e.target.value }))} className="w-40" />
        <Input type="number" min="0" step="0.5" value={heures} aria-label="Heures par jour"
          onChange={(e) => setHeures(e.target.value)} className="w-28" placeholder="h/jour" />
      </div>

      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner className="size-4" /> Chargement…</p>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Plan de charge indisponible" description={error} />
      ) : (
        <>
          {/* FG299 — capacité vs affecté */}
          <CarteContenu contenu="pt-0"
            entete={(
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Gauge className="size-4 text-muted-foreground" aria-hidden="true" /> Plan de charge des équipes
              </CardTitle>
              <CardDescription>
                {plan?.jours_ouvres ?? 0} jour(s) ouvré(s) · capacité {plan?.capacite_heures ?? 0} h/technicien
              </CardDescription>
            </CardHeader>
            )}>
            {(plan?.techniciens ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune affectation sur la période.</p>
            ) : (
              <TableauLignes enveloppe="table-scroll" className="data-table"
                tete={(
                  <thead>
                    <tr>
                      <th>Technicien</th>
                      <th>Affecté</th>
                      <th>Capacité</th>
                      <th>Charge</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                )}>
                {plan.techniciens.map((t) => (
                  <tr key={t.technicien_id ?? 'na'}>
                    <td data-label="Technicien">{t.nom}</td>
                    <td data-label="Affecté">{t.affecte_count}</td>
                    <td data-label="Capacité">{t.capacite_heures} h</td>
                    <td data-label="Charge">{t.charge_pct}%</td>
                    <td data-label="Statut">
                      {t.sur_reservation
                        ? <Badge tone="danger">Sur-réservé</Badge>
                        : <Badge tone="success">OK</Badge>}
                    </td>
                  </tr>
                ))}
              </TableauLignes>
            )}
          </CarteContenu>

          {/* FG300 — conflits d'affectation */}
          <CarteContenu contenu="pt-0"
            entete={(
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="size-4 text-muted-foreground" aria-hidden="true" /> Conflits d'affectation
                {(conflits?.conflits ?? []).length > 0 && (
                  <Badge tone="danger">{conflits.conflits.length}</Badge>
                )}
              </CardTitle>
            </CardHeader>
            )}>
            {(conflits?.conflits ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun conflit détecté sur la période.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {conflits.conflits.map((c, i) => (
                  <li key={`${c.type}-${c.ressource_id}-${c.date}-${i}`}
                    className="rounded border border-destructive/40 p-2 text-sm">
                    <span className="font-medium">{c.ressource_nom}</span>
                    {' — '}{formatDate(c.date)} · {c.count} interventions ({c.type})
                  </li>
                ))}
              </ul>
            )}
          </CarteContenu>

          {/* FG301 — nivellement de charge (proposition, lecture seule) */}
          <CarteContenu contenu="pt-0"
            entete={(
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Scale className="size-4 text-muted-foreground" aria-hidden="true" /> Nivellement proposé
              </CardTitle>
              <CardDescription>Proposition en lecture seule — rien n'est modifié automatiquement.</CardDescription>
            </CardHeader>
            )}>
            {(nivellement?.propositions ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun rééquilibrage à proposer.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {nivellement.propositions.map((p) => (
                  <li key={p.intervention_id} className="rounded border border-border p-2 text-sm">
                    {formatDate(p.date)} · intervention #{p.intervention_id} : {p.de_nom} → {p.vers_nom}
                  </li>
                ))}
              </ul>
            )}
          </CarteContenu>
        </>
      )}
    </div>
  )
}

// ── FG303 — Planning camionnettes ────────────────────────────────────────────
function CamionnettesTab() {
  const [range, setRange] = useState(defaultWeek)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    installationsApi.getPlanningCamionnettes({ debut: range.debut, fin: range.fin })
      .then((r) => { if (alive) { setData(r.data); setError(null) } })
      .catch(() => { if (alive) setError('Impossible de charger le planning des camionnettes.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [range.debut, range.fin])

  const camionnettes = data?.camionnettes ?? data?.vehicules ?? []

  return (
    <div className="flex flex-col gap-3" data-testid="planning-camionnettes">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={range.debut} aria-label="Du"
          onChange={(e) => setRange((r) => ({ ...r, debut: e.target.value }))} className="w-40" />
        <span className="text-muted-foreground">→</span>
        <Input type="date" value={range.fin} aria-label="Au"
          onChange={(e) => setRange((r) => ({ ...r, fin: e.target.value }))} className="w-40" />
      </div>
      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner className="size-4" /> Chargement…</p>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Planning indisponible" description={error} />
      ) : camionnettes.length === 0 ? (
        <EmptyState icon={Truck} title="Aucune camionnette avec intervention sur la période" />
      ) : (
        <div className="flex flex-col gap-3">
          {camionnettes.map((v, i) => (
            <CarteContenu key={v.id ?? v.camionnette_id ?? i} contenu="pt-0"
              entete={(
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Truck className="size-4 text-muted-foreground" aria-hidden="true" />
                  {v.nom ?? v.camionnette_nom ?? `Véhicule #${v.id ?? i}`}
                </CardTitle>
              </CardHeader>
              )}>
              {(v.interventions ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune intervention sur la période.</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {v.interventions.map((iv) => (
                    <li key={iv.id} className="flex justify-between">
                      <span>{iv.installation_reference ?? `#${iv.id}`} — {iv.technicien_nom ?? '—'}</span>
                      <span className="text-muted-foreground">{formatDate(iv.date_prevue ?? iv.date)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CarteContenu>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Outils par chantier — N43 (régime 82-21) + FG79 (interventions standard) +
// FG71 (coût/marge, admin-only) ──────────────────────────────────────────────
export function OutilsChantierTab() {
  const isAdmin = useIsAdmin()
  // « Générer » est un geste du bureau : le serveur le refuse aussi au Technicien.
  const technicien = useEstTechnicien()
  const ecrit = useEcritChantiers() && !technicien
  const [chantiers, setChantiers] = useState([])
  const [chantierId, setChantierId] = useState('')
  const [kwc, setKwc] = useState('')
  const [regime, setRegime] = useState(null)
  const [busyStd, setBusyStd] = useState(false)
  const [cout, setCout] = useState(null)
  const [coutError, setCoutError] = useState(null)
  const [tarifJour, setTarifJour] = useState('')

  useEffect(() => {
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      installationsApi.getInstallations({ annule: 'sans', page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => setChantiers(Array.isArray(rows) ? rows : (rows?.results ?? [])))
      .catch(() => setChantiers([]))
  }, [])

  const suggestRegime = () => {
    installationsApi.getRegimeSuggestion(kwc)
      .then((r) => setRegime(r.data))
      .catch(() => toast.error('Suggestion de régime indisponible.'))
  }

  const creerStandard = () => {
    if (!chantierId) return
    setBusyStd(true)
    installationsApi.creerInterventionsStandard(chantierId)
      .then((r) => {
        const nb = r.data?.created?.length ?? 0
        toast.success(nb > 0
          ? `${nb} intervention(s) standard créée(s).`
          : 'Aucune nouvelle intervention (déjà présentes ou plan absent).')
      })
      .catch((err) => toast.error(refusServeur(err, 'Génération des interventions standard impossible.').texte))
      .finally(() => setBusyStd(false))
  }

  const loadCout = () => {
    if (!chantierId) return
    setCoutError(null)
    installationsApi.getChantierCout(chantierId, tarifJour || undefined)
      .then((r) => setCout(r.data))
      .catch(() => setCoutError('Synthèse coût indisponible (réservé admin).'))
  }

  return (
    <div className="flex flex-col gap-4" data-testid="outils-chantier">
      {/* N43 — suggestion de régime loi 82-21 */}
      <CarteContenu contenu="flex flex-wrap items-center gap-2 pt-0"
        entete={(
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Suggestion de régime — loi 82-21</CardTitle>
          <CardDescription>Renseignez la puissance (kWc) pour obtenir le régime suggéré.</CardDescription>
        </CardHeader>
        )}>
        <Input type="number" min="0" step="0.1" value={kwc} placeholder="kWc"
          aria-label="Puissance en kWc" onChange={(e) => setKwc(e.target.value)} className="w-32" />
        <Button size="sm" onClick={suggestRegime} disabled={!kwc}>Suggérer</Button>
        {regime && (
          <span className="text-sm">
            Régime suggéré : <Badge tone="primary">{regime.label}</Badge>
            {' '}(seuil déclaration {regime.seuil_declaration_kwc} kWc, seuil ANRE {regime.seuil_anre_kwc} kWc)
          </span>
        )}
      </CarteContenu>

      {/* Sélecteur de chantier commun aux deux outils suivants */}
      <CarteContenu contenu="pt-0"
        entete={(
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Chantier</CardTitle>
        </CardHeader>
        )}>
        <Select value={chantierId || '__none__'} onValueChange={(v) => setChantierId(v === '__none__' ? '' : v)}>
          <SelectTrigger className="w-full sm:w-80" aria-label="Choisir un chantier">
            <SelectValue placeholder="— Choisir un chantier —" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">— Choisir un chantier —</SelectItem>
            {chantiers.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.reference} — {c.client_nom ?? '—'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CarteContenu>

      {/* FG79 — générer les interventions standard : à qui le serveur l'accepte */}
      {ecrit && <CarteContenu contenu="pt-0"
        entete={(
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Wrench className="size-4 text-muted-foreground" aria-hidden="true" />
            Générer les interventions standard
          </CardTitle>
          <CardDescription>
            Matérialise la chaîne d'interventions standard du type d'installation du chantier. Idempotent.
          </CardDescription>
        </CardHeader>
        )}>
        <Button size="sm" onClick={creerStandard} disabled={!chantierId || busyStd}>
          {busyStd ? 'Génération…' : 'Générer les interventions standard'}
        </Button>
      </CarteContenu>}

      {/* FG71 — coût/marge (INTERNE, admin-only) */}
      {isAdmin && (
        <CarteContenu contenu="flex flex-col gap-3 pt-0"
          entete={(
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Synthèse coût / marge (interne)</CardTitle>
            <CardDescription>Réservé admin — jamais affiché ni exporté sur un document client.</CardDescription>
          </CardHeader>
          )}>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="number" min="0" step="1" value={tarifJour} placeholder="Tarif/jour (MAD)"
              aria-label="Tarif journalier" onChange={(e) => setTarifJour(e.target.value)} className="w-44" />
            <Button size="sm" onClick={loadCout} disabled={!chantierId}>Calculer</Button>
          </div>
          {coutError && <p className="text-sm text-destructive">{coutError}</p>}
          {cout && (
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><div className="text-muted-foreground">Matériel retenu</div><div>{cout.materiel?.cout_retenu} MAD</div></div>
              <div><div className="text-muted-foreground">Main-d'œuvre (réel)</div><div>{cout.labour?.cout_reel ?? '—'} MAD</div></div>
              <div><div className="text-muted-foreground">Devis HT</div><div>{cout.devis_total_ht ?? '—'} MAD</div></div>
              <div><div className="text-muted-foreground">Marge</div><div>{cout.marge ?? '—'} {cout.marge_taux != null ? `(${cout.marge_taux}%)` : ''}</div></div>
            </div>
          )}
        </CarteContenu>
      )}
    </div>
  )
}

// ── ACHT1331 — vue « Planning » de la semaine (maquette Planning.dc.html, contrat
// chantiers_planning_semaine.json). Dates en français par tables fixes, jamais
// la langue du navigateur. Indisponibilités, météo et « à confirmer par le
// client » sont servies null (ACHT1900-1902) : rien n'est dessiné pour elles.
const MANQUES = { acompte: "l'acompte", materiel: 'le matériel' }
const CHAMPS_REFUS = { date_prevue: 'Date de pose', date_pose_prevue: 'Date de pose', date_pose_fin_prevue: 'Fin de pose', technicien: 'Technicien', equipe: 'Équipe' }

// Planifier = la route EXISTANTE planifier-pose (garde d'acompte serveur). Le refus
// est dit tel que le serveur l'écrit ; le passe-outre du Directeur reste celui de
// l'intercepteur commun (api/axios.js), jamais réécrit ici. Même dialogue pour
// « Régler le conflit », « Planifier », et les gestes « Replanifier et prévenir » /
// « Fixer la date » d'Aujourd'hui et de Matériel.
// Téléphone = lecture seule, comme le calendrier d'aujourd'hui.
// P43-03 — la garde d'écriture du module (`IsResponsableOrAdmin` sur les chantiers) : le rôle porte
// un code d'écriture DES CHANTIERS, ou le palier admin. L'Admin Ventes lit la semaine sans ce droit.
function useEcritChantiers() {
  const gerer = useDroitMetier('installation_gerer')
  const intervenir = useDroitMetier('intervention_gerer')
  const affecter = useDroitMetier('technicien_assign')
  const exporter = useDroitMetier('installation_export')
  const admin = useIsAdmin()
  return gerer || intervenir || affecter || exporter || admin
}

function usePeutPlanifier() {
  const isMobile = useIsMobile()
  const gerer = useDroitMetier('installation_gerer')
  const intervenir = useDroitMetier('intervention_gerer')
  const responsable = useIsAdminOrResponsable()
  return !isMobile && gerer && intervenir && responsable
}

// Le client n'est PAS prévenu par le serveur : après l'enregistrement, le message
// prêt (date seule, rien d'inventé) s'ouvre dans WhatsApp d'un geste, jamais seul.
const messagePose = (jours) => `Bonjour, la pose de votre installation solaire est planifiée ${duAu(jours)}. N’hésitez pas à nous répondre ici pour toute question.`

// Deux comptes au même prénom (« Youssef », « Youssef ») : le prénom seul ne dit
// pas lequel on choisit. Rejeu 3 G — on les départage par le nom (prénom + nom),
// puis le courriel, puis le poste ; JAMAIS l'identifiant de connexion (même règle
// que nom_client.nom_personne). Nom et courriel ne servent que s'ils sont servis.
const avecPoste = (nom, poste) => (!poste || nom.endsWith(` · ${poste}`) ? nom : `${nom} · ${poste}`)
const POSTE_TERRAIN = /poseur|technicien|electricien|installateur|monteur|chef d.equipe|chef de chantier/

function nomDistinct(u, comptes) {
  const prenom = prenomDe(u)
  if (!prenom) return u.nom?.trim() || u.last_name.trim()
  const memes = comptes.filter((x) => prenomDe(x).toLowerCase() === prenom.toLowerCase())
  if (memes.length < 2) return prenom
  const propre = (cle) => {
    const v = u[cle]?.trim()
    return v && memes.filter((x) => x[cle]?.trim() === v).length === 1 ? v : null
  }
  const nom = propre('last_name')
  if (nom) return `${prenom} ${nom}`
  const autre = propre('email') ?? propre('poste')
  return autre ? `${prenom} · ${autre}` : `${prenom} · homonyme ${memes.indexOf(u) + 1} sur ${memes.length}`
}

// Les équipes actives et leurs membres ; sans le droit de les lire, l'écran s'en passe
// et ne montre pas ce refus (AU5-1 : l'Admin Ventes lit le Planning, pas la liste des équipes).
const lireEquipes = async () => {
  try { const l = await toutesLesPages((params) => installationsApi.getEquipesTerrain(params, { suppressErrorToast: true }), { actif: true }); return Array.isArray(l) ? l : [] } catch { return [] }
}

// `cible.equipe_id` : l'équipe ANNONCÉE (remède, ligne où la carte est déposée). Une pose déjà datée
// la reçoit avec sa date (`deplacer-pose`) ; à la première date, `planifier-pose` ne la pose pas :
// elle s'écrit ensuite, sinon la pose s'afficherait sur la ligne de la personne (tour 3, G3).
// `cible.replanifier` : le chantier a déjà une date (en cours, en retard, conflit) —
// le dialogue dit « Replanifier la pose », le geste est le même.
// `onEcrit` : appelé dès que la pose est écrite, avant le message au client, pour relire la grille
// derrière la fenêtre ; `onFait(fait, true)` dit alors qu'elle est déjà relue (PLA6-F1).
// PLA7-F1 — retirer une pose du planning : sa date s'efface, rien ne se supprime. Le serveur trace
// chaque date retirée au fil du chantier et de l'intervention. Une pose commencée ne se retire pas.
function DialogueRetirer({ cible, onFerme, onFait }) {
  const [lignes, setLignes] = useState(undefined)
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [ecrits, setEcrits] = useState([])
  useEffect(() => {
    let vivant = true
    const lire = async () => toutesLesPages((params) => installationsApi.getInterventions(params), { installation: cible.installation_id })
    lire().then((l) => (Array.isArray(l) ? l : null)).catch(() => null).then((l) => { if (vivant) setLignes(l) })
    return () => { vivant = false }
  }, [cible.installation_id])
  const poses = (lignes ?? []).filter((x) => x.type_intervention === 'pose' && x.date_prevue && !x.annulee)
  const jours = joursOuverts(poses)
  const commences = poses.filter((x) => !jours.includes(x)).map((x) => x.date_prevue).sort()
  const suivent = jalonsLus(lignes ?? [], '9999-12-31')
  const empeche = lignes === null ? 'Les jours de cette pose n’ont pas pu être lus : rien n’a été retiré. Fermez et réessayez.'
    : lignes && commences.length > 0 ? `Cette pose a déjà commencé (${commences.map(dateLongue).join(', ')}) : elle ne se retire plus du planning. Ses jours restants se déplacent avec « Changer la date ».`
    : lignes && jours.length === 0 ? 'Aucun jour de cette pose n’est visible avec votre compte : rien n’a été retiré.' : null
  const retirer = async () => {
    setEnvoi(true); setRefus(null)
    const faits = [...ecrits]
    try {
      for (const x of jours) {
        if (faits.includes(x.id)) continue
        await installationsApi.updateIntervention(x.id, { date_prevue: null }, { suppressErrorToast: true })
        faits.push(x.id)
      }
      await installationsApi.retirerDatePose(cible.installation_id)
      onFait({ ...cible, retiree: true, jours_avant: jours.map((x) => ({ id: x.id, date: x.date_prevue })), avant: { date: jours[0].date_prevue, technicien_id: jours[0].technicien ?? null, nom_personne: jours[0].technicien_nom ?? null, equipe_id: jours[0].equipe_ref ?? null } }, jours.map((x) => ({ id: x.id, date: null })))
    } catch (err) {
      setEcrits(faits)
      const dit = refusServeur(err, 'réessayez.').texte
      setRefus(faits.length ? `La pose n’est retirée qu’en partie : ${minuscule(dit)}` : majuscule(dit === 'réessayez.' ? 'le retrait n’a pas abouti, réessayez.' : dit))
    } finally { setEnvoi(false) }
  }
  const fermer = () => { if (envoi) return; if (ecrits.length) onFait(null, ecrits.map((id) => ({ id, date: null }))); else onFerme() }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer() }}>
      <DialogContent className="chantiers-v2 pl-dialogue">
        <DialogHeader>
          <DialogTitle>Retirer du planning · {cible.client}</DialogTitle>
          <DialogDescription>{cible.reference} · la pose perd sa date, rien n’est supprimé.</DialogDescription>
        </DialogHeader>
        <div className="pl-dialogue__form">
          {lignes === undefined && <Spinner />}
          {empeche && <p role="alert" className="pl-refus">{empeche}</p>}
          {lignes && !empeche && <p className="pl-dialogue__note">{`La pose prévue ${jours.length > 1 ? `ces ${jours.length} jours : ${jours.map((x) => dateLongue(x.date_prevue)).join(', ')},` : `le ${dateLongue(jours[0].date_prevue)}`} n’aura plus de date et le chantier revient dans « À placer ». Le retrait est noté dans l’historique du chantier.`}</p>}
          {lignes && !empeche && suivent.length > 0 && <p role="status" className="pl-avis">{`${suivent.map((x) => `${majuscule(nomJalon(x))} garde sa date (${dateLongue(x.date)})`).join('. ')}.`}</p>}
          {lignes && !empeche && <p className="pl-dialogue__note">Le client n’est pas prévenu automatiquement.</p>}
          {refus && <p role="alert" className="pl-refus">{refus}</p>}
          <div className="pl-dialogue__pied">
            {envoi && <span role="status" className="pl-dialogue__encours">Enregistrement en cours…</span>}
            <button type="button" className="pl-bouton pl-bouton--doux" disabled={envoi} onClick={fermer}>{empeche || ecrits.length ? 'Fermer' : 'Annuler'}</button>
            {!empeche && <button type="button" className="pl-bouton" aria-busy={envoi || undefined} disabled={envoi || !lignes} onClick={retirer}>Retirer du planning</button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Les interventions d'un chantier, et de quoi les relire. Une relecture en échec garde la lecture d'avant.
function useSuite(chantier) {
  const [suite, setSuite] = useState(null)
  const lire = useCallback(async () => {
    try { const l = await toutesLesPages((params) => installationsApi.getInterventions(params, { suppressErrorToast: true }), { installation: chantier }); return Array.isArray(l) ? l : null } catch { return null }
  }, [chantier])
  useEffect(() => {
    let vivant = true
    lire().then((lignes) => { if (vivant) setSuite({ lignes }) })
    return () => { vivant = false }
  }, [lire])
  return [suite, async () => { const lignes = await lire(); if (lignes) setSuite({ lignes }); return lignes }]
}

// `onPret` (tour 9) : rien ne s'affiche tant que les premières lectures n'ont pas répondu, en échec
// compris ; la fenêtre s'ouvre alors une fois, avec tout son contenu.
function DialoguePlanifier({ cible, onFerme, onFait, onEcrit, onRetirer, onPret = null }) {
  const [saisie, setDate] = useState(null)
  const [choisi, setTech] = useState('')
  const [comptes, setComptes] = useState(null)
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [apercu, setApercu] = useState(null)
  const [equipes, setEquipes] = useState([])
  const [equipesLues, setEquipesLues] = useState(false)
  const [montre, setMontre] = useState(!onPret)
  const [tous, setTous] = useState(false)
  // La date est écrite mais l'équipe a été refusée : fermer doit relire la grille.
  const [aMoitie, setAMoitie] = useState(null)
  const [ecrit, setEcrit] = useState(null)
  const rendu = useRef(false)
  const rendre = (fait, relu) => { if (rendu.current) return; rendu.current = true; onFait(fait, relu) }
  // Déplacer aussi ce qui suit la pose : coché d'office quand la proposition l'a annoncé (PLA6-M3).
  const [suivre, setSuivre] = useState(Boolean(cible.jalon))
  // Désigner quelqu'un exige `technicien_assign` : sans lui, la date seule se change.
  const listeLisible = useCanListAssignableUsers()
  const affecter = useDroitMetier('technicien_assign')
  const peutLister = listeLisible && affecter
  const [nomPropose, nomCourt] = [cible.nom_personne?.trim() || null, cible.technicien_nom?.trim() || null]
  const propose = nomPropose ?? nomCourt
  useEffect(() => {
    if (!peutLister) return
    crmApi.getAssignableUsers({ permission: 'intervention_gerer' }).then(({ data }) => {
      const liste = (Array.isArray(data) ? data : []).filter((u) => u.first_name || u.last_name)
      setComptes(liste)
      const trouve = compteDuPropose(cible.technicien_id, [nomPropose, nomCourt], liste)
      if (trouve) setTech(String(trouve.id))
    }).catch(() => setComptes([]))
  }, [cible.technicien_id, nomPropose, nomCourt, peutLister])
  // G10 — qui est absent le jour choisi : dit dans la liste et sous elle, le serveur décide.
  // Et ce que la ligne visée porte déjà (M2). `suite` = les interventions du chantier : les
  // jours de sa pose (M5) et ce qui la suit (M6). Une lecture en échec ne dit rien.
  const [suite, relireSuite] = useSuite(cible.installation_id)
  const poses = (suite?.lignes ?? []).filter((x) => x.type_intervention === 'pose' && x.date_prevue)
  // Les jours qui bougent : pas commencés, dans l'ordre où `planifier-pose` les prend.
  const datees = joursOuverts(suite?.lignes ?? [])
  const rangees = datees.length ? datees : joursSansDate(suite?.lignes ?? [])
  // « Remettre » : chaque journée retrouve SA date d'avant, retenue par intervention ; triées par
  // leur date du moment, deux journées déplacées pouvaient échanger leur place.
  const avantDe = new Map((cible.jours_avant ?? []).map((x) => [x.id, x.date]))
  const origine = rangees.length > 0 && rangees.every((x) => avantDe.has(x.id))
  const ouvertes = origine ? [...rangees].sort((a, b) => (avantDe.get(a.id) < avantDe.get(b.id) ? -1 : 1)) : rangees
  const plusieurs = ouvertes.length > 1
  // F-10 — « garder » nomme qui tient déjà ces jours : lu sur les interventions, jamais sur la personne PROPOSÉE.
  const nomsActuels = [...new Set(ouvertes.map((x) => x.technicien_nom?.trim() || null))]
  const actuel = nomsActuels.length === 1 ? nomsActuels[0] : null
  // PLA5-J1 — UNE source pour les jours d'une pose : ses interventions, lues ici. `jour_total` servi
  // est la durée PRÉVUE (« jour 3 sur 4 »), pas un compte de jours posés : il ne bloque plus rien.
  // Une pose commencée se reporte : les jours faits restent, les jours ouverts bougent.
  const commences = poses.filter((x) => !ouvertes.includes(x)).map((x) => x.date_prevue).sort()
  const toutCommence = ouvertes.length === 0 && commences.length > 0
  const passes = plusieurs ? ouvertes.map((x) => x.date_prevue).filter((d) => d < todayISO()) : []
  // Ouverte par « Changer la date » sur le 3e jour : le champ montre le PREMIER jour qui bouge.
  const date = saisie ?? (ouvertes.length > 0 && poses.length > 1 && cible.date === cible.ancienne_date ? ouvertes[0].date_prevue : cible.date || '')
  const jours = !date ? [] : !plusieurs ? [date] : !origine && !datees.length ? joursSuivis(ouvertes.length, date) : joursDeplaces(ouvertes.map((x) => (origine ? avantDe.get(x.id) : x.date_prevue)), date)
  const [semaines, setSemaines] = useState([])
  const [lundisLus, setLundisLus] = useState(null)
  const lundis = [...new Set(jours.map(lundiDe))].join(',')
  useEffect(() => {
    let vivant = true
    const lire = async () => Promise.all(lundis.split(',').filter(Boolean).map(async (l) => (await installationsApi.getPlanningSemaine(l)).data ?? {}))
    lire().catch(() => []).then((l) => { if (vivant) { setSemaines(l); setLundisLus(lundis) } })
    return () => { vivant = false }
  }, [lundis])
  const absences = semaines.flatMap((s) => s.indisponibilites ?? [])
  useEffect(() => {
    let vivant = true
    lireEquipes().then((l) => { if (vivant) { setEquipes(l); setEquipesLues(true) } })
    return () => { vivant = false }
  }, [])
  const pret = suite !== null && equipesLues && lundisLus === lundis && (!peutLister || comptes !== null)
  useEffect(() => { if (pret && !montre) { setMontre(true); onPret?.() } }, [pret, montre, onPret])
  const compte = compteDuPropose(cible.technicien_id, [nomPropose, nomCourt], comptes ?? [])
  // L'écran a promis quelqu'un que la liste ne permet pas de désigner : le choix est
  // DEMANDÉ, jamais « garder le technicien actuel » en silence.
  const enLecture = Boolean(propose) && peutLister && comptes === null
  const aChoisir = Boolean(propose) && peutLister && comptes !== null && !compte
  // F-10 — aucune journée lue ne porte la pose : celui de la carte, à défaut son équipe.
  const deLaCarte = comptes?.find((u) => u.id === cible.ligne?.technicien_id)
  const nomGarde = actuel ?? (suite && ouvertes.length === 0 ? (deLaCarte && nomDistinct(deLaCarte, comptes)) || equipes.find((x) => x.id === cible.ligne?.equipe_id)?.nom : null)
  const titre = cible.replanifier ? 'Replanifier la pose' : 'Planifier la pose'
  // Le serveur rend tous ceux qui ont le droit de poser, bureau compris. On propose le terrain
  // (poste, ou membre d'une équipe) ; les comptes du bureau restent à un geste, jamais retirés.
  const equipesDe = (id) => equipes.filter((x) => x.chef === id || (x.membres ?? []).includes(id))
  const auBureau = (u) => !POSTE_TERRAIN.test(norme(u.poste)) && equipesDe(u.id).length === 0 && Boolean(u.poste?.trim() || equipes.length)
  // Déposée sur une équipe : son chef est présélectionné, le technicien de l'ancienne ne suit pas.
  const chef = propose || cible.equipe_id == null ? null : equipes.find((x) => x.id === cible.equipe_id)?.chef
  const parDefaut = chef != null && (comptes ?? []).some((u) => u.id === chef) ? String(chef) : ''
  const tech = choisi || parDefaut
  const bureau = (comptes ?? []).filter((u) => auBureau(u) && String(u.id) !== tech)
  const terrain = (comptes ?? []).filter((u) => !bureau.includes(u))
  const masques = terrain.length > 0 && !tous ? bureau : []
  // L'équipe à écrire : l'annoncée tant qu'on garde sa personne, sinon celle de la personne
  // choisie ; `undefined` = rien ne la désigne, on n'y touche pas.
  const annoncee = cible.equipe_id !== undefined && (compte ? String(compte.id) === tech : !propose)
  const siennes = Number(tech) ? equipesDe(Number(tech)) : []
  const equipeVisee = annoncee ? cible.equipe_id : siennes.length === 1 ? siennes[0].id : undefined
  const nomEquipe = equipeVisee == null ? null : (equipes.find((x) => x.id === equipeVisee)?.nom ?? cible.equipe_nom)
  const tombe = (x) => jours.find((d) => (x.jours ?? []).includes(d))
  const absenceDe = (u) => absences.find((x) => tombe(x) && (x.toute_l_equipe
    ? equipesDe(u.id).some((e) => e.id === x.equipe_id) : (x.personnes ?? []).some((n) => norme(n) === norme(u.nom || `${prenomDe(u)} ${u.last_name ?? ''}`))))
  // Qui posera, pour prévenir : l'équipe écrite, sinon celle qui garde la pose.
  const equipeJugee = equipeVisee !== undefined ? equipeVisee : Number(tech) ? null : cible.ligne?.equipe_id
  const option = (u) => <option key={u.id} value={u.id}>{[avecPoste(nomDistinct(u, comptes), u.poste?.trim()), ...equipesDe(u.id).map((e) => e.nom), absenceDe(u) && 'absent ce jour-là'].filter(Boolean).join(' · ')}</option>
  const genante = (tech && comptes?.some((u) => String(u.id) === tech) && absenceDe(comptes.find((u) => String(u.id) === tech)))
    || (equipeJugee != null && absences.find((x) => x.toute_l_equipe && x.equipe_id === equipeJugee && tombe(x)))
  const pris = dejaPris(semaines, jours, { equipe: equipeJugee, technicien: Number(tech) || (equipeJugee == null ? cible.ligne?.technicien_id : null), terrains: equipes }, cible.installation_id)
  // Ce qui suit la pose et tomberait avant sa fin ; sans la lecture, ce que la grille en savait.
  const fin = jours[jours.length - 1]
  const jalons = !date ? [] : suite?.lignes ? jalonsLus(suite.lignes, fin) : jalonsAvant(cible.jalon ? [cible.jalon] : [], fin)
  // « Remettre » rend aussi leur date à ceux qui avaient suivi la pose ; sinon, même écart qu'avant.
  const rendus = cible.jalons_avant && date === cible.date ? cible.jalons_avant.filter((x) => x.date > fin && x.date >= todayISO() && (suite?.lignes ?? [x]).some((l) => l.id === x.id && !l.annulee)) : []
  const ancienneFin = ouvertes.length > 0 ? ouvertes.map((x) => x.date_prevue).sort().at(-1) : cible.ancienne_date
  const suivent = jalons.length > 0 && jalons.every((x) => x.id != null && NON_COMMENCEES.includes(x.statut))
    ? jalons.map((x) => ({ ...x, vers: jalonDeplace(x.date, ancienneFin, fin) })) : []
  const aSuivre = suivre ? suivent : []
  const envoyer = async (e) => {
    e.preventDefault()
    if (!date) { setRefus({ champ: 'Date de pose', texte: 'choisissez le jour de la pose.' }); return }
    if (aChoisir && !tech) { setRefus({ champ: 'Technicien', texte: `${propose} n’a pas pu être présélectionné : choisissez qui pose, ou gardez le technicien actuel.` }); return }
    // Une pose de plusieurs jours ne bouge jamais à moitié : sans ses jours, rien n'est écrit.
    // « Réessayez » ne se dit que d'une lecture en échec, la seule qui puisse passer ensuite.
    if (cible.jour_total > 1 && !suite?.lignes) { setRefus({ texte: 'les jours de cette pose n’ont pas pu être lus, rien n’a été déplacé. Fermez et réessayez.' }); return }
    if (cible.jour_total > 1 && poses.length === 0) { setRefus({ texte: 'aucun jour de cette pose n’est visible avec votre compte : rien n’a été déplacé. Demandez à un responsable de la replanifier.' }); return }
    setEnvoi(true)
    setRefus(null)
    // L'ancienne place, lue AVANT d'écrire : c'est elle que « Remettre » repropose.
    const lue = plusieurs || (ouvertes.length > 0 && poses.length > 1) ? ouvertes[0] : cible.intervention_id == null ? null
      : await installationsApi.getIntervention(cible.intervention_id).then((r) => r?.data ?? null).catch(() => null)
    const avant = cible.ancienne_date ? { date: lue?.date_prevue ?? cible.ancienne_date, technicien_id: lue?.technicien ?? null, nom_personne: lue?.technicien_nom ?? null, equipe_id: lue ? lue.equipe_ref ?? null : undefined } : null
    // Même jour, même personne, même équipe : rien ne change, donc rien n'est écrit ni annoncé.
    // Un chantier en retard fait exception : confirmer sa date efface la fin dépassée.
    const memesJours = ouvertes.length > 0 ? jours.every((d, i) => d === ouvertes[i].date_prevue) : cible.ancienne_date === date
    if (!aMoitie && cible.replanifier && !(cible.retard_jours > 0) && memesJours && (!Number(tech) || Number(tech) === (lue?.technicien ?? null)) && (equipeVisee === undefined || equipeVisee === (lue?.equipe_ref ?? null))) {
      setEnvoi(false)
      setRefus({ champ: 'Date de pose', texte: `cette pose est déjà ${duAu(jours)}, rien n’a été changé. Choisissez un autre jour ou une autre personne.` })
      return
    }
    const fait = aMoitie ? { ...aMoitie, partie: undefined, date, jours } : { jours, jalons_avant: aSuivre.length ? aSuivre.map(({ id, type, date: d }) => ({ id, type, date: d })) : undefined, jours_avant: ouvertes.map((x) => ({ id: x.id, date: x.date_prevue })), installation_id: cible.installation_id, reference: cible.reference, client: cible.client, intervention_id: cible.intervention_id, date, avant }
    // Redonner sa pose à la même personne ne s'écrit pas : le serveur en ferait aussi le
    // responsable du chantier, à la place de celui qui l'est (relecture du tour 5).
    const aNommer = (x) => Number(tech) > 0 && Number(tech) !== (x?.technicien ?? null)
    // ACHT1935 — les jours DÉJÀ datés que l'on déplace ; liste non lue : le jour de la carte.
    const aBouger = datees.length || plusieurs ? ouvertes : !suite?.lignes && cible.ancienne_date && cible.intervention_id != null ? [{ ...lue, id: cible.intervention_id }] : []
    const enUnAppel = aBouger.length > 0
    let datee = false
    let jalonEnCours = null
    const jalonsVers = [...aSuivre.filter((x) => !rendus.some((r) => r.id === x.id)), ...rendus.map((r) => ({ ...r, vers: r.date }))]
    try {
      // Pose déjà datée : UN appel, tout bouge ou rien, avec son équipe et ce qui la suit (`deplacer-pose`).
      const { data } = await (enUnAppel
        ? installationsApi.deplacerPose(cible.installation_id, { jours: aBouger.map((x, i) => ({ intervention: x.id, date: jours[i] })), ...(aBouger.some(aNommer) ? { technicien: Number(tech) } : {}), ...(equipeVisee !== undefined ? { equipe: equipeVisee } : {}), ...(jalonsVers.length ? { jalons: jalonsVers.map((x) => ({ intervention: x.id, date: x.vers })) } : {}) })
        : installationsApi.planifierPose(cible.installation_id, { date_pose_prevue: date, ...(aNommer(lue) ? { technicien: Number(tech) } : {}) })) ?? {}
      datee = true
      const pose = data?.planning?.intervention_pose?.id ?? cible.intervention_id
      if (!enUnAppel && pose != null && equipeVisee !== undefined && equipeVisee !== (lue?.equipe_ref ?? null)) {
        await installationsApi.updateIntervention(pose, { equipe_ref: equipeVisee }, { suppressErrorToast: true })
      }
      for (const x of enUnAppel ? [] : jalonsVers) {
        jalonEnCours = x
        await installationsApi.updateIntervention(x.id, { date_prevue: x.vers }, { suppressErrorToast: true })
      }
      jalonEnCours = null
      setEcrit(fait)
      const ligneEcrite = equipeVisee != null ? { equipe_id: equipeVisee } : Number(tech) ? { technicien_id: Number(tech) } : cible.ligne
      onEcrit?.({ installation_id: cible.installation_id, ligne: ligneEcrite,
        places: [...(enUnAppel ? aBouger.map((x, i) => ({ id: x.id, date: jours[i] })) : [{ id: pose, date }]), ...aSuivre.map((x) => ({ id: x.id, date: x.vers, suit: true })), ...rendus.map((x) => ({ id: x.id, date: x.date, suit: true }))] })
      // Sur le Planning le bandeau au-dessus de la grille le dit : l'avis du coin couvrait la charge.
      if (!onEcrit) toast.success(`Pose planifiée ${duAu(jours)}.`)
      // ACRM50 : le lien WhatsApp est bâti par le serveur, qui refuse un client opposé (409).
      const message = messagePose(jours)
      const lien = await installationsApi.getLienWhatsappChantier(cible.installation_id, message)
        .then((r) => r?.data?.wa_url ?? null).catch((err) => { fait.sans_message = direSansMessage(err); if (fait.sans_message && !onEcrit) toast.info(fait.sans_message); return null })
      if (!lien) { rendre(fait, Boolean(onEcrit)); return }
      setApercu({ fait, reference: cible.reference, message, url: null, tel: Boolean(lien && !lien.includes('wa.me/?')), wa_url: lien ?? '' })
    } catch (err) {
      const dit = refusServeur(err, '', CHAMPS_REFUS)
      const arret = datee ? direArret({ jour: date, jalon: jalonEnCours, equipe: nomEquipe, raison: dit.texte || 'réessayez.' }) : null
      if (arret) setAMoitie({ ...fait, partie: arret })
      setRefus(arret ? { texte: arret } : dit.texte ? { ...dit, texte: dit.texte + (joursPerimes(err) ? direRelus(await relireSuite(), ouvertes) : '') } : { texte: 'la planification n’a pas abouti, réessayez.' })
    } finally { setEnvoi(false) }
  }
  if (apercu) {
    return (
      <ApercuWhatsAppDialog apercu={apercu} titre={<span className="pl-prevenir">{`Prévenir ${cible.client}`}</span>}
        description={apercu.tel
          ? 'La pose est enregistrée. Le client n’est pas prévenu automatiquement : relisez le message, rien ne part avant que vous l’envoyiez dans WhatsApp.'
          : 'La pose est enregistrée. Aucun numéro de contact sur la fiche du chantier : WhatsApp s’ouvre sans destinataire, choisissez le client.'}
        libelleAnnuler="Ne pas prévenir"
        onFermer={() => rendre(apercu.fait, Boolean(onEcrit))}
        onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); rendre(apercu.fait, Boolean(onEcrit)) }} />
    )
  }
  const retirable = onRetirer && suite && cible.ancienne_date && !cible.conflit && !envoi && !aMoitie && !ecrit
  if (!montre) return null
  // Pendant l'écriture la fenêtre reste : fermée, elle laissait une grille d'avant (PLA6-F1).
  const fermer = () => { if (ecrit) rendre(ecrit, Boolean(onEcrit)); else if (envoi) return; else if (aMoitie) rendre(aMoitie); else onFerme() }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer() }}>
      <DialogContent className="chantiers-v2 pl-dialogue">
        <DialogHeader>
          <DialogTitle>{titre} · {cible.client}</DialogTitle>
          <DialogDescription>{cible.reference} · {cible.replanifier ? 'le' : 'l’acompte encaissé est exigé ; le'} statut du chantier ne change pas.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={envoyer} className="pl-dialogue__form">
          <label className="pl-dialogue__champ">{poses.length > ouvertes.length && ouvertes.length > 0 ? 'Reprise de la pose' : plusieurs ? 'Premier jour de la pose' : 'Date de pose'}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
              aria-invalid={refus?.champ === 'Date de pose' || undefined} />
          </label>
          <label className="pl-dialogue__champ">Technicien
            <select value={enLecture ? '' : tech} disabled={enLecture} onChange={(e) => setTech(e.target.value)}>
              {enLecture && <option value="">{`${propose}, la liste se charge…`}</option>}
              {aChoisir && <option value="">Choisir le technicien</option>}
              <option value={enLecture || aChoisir || parDefaut ? 'garder' : ''}>{nomGarde ? `Garder ${nomGarde} (technicien actuel)` : 'Garder le technicien actuel'}</option>
              {terrain.length > 0 && bureau.length > 0 && tous
                ? <><optgroup label="Terrain">{terrain.map(option)}</optgroup><optgroup label="Comptes du bureau">{bureau.map(option)}</optgroup></>
                : (terrain.length > 0 ? terrain : bureau).map(option)}
            </select>
          </label>
          {masques.length > 0 && <button type="button" className="pl-lien" onClick={() => setTous(true)}>{`Voir aussi ${masques.length} ${pluriel(masques.length, 'compte')} du bureau`}</button>}
          {toutCommence && <p role="alert" className="pl-refus">{`Tous les jours de cette pose sont déjà commencés ou faits (${commences.map(dateLongue).join(', ')}) : il ne reste aucun jour à déplacer. S’il reste du travail, ajoutez un jour de pose sur la fiche du chantier.`}</p>}
          {date && ouvertes.length > 0 && commences.length > 0 && <p className="pl-dialogue__note">{`Déjà commencé, ne bouge pas : ${commences.map(dateLongue).join(', ')}. ${plusieurs ? `Les ${ouvertes.length} jours restants se déplacent` : 'Le jour restant se déplace'} : ${jours.map(dateLongue).join(', ')}.`}</p>}
          {date && date < todayISO() && !toutCommence && <p role="status" className="pl-avis">{`Le ${dateLongue(date)} est passé : choisissez aujourd’hui ou un jour à venir.`}</p>}
          {plusieurs && date && commences.length === 0 && <p className="pl-dialogue__note">{`Pose de ${ouvertes.length} jours, ${datees.length ? 'déplacée' : 'placée'} en entier : ${jours.map(dateLongue).join(', ')}.`}</p>}
          {passes.length > 0 && <p className="pl-dialogue__note">{`${majuscule(passes.map(dateLongue).join(', '))} : ${passes.length > 1 ? 'jours passés, jamais marqués commencés, donc déplacés' : 'jour passé, jamais marqué commencé, donc déplacé'} aussi. Si le travail a été fait, marquez-le d’abord sur l’intervention.`}</p>}
          {nomEquipe && <p className="pl-dialogue__note">{`Équipe : ${nomEquipe}. La pose s’affichera sur sa ligne.`}</p>}
          {genante && <p role="status" className="pl-avis">{`${genante.toute_l_equipe ? genante.equipe_nom : (genante.personnes ?? []).join(', ')} : ${minuscule(genante.libelle ?? genante.type_libelle ?? 'indisponible')} le ${dateLongue(tombe(genante))}. Choisissez un autre jour ou une autre personne.`}</p>}
          {pris.length > 0 && <p role="status" className="pl-avis">{direPris(pris)}</p>}
          {jalons.length > 0 && <p role="status" className="pl-avis">{`${jalons.map((x) => `${x.type_libelle} ${x.type === 'raccordement' ? 'prévu' : 'prévue'} le ${dateLongue(x.date)}`).join(', ')}, avant la fin de cette pose : ${suivent.length ? (suivre ? 'sa date change aussi.' : 'choisissez un jour plus tôt, ou déplacez-le aussi.') : 'choisissez un jour plus tôt, ou changez aussi cette date sur la fiche du chantier.'}`}</p>}
          {suivent.length > 0 && <label className="pl-dialogue__case"><input type="checkbox" checked={suivre} onChange={(e) => setSuivre(e.target.checked)} />{`Déplacer aussi ${suivent.map((x) => `${nomJalon(x)} au ${dateLongue(x.vers)}`).join(' et ')}`}</label>}
          {rendus.length > 0 && <p className="pl-dialogue__note">{`${majuscule(rendus.map((x) => `${nomJalon(x)} revient au ${dateLongue(x.date)}`).join(', '))}.`}</p>}
          {propose && (
            <p className="pl-dialogue__note">
              {compte && String(compte.id) === tech
                ? `Technicien proposé : ${propose}, présélectionné — technicien à confirmer.`
                : enLecture ? `Technicien proposé : ${propose}.`
                : `Technicien proposé : ${propose} — technicien à confirmer : choisissez-le dans la liste.`}
            </p>
          )}
          <p className="pl-dialogue__note">Le client n’est pas prévenu automatiquement : après l’enregistrement, un message WhatsApp prêt vous est proposé.</p>
          {retirable && commences.length > 0 && <p className="pl-dialogue__note">Cette pose a déjà commencé : elle ne se retire plus du planning.</p>}
          {refus && (
            <p role="alert" className="pl-refus">
              {refus.champ ? `${refus.champ} : ${refus.texte}` : majuscule(refus.texte)}{' '}
              <Link to={`/chantiers?id=${cible.installation_id}`}>Ouvrir la fiche du chantier</Link>
            </p>
          )}
          <div className="pl-dialogue__pied">
            {envoi && <span role="status" className="pl-dialogue__encours">{ecrit ? 'Pose enregistrée. Le message au client se prépare…' : 'Enregistrement en cours…'}</span>}
            {/* PLA8-F2 — offert une fois les jours lus : une pose commencée ne se retire plus, elle le dit. */}
            {retirable && commences.length === 0 && <button type="button" className="pl-lien pl-dialogue__retirer" onClick={() => onRetirer(cible)}>Retirer du planning</button>}
            <button type="button" className="pl-bouton pl-bouton--doux" disabled={envoi && !ecrit} onClick={fermer}>{ecrit || aMoitie ? 'Fermer' : 'Annuler'}</button>
            <button type="submit" className="pl-bouton" aria-busy={envoi || undefined} disabled={envoi || enLecture || toutCommence || (cible.jour_total > 1 && !suite)}>{titre}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ACHT1900 (décision de Reda du 23/12) — le responsable SAISIT une indisponibilité
// d'équipe : équipe, du, au, motif. Le serveur la pose sur chaque membre ; le refus
// est dit avec son champ, tel que le serveur l'écrit.
const SANS_EQUIPE = 'Votre compte n’est rattaché à aucune équipe : le planning des autres équipes ne vous est pas visible. Votre responsable peut vous ajouter à la vôtre.'
const TYPES_INDISPO = [['conge', 'Congé'], ['formation', 'Formation'], ['arret', 'Arrêt (maladie / panne)'], ['autre', 'Autre']]
const CHAMPS_INDISPO = { du: 'Du', au: 'Au', motif: 'Motif', type: 'Type', equipe: 'Équipe' }
// G5 — les poses déjà placées sur l'équipe ces jours-là, lues par la route du planning
// (huit semaines au plus ; au-delà, l'écran dit jusqu'où il a regardé).
const SEMAINES_LUES = 8
async function dejaPlaces(equipeId, du, au) {
  const lundis = []
  for (let l = lundiDe(du); l <= au && lundis.length < SEMAINES_LUES; l = decaler(l, 7)) lundis.push(l)
  const semaines = await Promise.all(lundis.map((l) => installationsApi.getPlanningSemaine(l).then((x) => x.data)))
  const jours = semaines.flatMap((s) => (s.equipes ?? []).filter((e) => e.equipe_id === equipeId).flatMap((e) => e.jours ?? [])).filter((j) => du <= j.date && j.date <= au)
  const par = new Map()
  for (const j of jours) for (const c of j.cartes ?? []) par.set(c.installation_id, { client: c.client, jours: [...(par.get(c.installation_id)?.jours ?? []), j.date] })
  const fin = decaler(lundis[lundis.length - 1], 6)
  return { liste: [...par.values()], jusqua: fin < au ? fin : null }
}
function DialogueIndisponibilite({ equipes, depart, onFerme, onFait }) {
  const [equipe, setEquipe] = useState(equipes.length === 1 ? String(equipes[0].equipe_id) : '')
  const [du, setDu] = useState(depart || '')
  const [au, setAu] = useState(depart || '')
  const [type, setType] = useState('conge')
  const [motif, setMotif] = useState('')
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [places, setPlaces] = useState(null)
  const cle = equipe && du && au && du <= au ? `${equipe}|${du}|${au}` : null
  useEffect(() => {
    if (!cle) return undefined
    let vivant = true
    const [id, a, b] = cle.split('|')
    dejaPlaces(Number(id), a, b).then((x) => direPlaces(x), () => 'Les chantiers déjà placés ces jours-là n’ont pas pu être lus : vérifiez la grille.')
      .then((texte) => { if (vivant) setPlaces({ cle, texte }) })
    return () => { vivant = false }
  }, [cle])
  const avis = places?.cle === cle ? places.texte : ''
  const envoyer = async (e) => {
    e.preventDefault()
    if (!equipe) { setRefus('Équipe : choisissez l’équipe indisponible.'); return }
    if (!du || !au) { setRefus(`${du ? 'Au' : 'Du'} : donnez le premier et le dernier jour.`); return }
    setEnvoi(true); setRefus(null)
    try {
      await installationsApi.saisirIndisponibiliteEquipe(Number(equipe), { du, au, type, motif: motif.trim() })
      const reste = await dejaPlaces(Number(equipe), du, au).then((x) => (x.liste.length ? direPlaces(x) : '')).catch(() => avis)
      onFait(`${equipes.find((x) => String(x.equipe_id) === equipe)?.nom ?? 'Équipe'} indisponible.${reste ? ` ${reste}` : ''}`)
    } catch (err) {
      const { champ, texte } = refusServeur(err, 'L’indisponibilité n’a pas été enregistrée, réessayez.', CHAMPS_INDISPO)
      setRefus(champ ? `${champ} : ${texte}` : texte)
    } finally { setEnvoi(false) }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !envoi) onFerme() }}>
      <DialogContent className="chantiers-v2 pl-dialogue">
        <DialogHeader>
          <DialogTitle>Équipe indisponible</DialogTitle>
          <DialogDescription>Congé, formation, véhicule au garage : la grille hachure ces jours et les propositions de créneau les évitent.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={envoyer} className="pl-dialogue__form">
          <label className="pl-dialogue__champ">Équipe
            <select value={equipe} onChange={(e) => setEquipe(e.target.value)}>
              <option value="">Choisir l’équipe</option>
              {equipes.map((eq) => <option key={eq.equipe_id} value={eq.equipe_id}>{eq.nom}</option>)}
            </select>
          </label>
          <label className="pl-dialogue__champ">Du
            <input type="date" value={du} onChange={(e) => { setDu(e.target.value); if (!au || au < e.target.value) setAu(e.target.value) }} />
          </label>
          <label className="pl-dialogue__champ">Au
            <input type="date" value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} />
          </label>
          <label className="pl-dialogue__champ">Type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES_INDISPO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="pl-dialogue__champ">Motif
            <input type="text" value={motif} maxLength={120} placeholder="véhicule au garage, congé annuel…" onChange={(e) => setMotif(e.target.value)} />
          </label>
          {avis && <p role="status" className="pl-avis">{avis}</p>}
          {refus && <p role="alert" className="pl-refus">{refus}</p>}
          <div className="pl-dialogue__pied">
            {envoi && <span role="status" className="pl-dialogue__encours">Enregistrement en cours…</span>}
            <button type="button" className="pl-bouton pl-bouton--doux" disabled={envoi} onClick={onFerme}>Annuler</button>
            <button type="submit" className="pl-bouton" aria-busy={envoi || undefined} disabled={envoi}>Enregistrer l’indisponibilité</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// Le geste « planifier ce chantier » pour les autres vues (Aujourd'hui, Matériel) :
// le bouton ouvre CE dialogue ; sans les droits (ou au téléphone), il devient le
// lien « Ouvrir le planning », qui dit ce qu'il fait — ou rien (`sansRepli`).
export function GestePlanifier({ cible, libelle, className, onFait, sansRepli = false, attendre = false }) {
  const peut = usePeutPlanifier()
  const [ouvert, setOuvert] = useState(false)
  const [prepare, setPrepare] = useState(false)
  const pret = useCallback(() => setPrepare(false), [])
  if (!peut) return sansRepli ? null : <Link to="/planification" className={className}>Ouvrir le planning</Link>
  return (
    <>
      <button type="button" className={className} aria-busy={prepare || undefined} onClick={() => { if (attendre && !ouvert) setPrepare(true); setOuvert(true) }}>{prepare ? 'Préparation…' : libelle}</button>
      {ouvert && <DialoguePlanifier onPret={attendre ? pret : null} cible={cible} onFerme={() => setOuvert(false)} onFait={() => { setOuvert(false); onFait?.() }} />}
    </>
  )
}

// ACHT1404 écart 4 — recherche de l'en-tête (maquette : « Chantier, équipe, ville ou
// référence ») : sans accent ni casse. Une carte qui ne correspond pas est ESTOMPÉE,
// jamais retirée : une case occupée ne doit pas se lire « Libre ».
// Le sélecteur de la maquette (« Affichage » : Semaine, Mois, Carte). « Carte » ne
// s'affiche que si au moins un chantier de la semaine a une position SERVIE
// (ACHT1511, `latitude` / `longitude`) : sinon le bouton est omis plutôt que mort.
function SelecteurAffichage({ affichage, choisir, avecCarte }) {
  return (
    <div className="pl-vues" role="group" aria-label="Affichage">
      {[['semaine', 'Semaine'], ['mois', 'Mois'], ...(avecCarte ? [['carte', 'Carte']] : [])].map(([cle, libelle]) => (
        <button key={cle} type="button" className="pl-vues__choix" aria-pressed={affichage === cle} onClick={() => choisir(cle)}>{libelle}</button>
      ))}
    </div>
  )
}

const Fleche = ({ d }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
export function PlanningSemaine() {
  const [debut, setDebut] = useState(null)
  const [tour, setTour] = useState(0)
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [cible, setCible] = useState(null)
  const [survol, setSurvol] = useState(null)
  // ACHT1404 écart 4 — affichage (Semaine / Mois), recherche et heure de la dernière lecture.
  const [mois, setMois] = useState(null)
  const [carte, setCarte] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [luA, setLuA] = useState(null)
  // ACHT1900 — saisie (`indispo` = date de départ ou vrai) et retrait confirmé d'une indisponibilité.
  const [indispo, setIndispo] = useState(null)
  const [retrait, setRetrait] = useState(null)
  const [glisse, setGlisse] = useState(false)
  // Dernière pose placée d'ici : dite au-dessus de la grille, avec le geste qui la remet.
  const [placee, setPlacee] = useState(null)
  // Une écriture vient de partir : la grille la montre déjà, le serveur n'a pas encore resservi la semaine.
  const [enMaj, setEnMaj] = useState(false)
  // La semaine demandée, tant qu'elle n'est pas lue : dite, et un second clic n'en saute pas deux.
  const [enRoute, setEnRoute] = useState(null)
  // PLA7-F1 — la pose à retirer du planning, à confirmer.
  const [aRetirer, setARetirer] = useState(null)
  const [sansPosition, setSansPosition] = useState(null)
  const [avis, setAvis] = useState(null)
  // Semaines quittées : leurs propositions tombent souvent la semaine SUIVANTE, que le serveur
  // sert sans elles. Gardées, et relues après chaque écriture, elles y ont leur case pointillée (E5).
  const [quittees, setQuittees] = useState([])
  const [panneaux, setPanneaux] = useState({})
  // Les interventions des chantiers proposés : la proposition se juge sur ce que lit sa fenêtre.
  const [suites, setSuites] = useState({})
  const cadre = useRef(null)
  const [terrains, setTerrains] = useState([])
  useEffect(() => {
    let vivant = true
    lireEquipes().then((l) => { if (vivant) setTerrains(l) })
    return () => { vivant = false }
  }, [])
  const plein = useCadrePlein()
  const isMobile = useIsMobile()
  const peutPlanifier = usePeutPlanifier()
  const ecrit = useEcritChantiers()
  // P45-02 — les interventions se lisent avec un code des chantiers (`LectureDuModule`) : sans lui
  // (Admin Ventes) la route répond 403 et l'intercepteur ouvre un bandeau. Elle n'est pas appelée.
  const litInterventions = useDroitMetier('installation_voir') || ecrit
  const technicien = useEstTechnicien()
  useEffect(() => {
    let vivant = true
    installationsApi.getPlanningSemaine(debut)
      .then(({ data: d }) => {
        if (!vivant) return
        setData(sansMotifs(d)); setErreur(null); setEnMaj(false); setEnRoute(null); setLuA(Date.now())
      })
      .catch(() => { if (vivant) { setEnRoute(null); setErreur('Le planning de la semaine n’a pas pu être lu.') } })
    return () => { vivant = false }
  }, [debut, tour])
  // G7 — la première carte trouvée vient sous les yeux, dans la grille ou dans « À placer ».
  const q = norme(recherche)
  useEffect(() => {
    if (!q) return
    const vue = ['.pl-grille .pl-carte', '.pl-mois .pl-mois__carte', '.pl-placer__item'].map((x) => cadre.current?.querySelector(`${x}:not([data-hors-recherche])`)).find(Boolean)
    vue?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [q, data, mois])
  // Le planning ne sert pas (encore) les panneaux d'« À placer » : ils se lisent sur la fiche, UN
  // chantier à la fois. Une clé servie passe devant ; une lecture en échec ne dit rien.
  const sansPanneaux = (data?.a_placer ?? []).filter((p) => p.nb_panneaux === undefined).map((p) => p.installation_id).join(',')
  useEffect(() => {
    let vivant = true
    const lire = async () => {
      for (const id of sansPanneaux.split(',').filter(Boolean)) {
        const r = await installationsApi.getInstallation(id).catch(() => null)
        if (!vivant) return
        const n = Number(/(\d+) panneaux?\b/.exec(r?.data?.entete?.resume_materiel ?? '')?.[1])
        if (n > 0) setPanneaux((x) => ({ ...x, [id]: n }))
      }
    }
    lire().catch(() => {})
    return () => { vivant = false }
  }, [sansPanneaux])
  // AU5-1 — un compte sans code des chantiers (Admin Ventes) ne demande rien : le serveur refuserait.
  const aJuger = !litInterventions ? '' : [...new Set([...quittees, data].flatMap((s) => (s?.conflits ?? []).map((k) => k.remede?.installation_id)).filter((x) => x != null))].sort().join(',')
  useEffect(() => {
    let vivant = true
    Promise.all(aJuger.split(',').filter(Boolean).map(async (id) => {
      try { const l = await toutesLesPages((params) => installationsApi.getInterventions(params, { suppressErrorToast: true }), { installation: Number(id) }); return [id, Array.isArray(l) ? l : null] } catch { return [id, null] }
    })).then((l) => { if (vivant) setSuites(Object.fromEntries(l)) })
    return () => { vivant = false }
  }, [aJuger, data])
  if (erreur) {
    return <p role="alert" className="pl-refus">{erreur} <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setTour((t) => t + 1)}>Réessayer</button></p>
  }
  if (!data) return <Spinner />
  const jours = data.jours ?? []
  const premier = jours[0]?.date ?? data.debut
  const dernier = jours[jours.length - 1]?.date ?? data.debut
  const equipes = data.equipes ?? []
  // ACHT1426 — `peut_modifier` SERVI sur chaque carte et chaque « à placer » :
  // faux = aucun geste de planification (le serveur répondrait 403).
  const cartesServies = equipes.flatMap((eq) => (eq.jours ?? []).flatMap((j) => j.cartes ?? []))
  const conflits = conflitsDe(data)
  const conflit = conflits[0]
  const juger = (x, semaines) => jugerRemede(x, suites[x.installation_id], semaines, terrains)
  const lues = [...quittees.filter((s) => s.debut !== data.debut), data]
  const remede = remedesDe([data]).filter((x) => x.conflit === conflit).map((x) => juger(x, lues))[0]
  // PLA5-M1 — après une écriture, les semaines quittées sont RELUES : leurs propositions sont
  // recalculées par le serveur, la case « Proposé ici » ne retombe pas sur « Libre ».
  const relire = () => {
    const lundis = quittees.map((s) => s.debut)
    setEnMaj(true); setQuittees([]); setTour((t) => t + 1)
    Promise.all(lundis.map(async (l) => { try { return sansMotifs((await installationsApi.getPlanningSemaine(l)).data) } catch { return null } }))
      .then((lues) => setQuittees((l) => [...lues.filter((s) => s && !l.some((x) => x.debut === s.debut)), ...l]))
  }
  const poser = (ecrits) => { setData((d) => placerCartes(d, ecrits, quittees)); relire() }
  const fini = (fait, relu) => { setCible(null); setPlacee(fait ?? null); if (!relu) relire() }
  const aller = (lundi) => { setQuittees((l) => [...l.filter((s) => s.debut !== data.debut), data]); if (lundi !== debut) setEnRoute(lundi); setDebut(lundi) }
  const tourner = (sens) => (mois ? setMois(moisVoisin(mois, sens)) : !enRoute && aller(decaler(data.debut, 7 * sens)))
  // ACHT1900 — indisponibilités SERVIES (liste, vide si aucune ; `null` avant le lot 3).
  // Saisir et retirer : `peut_saisir_indisponibilite` servi ET droit d'écrire les chantiers (P43-03).
  const indispos = data.indisponibilites ?? []
  const peutSaisir = data.peut_saisir_indisponibilite === true && ecrit && !isMobile
  const equipesNommees = equipes.filter((e) => e.equipe_id != null)
  const risques = data.meteo?.risques ?? []
  // « Proposé ici » (maquette) : le remède d'un conflit, posé sur la ligne et le jour qu'il vise.
  const remedes = remedesDe(lues).filter((x) => !x.pris).map((x) => juger(x, lues)).filter((x) => !x.empeche)
  const vise = (x, eq) => (x.equipe_id != null ? x.equipe_id === eq.equipe_id : x.technicien_id != null && x.technicien_id === eq.technicien_id)
  const servi = (date) => jours.some((j) => j.date === date)
  // Personne proposée sans équipe ni carte cette semaine : le serveur ne sert pas sa ligne, donc
  // la proposition ne se voyait nulle part. Sa ligne ne porte que la proposition, jamais « Libre ».
  const ajoutees = remedes.filter((x, i) => x.equipe_id == null && x.technicien_id != null && x.nom_personne && servi(x.date) && !equipes.some((eq) => vise(x, eq))
    && remedes.findIndex((y) => y.equipe_id == null && y.technicien_id === x.technicien_id) === i)
    .map((x) => ({ equipe_id: null, technicien_id: x.technicien_id, nom: x.nom_personne, initiale: x.nom_personne.trim().charAt(0).toUpperCase(), jours: [], ajoutee: true }))
  // PLA6-F3 — un compte dont aucune équipe n'est la sienne : une phrase, pas une case par jour.
  const sansEquipe = equipes.length > 0 && equipes.every((e) => e.lecture_partielle && !(e.jours ?? []).some((j) => j.cartes?.length > 0))
  const chargeDe = (eq) => (data.charge ?? []).find((ch) => ch.equipe_id === eq.equipe_id && (ch.technicien_id ?? null) === (eq.technicien_id ?? null))
  const absencesDe = (eq) => absencesDeLaLigne(indispos, eq)
  const trouve = equipes.some((eq) => correspond(q, eq.nom) || (eq.jours ?? []).some((j) => (j.cartes ?? []).some((c) => correspond(q, c.client, c.ville, c.reference, eq.nom))))
    || (data.a_placer ?? []).some((p) => correspond(q, p.client, p.ville, p.reference))
  // G8 — la ligne d'une personne dont l'équipe pose ce jour-là n'est pas « Libre ».
  const equipeAuTravail = (eq, date) => (eq.technicien_id == null ? null : equipes.find((e) => e.equipe_id != null
    && terrains.some((t) => t.id === e.equipe_id && (t.chef === eq.technicien_id || (t.membres ?? []).includes(eq.technicien_id)))
    && (e.jours ?? []).some((j) => j.date === date && j.cartes?.length > 0))?.nom ?? null)
  const jusquAu = (libelle, date) => `${minuscule(libelle ?? 'indisponible')} jusqu’au ${abrege(date)} ${quantieme(date)}`
  const raisonsDe = (eq) => [...new Set([
    ...(chargeDe(eq)?.raisons_indisponibles ?? []).map((x) => jusquAu(x.libelle, x.jusquau)),
    ...(eq.technicien_id == null ? [] : absencesDe(eq).map((x) => jusquAu(x.libelle, x.au))),
  ])]
  // Bureau seulement : le Technicien reçoit `meteo` nul par règle, pas faute de prévision.
  const meteo = data.meteo !== undefined && !technicien ? bandeMeteo(data, todayISO()) : null
  const retirer = () => {
    const x = retrait
    setRetrait(null); setAvis('Retrait de l’indisponibilité en cours…')
    installationsApi.retirerIndisponibilitesEquipe(x.equipe_id, x.ids)
      .then(() => { setAvis('Indisponibilité retirée.'); relire() })
      .catch((err) => setAvis(refusServeur(err, 'Retrait impossible, réessayez.').texte))
  }
  // ACHT1404 (T1-5) — « À placer » se glisse sur un jour de la grille, comme la maquette :
  // le dépôt ouvre le MÊME dialogue, date du jour déposé pré-remplie (rien n'est écrit
  // avant « Planifier la pose »). La poignée reste un bouton : clavier et tablette.
  const placables = (data.a_placer ?? []).filter((p) => p.prete && peutPlanifier && p.peut_modifier !== false)
  const viser = (p, date) => setCible({ installation_id: p.installation_id, reference: p.reference, client: p.client, ...(date ? { date } : {}) })
  // G6 — une pose déjà datée se glisse aussi. Déposée sur une AUTRE ligne, elle annonce son équipe
  // (ou sa personne) ; sur la sienne, seul le jour change.
  const redater = (c, date, eq, nouvelle) => setCible({ installation_id: c.installation_id, reference: c.reference, client: c.client, intervention_id: c.intervention_id, jour_total: c.jour_total, retard_jours: c.retard_jours,
    ligne: { equipe_id: eq.equipe_id, technicien_id: eq.technicien_id }, replanifier: true, ancienne_date: date, date: nouvelle?.date ?? date, ...(nouvelle && cleLigne(nouvelle.eq) !== cleLigne(eq) ? ligneVisee(nouvelle.eq) : {}) })
  const glisser = (texte) => ({
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', texte); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.dataset.source = 'oui'; setGlisse(true) },
    onDragEnd: (e) => { delete e.currentTarget.dataset.source; setGlisse(false); setSurvol(null) },
  })
  // Une carte de la grille déposée sur « À placer » : sa pose se retire, après confirmation.
  const retour = peutPlanifier ? {
    onDragOver: (e) => { e.preventDefault(); setSurvol('a_placer') },
    onDragLeave: () => setSurvol(null),
    onDrop: (e) => {
      e.preventDefault(); setSurvol(null); setGlisse(false)
      const texte = e.dataTransfer?.getData('text/plain') ?? ''
      const c = cartesServies.find((x) => texte === `pose:${x.intervention_id}`)
      if (c) setARetirer({ installation_id: c.installation_id, reference: c.reference, client: c.client })
    },
  } : {}
  const retirable = peutPlanifier && cartesServies.some((c) => c.type === 'pose' && c.intervention_id != null && c.peut_modifier !== false)
  const depot = (cle, date, eq) => (peutPlanifier ? {
    onDragOver: (e) => { e.preventDefault(); setSurvol(cle) },
    onDragLeave: () => setSurvol(null),
    onDrop: (e) => {
      e.preventDefault(); setSurvol(null); setGlisse(false)
      const texte = e.dataTransfer?.getData('text/plain') ?? ''
      const p = placables.find((x) => String(x.installation_id) === texte)
      if (p) { setCible({ installation_id: p.installation_id, reference: p.reference, client: p.client, date, ...ligneVisee(eq) }); return }
      for (const de of equipes) for (const j of de.jours ?? []) for (const c of j.cartes ?? []) {
        if (texte === `pose:${c.intervention_id}` && (j.date !== date || cleLigne(de) !== cleLigne(eq))) redater(c, j.date, de, { date, eq })
      }
    },
  } : {})
  const choisirAffichage = (cle) => { setCarte(cle === 'carte'); setMois(cle === 'mois' ? decaler(data.debut, 3).slice(0, 7) : null) }
  // Clé absente = serveur sans positions, pas de vue Carte ; clé vide = la vue s'ouvre et le dit.
  const avecCarte = cartesServies.length === 0 || cartesServies.some((c) => c.latitude !== undefined)
  const enCarte = carte && avecCarte && !mois
  // En-tête de la maquette : la recherche puis « Tout est à jour · heure » (l'heure de
  // la dernière lecture réussie du planning). En plein cadre ils se rangent dans
  // l'en-tête du module ; sinon au-dessus de la grille.
  const outils = (
    <>
      <ChampRechercheModule valeur={recherche} onChange={setRecherche} libelle="Rechercher dans le planning" placeholder="Chantier, équipe, ville ou référence" />
      <AJourModule lueA={luA} />
    </>
  )
  return (
    <div className="pl-planning" ref={cadre}>
      {plein ? <DansEnteteModule>{outils}</DansEnteteModule> : null}
      <section className="pl-semaine" data-large={auLarge([...equipes, ...ajoutees])} aria-label={mois ? 'Planning du mois' : 'Planning de la semaine'}>
        {!plein && <div className="pl-outils">{outils}</div>}
        <div className="pl-barre">
          <button type="button" className="pl-nav" aria-label={mois ? 'Mois précédent' : 'Semaine précédente'} aria-disabled={(!mois && enRoute) ? true : undefined} onClick={() => tourner(-1)}><Fleche d="M15 18l-6-6 6-6" /></button>
          <button type="button" className="pl-nav" aria-label={mois ? 'Mois suivant' : 'Semaine suivante'} aria-disabled={(!mois && enRoute) ? true : undefined} onClick={() => tourner(1)}><Fleche d="M9 18l6-6-6-6" /></button>
          <h2 className="pl-barre__titre">{mois ? titreMois(mois) : `Semaine du ${quantieme(data.debut)} ${moisFr(data.debut)}`}</h2>
          {!mois && (enMaj || enRoute) && <span className="pl-barre__sous" role="status">{enRoute ? `Lecture du ${quantieme(enRoute)} ${moisFr(enRoute)}…` : 'Mise à jour de la semaine…'}</span>}
          {!mois && !enMaj && !enRoute && <span className="pl-barre__sous">{`${abrege(premier)} ${quantieme(premier)} au ${abrege(dernier)} ${quantieme(dernier)} · ${equipesNommees.length} ${pluriel(equipesNommees.length, 'équipe')}`}</span>}
          {!mois && !enCarte && peutSaisir && equipesNommees.length > 0 && (
            <button type="button" className="pl-bouton pl-bouton--doux pl-barre__geste" aria-label="Équipe indisponible : saisir une indisponibilité" onClick={() => setIndispo(true)}>Indisponibilité</button>
          )}
          <SelecteurAffichage affichage={mois ? 'mois' : enCarte ? 'carte' : 'semaine'} choisir={choisirAffichage} avecCarte={avecCarte} />
        </div>
        {placee?.retiree && (
          <div className="pl-placee" role="status">
            <span>{`${placee.client} : pose retirée du ${abrege(placee.avant.date)} ${quantieme(placee.avant.date)} ${moisFr(placee.avant.date)}, le chantier revient dans « À placer ».`}</span>
            {placee.avant.date >= todayISO() && <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setCible({ installation_id: placee.installation_id, reference: placee.reference, client: placee.client, jours_avant: placee.jours_avant, ...placee.avant })}>{`Remettre au ${abrege(placee.avant.date)} ${quantieme(placee.avant.date)}`}</button>}
            <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setPlacee(null)}>Masquer</button>
          </div>
        )}
        {placee && !placee.retiree && (
          <div className="pl-placee" role="status">
            <span>{placee.partie ? `${placee.client} : ${minuscule(placee.partie)}` : `${placee.client} : pose ${placee.avant && placee.avant.date === placee.date ? 'gardée le' : placee.avant ? `déplacée du ${abrege(placee.avant.date)} ${quantieme(placee.avant.date)} au` : 'placée le'} ${abrege(placee.date)} ${quantieme(placee.date)} ${moisFr(placee.date)}.`}{!placee.partie && placee.avant && placee.avant.date !== placee.date && placee.avant.date < todayISO() ? ' L’ancien jour est passé.' : ''}{!placee.partie && placee.jours?.length > 1 ? ` La pose finit le ${dateLongue(placee.jours[placee.jours.length - 1])}.` : ''}{placee.sans_message ? ` ${placee.sans_message}` : ''}</span>
            {placee.avant && placee.avant.date >= todayISO()
              ? <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setCible({ ...placee, replanifier: true, date: placee.avant.date, technicien_id: placee.avant.technicien_id, nom_personne: placee.avant.nom_personne, equipe_id: placee.avant.equipe_id, ancienne_date: placee.date })}>{placee.avant.date === placee.date ? 'Remettre comme avant' : `Remettre au ${abrege(placee.avant.date)} ${quantieme(placee.avant.date)}`}</button>
              : <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setCible({ ...placee, jours_avant: undefined, replanifier: true, ancienne_date: placee.date })}>Changer la date</button>}
            {!placee.avant && <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setARetirer({ installation_id: placee.installation_id, reference: placee.reference, client: placee.client })}>Retirer du planning</button>}
            <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setPlacee(null)}>Masquer</button>
          </div>
        )}
        {avis && (
          <div className="pl-placee" role="status">
            <span>{avis}</span>
            <button type="button" className="pl-bouton pl-bouton--doux" onClick={() => setAvis(null)}>Masquer</button>
          </div>
        )}
        {!mois && <RechercheAilleurs saisie={recherche} trouve={trouve} periode="cette semaine" annee={Number(data.debut.slice(0, 4))} dansLaPeriode={(d) => lundiDe(d) === data.debut} onAller={(d) => aller(lundiDe(d))} />}
        {mois && <PlanningMois key={mois} juger={juger} mois={mois} q={q} saisie={recherche} onMois={setMois} onSemaine={(lundi) => { aller(lundi); setMois(null) }} />}
        {enCarte && <PlanningCarte equipes={equipes} q={q} onPosition={peutPlanifier ? setSansPosition : null} />}
        {!mois && !enCarte && <div className="pl-grille" role="region" aria-label="Grille de la semaine" tabIndex={0} aria-busy={enRoute ? true : undefined} data-meteo={meteo ? 'oui' : undefined} data-glisse={glisse ? 'oui' : undefined} style={{ '--pl-jours': jours.length }}>
          <span className="pl-grille__coin">Équipes</span>
          {jours.map((j) => (
            <span key={j.date} className="pl-grille__jour"><span>{majuscule(abrege(j.date))}</span><strong>{quantieme(j.date)}</strong></span>
          ))}
          {meteo && <BandeMeteo bande={meteo} jours={jours} onPosition={peutPlanifier ? setSansPosition : null} />}
          {sansEquipe ? <p className="pl-grille__note">{SANS_EQUIPE}</p> : [...equipes, ...ajoutees].map((eq) => (
            <BandeEquipe key={`e${eq.equipe_id}t${eq.technicien_id ?? ''}`} eq={eq} jours={jours} absences={absencesDe(eq)}
              conflits={conflits} proposes={remedes.filter((x) => vise(x, eq))} raisons={raisonsDe(eq)} cartesServies={cartesServies} risques={risques} q={q}
              survol={survol} depot={depot} glisser={glisser} onPlanifier={peutPlanifier ? viser : null}
              onRedater={peutPlanifier ? redater : null} onValider={peutPlanifier ? setCible : null} onVoir={(date) => aller(lundiDe(date))} equipeAuTravail={equipeAuTravail} onRetirer={peutSaisir ? setRetrait : null} />
          ))}
        </div>}
        {/* ACHT1527 — la légende SERVIE (les quatre formes de la maquette, dans l'ordre) ;
            un serveur d'avant le lot 3 garde les deux entrées d'origine. */}
        <div className="pl-legende">
          {(data.legende ?? []).length > 0
            ? data.legende.map((l) => <span key={l.cle} title={l.cle === 'conflit' ? l.libelle : undefined}><span className="pl-legende__forme" data-forme={l.cle} aria-hidden="true" />{l.cle === 'conflit' ? <><span className="pl-legende__alerte" data-court="Conflit"><Alerte /></span><span className="sr-only">{l.libelle}</span></> : l.libelle}</span>)
            : (
              <>
                <span><span className="pl-legende__plein" aria-hidden="true" />Plein : planifié</span>
                <span><span className="pl-legende__conflit" aria-hidden="true" />Bordure orange et ⚠ : deux chantiers le même jour</span>
              </>
            )}
        </div>
      </section>
      <div className="pl-cote" data-large={auLarge(equipes, data.a_placer, conflits)} data-aise={equipes.length <= 4 && (data.a_placer ?? []).length <= 2 ? 'oui' : undefined}>
        {conflit && (
          <section className="pl-conflit" aria-label="Conflit à régler">
            <span className="pl-conflit__sur"><Alerte />{conflits.length === 1 ? `Un conflit ${jourFr(conflit.date)} ${quantieme(conflit.date)}` : `${conflits.length} conflits, le premier ${jourFr(conflit.date)} ${quantieme(conflit.date)}`}</span>
            <p className="pl-conflit__titre">{conflit.genre === 'absence' ? `${phraseConflit(conflit, cartesServies)} ${jourFr(conflit.date)} ${quantieme(conflit.date)}` : `${phraseConflit(conflit, cartesServies)} le même jour`}</p>
            <p className="pl-conflit__texte">{conflit.genre === 'absence'
              ? `${majuscule(conflit.absence.libelle ?? conflit.absence.type_libelle ?? 'Indisponible')} : la pose de ${conflit.poses.map((c) => c.client).join(' et ')} tombe ce jour-là. Changez sa date ou son équipe.`
              : remede?.empeche
              ? `Aucun créneau sûr à proposer pour ${remede.client} : ${remede.empeche}`
              : remede
              ? `Décaler ${remede.client} au ${dateLongue(remede.date)} avec ${[remede.nom_personne?.trim() || remede.technicien_nom, remede.equipe_nom && `(${remede.equipe_nom})`].filter(Boolean).join(' ')}. ${raisonRemede(remede)}`
              : 'Aucun créneau libre trouvé dans les jours qui suivent : choisissez une date sur la fiche du chantier.'}</p>
            {remede?.jalon && !remede.empeche && <p className="pl-conflit__texte">{`Déplace aussi ${nomJalon(remede.jalon)} du ${dateLongue(remede.jalon.date)}, prévu${remede.jalon.type === 'raccordement' ? '' : 'e'} avant cette pose.`}</p>}
            {conflit.genre === 'absence' && peutPlanifier && conflit.poses[0].peut_modifier !== false && (
              <button type="button" className="pl-conflit__action" onClick={() => (conflit.poses[0].intervention_id == null ? viser(conflit.poses[0], conflit.date) : redater(conflit.poses[0], conflit.date, conflit.eq))}>
                <Coche taille={18} />{`Régler le conflit de ${jourFr(conflit.date)}`}
              </button>
            )}
            {remede && peutPlanifier && remede.modifiable && (
              <button type="button" className="pl-conflit__action" onClick={() => setCible(remede)}>
                <Coche taille={18} />{`Régler le conflit de ${jourFr(conflit.date)}`}
              </button>
            )}
            {conflits.slice(1, 3).map((k) => <p key={`${k.genre}${k.date}${k.ligne ?? ''}${(k.cartes ?? []).join('-')}`} className="pl-conflit__texte pl-conflit__texte--aussi">{`Aussi : ${phraseConflit(k, cartesServies)} ${jourFr(k.date)} ${quantieme(k.date)}.${remedesDe([data]).find((x) => x.conflit === k)?.pris ? ' Son créneau sera cherché une fois le premier conflit réglé.' : ''}`}</p>)}
            {conflits.length > 3 && <p className="pl-conflit__texte">{`Et ${conflits.length - 3} ${pluriel(conflits.length - 3, 'autre')}, encadrés en rouge dans la grille.`}</p>}
            {!isMobile && !peutPlanifier && <p className="pl-conflit__texte">{`Lecture seule avec votre compte : un responsable des chantiers règle ce conflit${(data.a_placer ?? []).length > 0 ? ' et fixe les dates' : ''}.`}</p>}
            {remede && isMobile && <p className="pl-conflit__texte">Lecture seule sur téléphone : la replanification se fait au bureau.</p>}
          </section>
        )}
        <section className="pl-placer" aria-label="À placer" data-survol={survol === 'a_placer' ? 'oui' : undefined} {...retour}>
          <h2 className="pl-cote__titre">À placer {Number.isInteger(data.nb_prets_a_poser) && <span><strong>{`${data.nb_prets_a_poser || 'Aucun'} ${pluriel(data.nb_prets_a_poser, 'prêt')}`}</strong>{` à poser, ${pluriel(data.nb_prets_a_poser, 'daté')} ou non`}</span>}</h2>
          {(data.a_placer ?? []).length === 0 && <p className="pl-placer__detail">{equipes.some((e) => e.lecture_partielle) ? 'Aucun chantier sans date parmi ceux que vous suivez.' : 'Aucun chantier sans date.'}</p>}
          {(data.a_placer ?? []).length > 0 && !conflit && !peutPlanifier && !isMobile && <p className="pl-placer__detail pl-placer__lecture">Lecture seule avec votre compte : un responsable des chantiers fixe les dates.</p>}
          {[...(data.a_placer ?? [])].sort((a, b) => Boolean(b.prete) - Boolean(a.prete)).map((p) => {
            const prete = Boolean(p.prete)
            // Le dossier réseau avertit sans bloquer : dit tel que servi, et jamais « en règle » : `null` veut aussi dire « non concerné ».
            const dossier = p.avertissement_dossier
            const manques = (p.manques ?? []).map((m) => MANQUES[m]).filter(Boolean)
            const placable = placables.includes(p)
            const nbPanneaux = p.nb_panneaux ?? panneaux[p.installation_id]
            const points = <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{[5, 12, 19].flatMap((y) => [9, 15].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}</svg>
            return (
              <div key={p.installation_id} className="pl-placer__item" data-prete={prete ? 'oui' : 'non'} aria-disabled={prete ? undefined : 'true'} data-hors-recherche={correspond(q, p.client, p.ville, p.reference) ? undefined : 'oui'} {...(placable ? glisser(String(p.installation_id)) : {})}>
                {/* ACHT1404 écart 5 — maquette : poignée à gauche d'une carte prête, cadenas sur celle qui attend. */}
                {placable && (
                  <button type="button" className="pl-placer__poignee" aria-label={`Planifier ${p.client}`} title="Glisser sur un jour de la grille, ou toucher pour choisir la date" onClick={() => viser(p)}>{points}</button>
                )}
                {!prete && (
                  <span className="pl-placer__cadenas" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                  </span>
                )}
                <div className="pl-placer__texte">
                  <Link to={`/chantiers?id=${p.installation_id}`} className="pl-placer__titre">{p.ville ? `${p.client} — ${p.ville}` : p.client}</Link>
                  <span className="pl-placer__detail">{[nbPanneaux > 0 && `${nbPanneaux} ${nbPanneaux > 1 ? 'panneaux' : 'panneau'}`, kwc(p.puissance_kwc) ?? 'Puissance à renseigner'].filter(Boolean).join(' · ')}</span>
                  {prete
                    ? <span className="pl-placer__ok"><Coche taille={12} />Prête : matériel et acompte en règle</span>
                    : <span className="pl-placer__manque">{`Attend ${manques.join(' et ') || 'sa préparation'}`}</span>}
                  {dossier && <Link to={`/chantiers?id=${p.installation_id}`} className="pl-placer__dossier" title="N’empêche pas de fixer la date. Le champ est sur la fiche, dans « Tout le détail », Dossier réglementaire." aria-label={`${dossier} : ouvrir la fiche de ${p.client}`}>{dossier}</Link>}
                  {/* Plus de deux cartes : « Attend l'acompte » suffit, la phrase cède sa ligne à la carte suivante (F1). */}
                  {!prete && manques.length > 0 && data.a_placer.length <= 2 && (
                    <span className="pl-placer__detail pl-placer__suite">{`Se place dès que ${manques.join(' et ')} ${manques.length > 1 ? 'sont' : 'est'} en règle.`}</span>
                  )}
                </div>
              </div>
            )
          })}
          <PiedAPlacer glisser={placables.length > 0} retirable={retirable} nb={(data.a_placer ?? []).length} />
        </section>
        <section className="pl-charge" aria-label="Charge de la semaine">
          <h2 className="pl-cote__titre">Charge de la semaine</h2>
          {sansEquipe && <p className="pl-placer__detail">Aucune équipe à compter pour votre compte.</p>}
          {(sansEquipe ? [] : data.charge ?? []).map((ch) => {
            const eq = equipes.find((e) => e.equipe_id === ch.equipe_id && (e.technicien_id ?? null) === (ch.technicien_id ?? null))
            const occupes = new Set((eq?.jours ?? []).filter((j) => j.cartes.length).map((j) => j.date))
            const doubles = new Set(ch.jours_en_double ?? [])
            // ACHT1404 écart 6 — maquette : « 4 jours · lun. 21 au jeu. 24 », « Lundi en double ».
            // Les jours viennent des cartes déjà servies dans la grille (aucune clé nouvelle) :
            // une plage si les jours se suivent, sinon la liste ; sans ligne dans la grille, rien.
            const dates = jours.map((j) => j.date).filter((d) => occupes.has(d))
            const court = (d) => `${abrege(d)} ${quantieme(d)}`
            const suivis = dates.every((d, i) => i === 0 || jours.findIndex((j) => j.date === d) === jours.findIndex((j) => j.date === dates[i - 1]) + 1)
            // ACHT1527 — `premier_jour` / `dernier_jour` SERVIS font foi (« lun. 21 au jeu. 24 ») ;
            // sans eux (serveur d'avant le lot 3) la plage se lit sur les cartes de la grille.
            // un premier et un dernier jour qui enjambent un jour libre (jeudi et samedi) s'écrivent
            // jour par jour, sinon « jeu. 24 au sam. 26 » compte le vendredi.
            const troue = !suivis && dates.length === ch.jours_occupes
            const servi = ch.premier_jour !== undefined && !troue
            const [du, au] = [ch.premier_jour, ch.dernier_jour]
            const plageCartes = dates.length === 0 ? null : dates.length === 1 ? court(dates[0])
              : suivis ? `${court(dates[0])} au ${court(dates[dates.length - 1])}` : dates.map(court).join(', ')
            const longCartes = dates.length > 1 && suivis ? `du ${jourFr(dates[0])} ${quantieme(dates[0])} au ${jourFr(dates[dates.length - 1])} ${quantieme(dates[dates.length - 1])}` : dates.map((d) => `${jourFr(d)} ${quantieme(d)}`).join(', ')
            const plageServie = !du ? null : !au || au === du ? court(du) : `${court(du)} au ${court(au)}`
            const longServi = !du ? '' : !au || au === du ? `${jourFr(du)} ${quantieme(du)}` : `du ${jourFr(du)} ${quantieme(du)} au ${jourFr(au)} ${quantieme(au)}`
            // Jours où TOUTE l'équipe est indisponible (ACHT1900) : hachurés, et dits (« congé ven. 25 »).
            const siennes = absencesDe(ch).filter((x) => x.toute_l_equipe || ch.technicien_id != null)
            const absents = new Set([...(ch.jours_indisponibles ?? []), ...(ch.technicien_id == null ? [] : siennes.flatMap((x) => x.jours ?? []))])
            const motifDe = (d) => siennes.find((x) => (x.jours ?? []).includes(d))?.libelle
            // Une absence se dit UNE fois (E6) : à la place de la plage si elle tient sur la ligne,
            // comme la maquette (« 1 jour · congé ven. 25 »), sinon sous la barre.
            const absences = direAbsences(jours, absents, motifDe)
            const surLaLigne = absences.length === 1 && absences[0].length <= 20
            // E7 — un poseur absent sur deux : l'équipe n'est pas indisponible, mais cela se dit.
            const partielles = absencesDe(ch).filter((x) => !siennes.includes(x)).map((x) => `${(x.personnes ?? []).join(', ')} : ${direAbsences(jours, new Set(x.jours ?? []), () => x.libelle).join(', ')}`)
            const avec = jours.map((j) => [equipeAuTravail(ch, j.date), court(j.date)]).filter(([nom]) => nom)
            const dessous = [!surLaLigne && majuscule(absences.join(', ')), ...partielles, avec.length > 0 && `Avec ${[...new Set(avec.map(([nom]) => nom))].join(', ')} : ${avec.map(([, d]) => d).join(', ')}`].filter(Boolean)
            const plage = surLaLigne ? absences[0] : servi ? plageServie : plageCartes
            const long = [servi ? longServi : longCartes, ...absences, ...dessous.slice(surLaLigne || absences.length === 0 ? 0 : 1)].filter(Boolean).join(', ')
            // PLA4-M4 — posé pendant l'absence : le jour garde ses hachures, en rouge.
            const surAbsence = conflits.filter((k) => k.ligne === cleLigne(ch)).map((k) => k.date)
            const poseAbsent = surAbsence.length > 0 && `${majuscule(surAbsence.map(jourFr).join(', '))} : posé pendant l’absence`
            const enDoubleLe = [...doubles].map((d) => jourFr(d)).join(', ')
            // Compte borné : une ligne qu'il ne lit pas en entier ne se dit jamais « 0 jour ».
            const partielle = eq?.lecture_partielle === true
            const compte = partielle ? (ch.jours_occupes ? `${pluriel(ch.jours_occupes, 'jour')} ${pluriel(ch.jours_occupes, 'visible')}` : 'non visible') : pluriel(ch.jours_occupes, 'jour')
            const nombre = partielle && !ch.jours_occupes ? null : ch.jours_occupes
            return (
              <div key={ch.equipe_id ?? (ch.technicien_id ? `t${ch.technicien_id}` : 'sans')} className="pl-charge__equipe" role="img"
                aria-label={`${ch.nom} : ${[nombre, compte].filter((x) => x != null).join(' ')}${long ? `, ${long}` : ''}${enDoubleLe ? `, ${enDoubleLe} en double` : ''}${poseAbsent ? `, ${poseAbsent}` : ''}`}>
                <div className="pl-charge__ligne"><span>{ch.nom}</span>{nombre != null && <strong>{nombre}</strong>}
                  <em>{[compte, plage].filter(Boolean).join(' · ').replace(/\. (\d)/g, '.\u00a0$1')}</em></div>
                <div className="pl-charge__barre">
                  {jours.map((j) => <span key={j.date} data-etat={surAbsence.includes(j.date) ? 'absence' : doubles.has(j.date) ? 'double' : occupes.has(j.date) ? 'occupe' : absents.has(j.date) ? 'indisponible' : 'libre'} />)}
                </div>
                {enDoubleLe && <span className="pl-charge__double">{majuscule(`${enDoubleLe} en double`)}</span>}
                {poseAbsent && <span className="pl-charge__double">{poseAbsent}</span>}
                {dessous.map((t) => <span key={t} className="pl-charge__absence">{t}</span>)}
              </div>
            )
          })}
        </section>
      </div>
      {cible && <DialoguePlanifier cible={cible} onFerme={() => setCible(null)} onFait={fini} onEcrit={poser} onRetirer={(c) => { setCible(null); setARetirer(c) }} />}
      {sansPosition && <DialoguePosition chantiers={sansPosition} onFerme={() => setSansPosition(null)} onFait={(faits) => { setSansPosition(null); setAvis(`Position enregistrée : ${faits.map((c) => c.client).join(', ')}.`); relire() }} />}
      {aRetirer && <DialogueRetirer cible={aRetirer} onFerme={() => setARetirer(null)} onFait={(fait, places) => { setARetirer(null); setPlacee(fait); poser({ installation_id: aRetirer.installation_id, places }) }} />}
      {indispo && <DialogueIndisponibilite equipes={equipesNommees} depart={typeof indispo === 'string' ? indispo : ''} onFerme={() => setIndispo(null)} onFait={(texte) => { setIndispo(null); setAvis(texte || null); relire() }} />}
      <AlertDialog open={!!retrait} onOpenChange={(o) => { if (!o) setRetrait(null) }}>
        <AlertDialogContent className="chantiers-v2 pl-dialogue">
          <AlertDialogHeader>
            <AlertDialogTitle>Retirer l’indisponibilité</AlertDialogTitle>
            <AlertDialogDescription>
              {retrait && `${majuscule(retrait.libelle ?? retrait.type_libelle ?? 'Indisponibilité')} · ${retrait.equipe_nom}, ${retrait.du === retrait.au ? `le ${dateLongue(retrait.du)}` : `du ${dateLongue(retrait.du)} au ${dateLongue(retrait.au)}`}. ${retrait.toute_l_equipe ? 'L’équipe redevient disponible' : `${enPersonnes(retrait.personnes)} ${(retrait.personnes ?? []).length > 1 ? 'redeviennent disponibles' : 'redevient disponible'}`} ces jours-là.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={retirer}>Retirer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

const TABS = [
  { value: 'planning', label: 'Planning', icon: CalendarRange },
  { value: 'calendrier', label: 'Calendrier techniciens', icon: Users },
  { value: 'ma-tournee', label: 'Ma tournée', icon: Navigation },
  { value: 'charge', label: 'Plan de charge', icon: Gauge },
  { value: 'camionnettes', label: 'Camionnettes', icon: Truck },
  { value: 'outils', label: 'Outils chantier', icon: Wrench },
]

/* fin-ecrans (Planning-N1) — les vues d'avant restent joignables, mais par UN accès
   discret de l'en-tête (« Autres vues ») et non par une bande d'onglets au-dessus de la
   grille : la semaine tient dans l'écran. Le menu se referme au choix. */
function AutresVues({ vue, choisir, vues }) {
  const [ouvert, setOuvert] = useState(false)
  const courante = TABS.find((t) => t.value === vue)
  return (
    <details className="pl-autres" open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="pl-autres__bouton">
        {vue === 'planning' ? 'Autres vues' : `Vue : ${courante?.label}`}
        <ChevronDown className="size-4" aria-hidden="true" />
      </summary>
      <ul className="pl-autres__menu" aria-label="Vues de la planification">
        {vues.map((tab) => {
          const Icon = tab.icon
          return (
            <li key={tab.value}>
              <button type="button" className="pl-autres__choix" aria-current={tab.value === vue ? 'true' : undefined}
                onClick={() => { choisir(tab.value); setOuvert(false) }}>
                <Icon className="size-4" aria-hidden="true" />
                {tab.label}
              </button>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

export default function PlanificationPage() {
  // ADRG151 — calendrier, tournée et plan de charge : lecture du module (LectureDuModule), sinon 403.
  const peutLire = useDroitMetier('installation_voir')
  // La semaine et les outils lisent les CHANTIERS : l'Admin Ventes les a, sans lire les
  // interventions ; les vues qui lui répondraient 403 ne lui sont pas proposées.
  const litChantiers = useLitChantiers()
  const vues = peutLire ? TABS : TABS.filter((t) => ['planning', 'outils'].includes(t.value))
  const plein = useCadrePlein()
  // ACHT1331 — « Planning » de la semaine d'abord ; les vues d'aujourd'hui restent
  // joignables par « Autres vues » (fin-ecrans, Planning-N1).
  const [vue, setVue] = useState('planning')
  const acces = <AutresVues vue={vue} choisir={setVue} vues={vues} />
  return (
    <div className="page lp-page">
      {/* La racine reste « page lp-page », sans attribut de vue (scoping APX3) ; la mise en
          page du Planning (ACHT1331) vit sur l'enveloppe intérieure. */}
      <div className="pl-page">
        {plein ? (
          /* L5 coque-cadre — en plein cadre, l'en-tête du module dit le titre et la date ;
             l'accès aux autres vues s'y range, rien ne repousse la grille. */
          <><h1 className="sr-only">Planning</h1><ActionEnteteModule>{acces}</ActionEnteteModule></>
        ) : (
          <header className="pl-entete">
            <h1 className="pl-entete__titre">Planning</h1>
            <span className="pl-entete__date">{majuscule(dateLongue(todayISO()))}</span>
            {acces}
          </header>
        )}
        {vue === 'planning' && litChantiers && <PlanningSemaine />}
        {vue === 'calendrier' && peutLire && <CalendrierTab />}
        {vue === 'ma-tournee' && peutLire && <MaTourneeTab />}
        {vue === 'charge' && peutLire && <ChargeTab />}
        {vue === 'camionnettes' && peutLire && <CamionnettesTab />}
        {vue === 'outils' && <OutilsChantierTab />}
      </div>
    </div>
  )
}
