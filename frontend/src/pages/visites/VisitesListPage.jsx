// VT5 — « Mes visites » (mobile-first) : les visites techniques du commercial
// connecté, avec le badge de complétude renvoyé PAR LE SERVEUR
// (`complet`/`manquants_count`, `GET /visites/?mine=1`) — jamais recalculé
// ici. La création se fait normalement depuis la fiche lead (onglet Visite,
// VisiteTab.jsx) ; ce bouton est un second point d'entrée pour le commercial
// qui part de sa liste plutôt que d'un lead précis.
//
// AVIS27 — vue « Semaine » : planning d'équipe semaine × technicien (créneaux
// `heure_debut`/`duree_minutes`), conflits dits en TEXTE, filtres, et
// replanification par glisser-déposer DOUBLÉE d'un bouton « Déplacer » sans
// glisser (WCAG 2.5.7) — les deux appellent la même écriture existante
// (`PATCH /visites/visites/<id>/` : `date_prevue` + `heure_debut`).
//
// AVIS50 (K7, beauté et simplicité) — chaque ligne est une cible ≥ 56 px ;
// statut, complétude et conflit = icône + TEXTE (jamais la couleur seule) ;
// le texte de la liste en `text-foreground` ; toutes les commandes (vues,
// portée, pages) ≥ 48 px ; date lisible (« Lun 14/09 ») au lieu de l'ISO.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle, AlertCircle, MapPin, CalendarDays, ChevronRight, ListTodo, Move,
} from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import {
  Button, Card, Badge, Spinner, EmptyState, Segmented, Input, Label,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { apiErrorMessage } from '../../lib/apiError'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { formatDate } from '../../lib/format'
import { useHasPermission } from '../../hooks/useHasPermission'
import { STATUT_VISITE_LABEL } from './visiteHelpers'
import { StatutVisite, CompletudeVisite } from './StatutVisite'
import VisiteFaiteBouton from '../../features/visites/VisiteFaiteBouton'

function MessageErreur({ children }) {
  return (
    <p role="alert" className="flex items-center gap-2 text-sm font-medium text-foreground">
      <AlertCircle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-destructive" />
      {children}
    </p>
  )
}

// Segmented garde sa taille partout ailleurs ; ici, chaque option ≥ 48 px.
const SEGMENT_TERRAIN = '[&>button]:min-h-12 [&>button]:px-4'

// ── Fonctions pures du planning (dates locales « AAAA-MM-JJ », jamais de fuseau) ──

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const SANS_TECHNICIEN = 'sans'
// Durée supposée d'un créneau dont la durée n'est pas servie (même défaut que le gabarit toiture).
const DUREE_SUPPOSEE_MIN = 60
// Une visite terminée, validée ou annulée est gelée côté serveur : pas de « Déplacer ».
const STATUTS_FIGES = ['terminee', 'validee', 'annulee']
const GABARIT_LABEL = { toiture: 'Toiture', point_eau: 'Point d’eau', ci: 'Site professionnel' }

// AVIS331/332 — statut en pastille : teinte + icône + texte (jamais la couleur seule).
// L'icône et le texte viennent du composant partagé `StatutVisite` (AVIS50) ; la
// pastille n'ajoute que la teinte, distincte par statut.
const TEINTE_STATUT = {
  brouillon: 'neutral',
  en_cours: 'info',
  terminee: 'warning',
  validee: 'success',
  a_refaire: 'danger',
  annulee: 'outline',
}
function StatutPastille({ statut }) {
  return (
    <Badge tone={TEINTE_STATUT[statut] ?? 'neutral'} className="shrink-0" data-testid={`statut-pastille-${statut}`}>
      <StatutVisite statut={statut} />
    </Badge>
  )
}

// AVIS331 (T2) — « N/M points » quand la liste les sert (jamais recalculés) ;
// sinon la complétude partagée (« Complète » / « N manquant(s) »).
function AvancementVisite({ v }) {
  if (v.complet || v.points_total == null) return <CompletudeVisite v={v} />
  return (
    <Badge tone="outline">
      <ListTodo size={13} strokeWidth={2} aria-hidden="true" />
      {`${v.points_faits ?? 0}/${v.points_total} points`}
    </Badge>
  )
}

const dateFrancaise = (iso) => depuisIso(iso).toLocaleDateString('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long',
})

const deuxChiffres = (n) => String(n).padStart(2, '0')
const versIso = (d) => `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`
function depuisIso(iso) {
  const [a, m, j] = String(iso).split('-').map(Number)
  return new Date(a, m - 1, j)
}
const ajouterJours = (iso, n) => {
  const d = depuisIso(iso)
  d.setDate(d.getDate() + n)
  return versIso(d)
}
// Lundi de la semaine qui contient `iso`.
const debutSemaine = (iso) => {
  const d = depuisIso(iso)
  return ajouterJours(iso, -((d.getDay() + 6) % 7))
}
const minutes = (hhmm) => {
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number)
  return h * 60 + m
}
const hhmm = (min) => `${deuxChiffres(Math.floor(min / 60) % 24)}:${deuxChiffres(min % 60)}`
const creneau = (v) => {
  if (!v.heure_debut) return null
  const debut = minutes(v.heure_debut)
  return { debut, fin: debut + (v.duree_minutes || DUREE_SUPPOSEE_MIN) }
}
const libelleVisite = (v) => v.lead_nom ?? v.lead?.nom ?? `Visite #${v.id}`
const cleTechnicien = (v) => (v.technicien?.id != null ? String(v.technicien.id) : SANS_TECHNICIEN)

// Pour chaque visite, les AUTRES visites du même technicien, le même jour,
// dont le créneau chevauche le sien (annulées et visites sans heure exclues).
function conflitsParVisite(visites) {
  const groupes = {}
  visites.forEach((v) => {
    if (v.statut === 'annulee' || !v.date_prevue || !creneau(v)) return
    const cle = `${cleTechnicien(v)}|${v.date_prevue}`
    ;(groupes[cle] ??= []).push(v)
  })
  const resultat = {}
  Object.values(groupes).forEach((groupe) => {
    groupe.forEach((a) => {
      const ca = creneau(a)
      const autres = groupe.filter((b) => {
        if (b.id === a.id) return false
        const cb = creneau(b)
        return ca.debut < cb.fin && cb.debut < ca.fin
      })
      if (autres.length) resultat[a.id] = autres
    })
  })
  return resultat
}

// AVIS27 — une visite dans la grille : créneau, statut en texte, conflits dits
// en texte, « Déplacer » (≥ 48 px) et glisser pour les visites non figées.
function CarteCreneau({ v, avec, onDeplacer }) {
  const c = creneau(v)
  return (
    <div
      data-testid={`creneau-${v.id}`}
      draggable={!STATUTS_FIGES.includes(v.statut)}
      onDragStart={(e) => e.dataTransfer.setData('text/plain', String(v.id))}
      className="mb-1 rounded-md border border-border p-1"
    >
      <p className="font-medium">
        {c ? `${hhmm(c.debut)}–${hhmm(c.fin)}` : 'Sans heure'} · {libelleVisite(v)}{v.ville ? ` · ${v.ville}` : ''}
      </p>
      <p><StatutPastille statut={v.statut} /></p>
      {avec && (
        <p role="alert" className="flex items-start gap-1 font-medium text-foreground" data-testid={`conflit-${v.id}`}>
          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" className="mt-px shrink-0 text-destructive" />
          Conflit : chevauche {avec.map((b) => `${libelleVisite(b)} (${hhmm(creneau(b).debut)}–${hhmm(creneau(b).fin)})`).join(', ')}
        </p>
      )}
      {!STATUTS_FIGES.includes(v.statut) && (
        <Button
          type="button" size="sm" variant="ghost" className="mt-1 min-h-12 min-w-12"
          aria-label={`Déplacer la visite ${libelleVisite(v)}`}
          title="Déplacer"
          onClick={() => onDeplacer(v)}
        >
          <Move className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

function PlanningSemaine() {
  const [debut, setDebut] = useState(() => debutSemaine(versIso(new Date())))
  const [visites, setVisites] = useState([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  const [filtres, setFiltres] = useState({ technicien: '', statut: '', gabarit: '' })
  const [aDeplacer, setADeplacer] = useState(null)
  const [nouvelleDate, setNouvelleDate] = useState('')
  const [nouvelleHeure, setNouvelleHeure] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const jeton = useRef(0)

  const charger = useCallback(() => {
    const mien = ++jeton.current
    setLoading(true)
    setErreur(null)
    // Forme courte (technicien, gabarit, heure_debut, duree_minutes) — contrat visite_resume.json.
    lireToutesLesPages((p) => visitesApi.getVisitesResume(p))
      .then((rows) => { if (mien === jeton.current) setVisites(rows) })
      .catch(() => { if (mien === jeton.current) setErreur('Chargement du planning impossible.') })
      .finally(() => { if (mien === jeton.current) setLoading(false) })
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial de la vue (D-ENF22)
  useEffect(() => { charger() }, [charger])

  const jours = useMemo(() => Array.from({ length: 7 }, (_, i) => ajouterJours(debut, i)), [debut])

  const techniciens = useMemo(() => {
    const vus = new Map()
    visites.forEach((v) => {
      const cle = cleTechnicien(v)
      if (!vus.has(cle)) vus.set(cle, v.technicien?.nom ?? 'Non assigné')
    })
    return [...vus.entries()].map(([id, nom]) => ({ id, nom }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [visites])

  const filtrees = useMemo(() => visites.filter((v) => (
    (!filtres.technicien || cleTechnicien(v) === filtres.technicien)
    && (!filtres.statut || v.statut === filtres.statut)
    && (!filtres.gabarit || v.gabarit === filtres.gabarit)
  )), [visites, filtres])

  const semaine = useMemo(
    () => filtrees.filter((v) => v.date_prevue && v.date_prevue >= jours[0] && v.date_prevue <= jours[6]),
    [filtrees, jours],
  )
  const conflits = useMemo(() => conflitsParVisite(semaine), [semaine])
  const aujourdhui = versIso(new Date())
  const joursPleins = useMemo(() => new Set(semaine.map((v) => v.date_prevue)), [semaine])
  const lignes = useMemo(() => {
    const presents = new Set(semaine.map(cleTechnicien))
    return techniciens.filter((t) => presents.has(t.id))
  }, [semaine, techniciens])

  const ouvrirDeplacer = (v) => {
    setADeplacer(v)
    setNouvelleDate(v.date_prevue ?? '')
    setNouvelleHeure(v.heure_debut ? String(v.heure_debut).slice(0, 5) : '')
  }

  // UNE seule écriture pour le glisser ET le bouton « Déplacer ».
  const replanifier = async (v, date, heure) => {
    setEnvoi(true)
    try {
      const corps = { date_prevue: date }
      if (heure) corps.heure_debut = heure
      await visitesApi.updateVisite(v.id, corps)
      toast.success('Visite déplacée.')
      setADeplacer(null)
      charger()
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Déplacement impossible.'))
    } finally {
      setEnvoi(false)
    }
  }

  const surDepot = (e, date) => {
    e.preventDefault()
    const id = Number(e.dataTransfer.getData('text/plain'))
    const v = visites.find((x) => x.id === id)
    if (v && v.date_prevue !== date && !STATUTS_FIGES.includes(v.statut)) replanifier(v, date, null)
  }

  const champ = 'min-h-12 rounded-md border border-border bg-background px-2 text-sm'

  return (
    <div data-testid="planning-semaine" className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="planning-technicien">Technicien</Label>
          <select
            id="planning-technicien" className={champ} value={filtres.technicien}
            onChange={(e) => setFiltres({ ...filtres, technicien: e.target.value })}
          >
            <option value="">Tous</option>
            {techniciens.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="planning-statut">Statut</Label>
          <select
            id="planning-statut" className={champ} value={filtres.statut}
            onChange={(e) => setFiltres({ ...filtres, statut: e.target.value })}
          >
            <option value="">Tous</option>
            {Object.entries(STATUT_VISITE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="planning-gabarit">Gabarit</Label>
          <select
            id="planning-gabarit" className={champ} value={filtres.gabarit}
            onChange={(e) => setFiltres({ ...filtres, gabarit: e.target.value })}
          >
            <option value="">Tous</option>
            {Object.entries(GABARIT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="planning-periode">Semaine du</Label>
          <Input
            id="planning-periode" type="date" className="min-h-12" value={debut}
            onChange={(e) => { if (e.target.value) setDebut(debutSemaine(e.target.value)) }}
          />
        </div>
        <Button type="button" variant="outline" className="min-h-12" onClick={() => setDebut(ajouterJours(debut, -7))}>
          Semaine précédente
        </Button>
        <Button type="button" variant="outline" className="min-h-12" onClick={() => setDebut(ajouterJours(debut, 7))}>
          Semaine suivante
        </Button>
      </div>

      {loading ? (
        <Spinner />
      ) : erreur ? (
        <MessageErreur>{erreur}</MessageErreur>
      ) : lignes.length === 0 ? (
        <EmptyState title="Aucune visite cette semaine" description="Changez de semaine ou de filtre." />
      ) : (
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full table-fixed border-collapse text-xs">
            <caption className="sr-only">Planning de la semaine du {formatDate(depuisIso(debut), { long: true })}, par technicien</caption>
            <colgroup>
              <col className="w-28" />
              {jours.map((j) => <col key={j} className={joursPleins.has(j) ? undefined : 'w-14'} />)}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 z-10 w-28 bg-background p-1 text-left font-medium">Technicien</th>
                {jours.map((j, i) => (
                  <th
                    key={j} scope="col"
                    aria-current={j === aujourdhui ? 'date' : undefined}
                    className={`sticky top-0 z-10 bg-background p-1 text-left font-medium ${j === aujourdhui ? 'border-b-2 border-primary text-primary' : ''}`}
                  >
                    {JOURS[i]} {j.slice(8)}/{j.slice(5, 7)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map((t) => (
                <tr key={t.id} className="align-top">
                  <th scope="row" className="p-1 text-left font-medium">{t.nom}</th>
                  {jours.map((j) => {
                    const duJour = semaine
                      .filter((v) => cleTechnicien(v) === t.id && v.date_prevue === j)
                      .sort((a, b) => (a.heure_debut ?? '99').localeCompare(b.heure_debut ?? '99'))
                    return (
                      <td
                        key={j} className={`border border-border p-1 ${j === aujourdhui ? 'bg-primary/5' : ''}`}
                        data-testid={`cellule-${t.id}-${j}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => surDepot(e, j)}
                      >
                        {duJour.map((v) => (
                          <CarteCreneau key={v.id} v={v} avec={conflits[v.id]} onDeplacer={ouvrirDeplacer} />
                        ))}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={Boolean(aDeplacer)} onOpenChange={(o) => { if (!o) setADeplacer(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Déplacer la visite</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="deplacer-date">Nouvelle date</Label>
              <Input id="deplacer-date" type="date" className="min-h-12" value={nouvelleDate} onChange={(e) => setNouvelleDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="deplacer-heure">Nouvelle heure de début</Label>
              <Input id="deplacer-heure" type="time" className="min-h-12" value={nouvelleHeure} onChange={(e) => setNouvelleHeure(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button" className="min-h-12" disabled={!nouvelleDate || envoi}
              onClick={() => replanifier(aDeplacer, nouvelleDate, nouvelleHeure)}
            >
              Confirmer le déplacement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function VisitesListPage() {
  const navigate = useNavigate()
  // AVIS331 — un responsable (visites_valider) atterrit sur l'équipe ; un technicien sur ses visites.
  const valideur = useHasPermission('visites_valider')
  const [scope, setScope] = useState(valideur ? 'toutes' : 'mine')
  const [recherche, setRecherche] = useState('')
  const [annuleesOuvertes, setAnnuleesOuvertes] = useState(false)
  const [vue, setVue] = useState('liste')
  const [page, setPage] = useState(1) // ADCG50 : liste paginée (50 par page)
  const [suivante, setSuivante] = useState(false)
  const [visites, setVisites] = useState([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  // AERR115 — jeton de lecture : seule la réponse de la DERNIÈRE demande compte.
  const jeton = useRef(0)

  const load = useCallback(() => {
    if (vue !== 'liste') return
    const mien = ++jeton.current
    const courant = () => mien === jeton.current
    setLoading(true)
    setErreur(null)
    visitesApi.getVisites({ ...(scope === 'mine' ? { mine: 1 } : {}), page })
      .then((res) => { if (courant()) { setVisites(res.data?.results ?? res.data ?? []); setSuivante(Boolean(res.data?.next)) } })
      .catch(() => { if (courant()) setErreur('Chargement des visites impossible.') })
      .finally(() => { if (courant()) setLoading(false) })
  }, [scope, page, vue])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial + à chaque bascule de portée (D-ENF22)
  useEffect(() => { load() }, [load])

  const q = recherche.trim().toLowerCase()
  const affichees = visites.filter((v) => !q
    || `${v.lead_nom ?? ''} ${v.ville ?? ''}`.toLowerCase().includes(q))
  const actives = affichees.filter((v) => v.statut !== 'annulee')
  const annulees = affichees.filter((v) => v.statut === 'annulee')
  const apresConstat = (agregat) => setVisites((liste) => liste.map((v) => (
    v.id === agregat.id ? { ...v, statut: agregat.statut } : v)))
  const carteVisite = (v) => (
    // R2-10 — la visite et son « Visite faite » forment UNE carte (bordure
    // commune) ; le bouton reste hors de la zone cliquable (role=button).
    <li key={v.id} className="rounded-xl border border-border bg-card shadow-card">
      <Card
        role="button"
        tabIndex={0}
        className="flex min-h-14 cursor-pointer items-center justify-between gap-3 border-0 p-3 text-foreground shadow-none"
        onClick={() => navigate(`/visites/${v.id}`)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/visites/${v.id}`) } }}
      >
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-semibold">{v.lead_nom}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {/* AVIS331 — statut en pastille à place fixe, puis « date française · créneau · technicien ». */}
            <StatutPastille statut={v.statut} />
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={14} strokeWidth={1.75} aria-hidden="true" />
              {`${v.date_prevue ? dateFrancaise(v.date_prevue) : 'Date à fixer'} · ${creneau(v) ? `${hhmm(creneau(v).debut)}–${hhmm(creneau(v).fin)}` : 'sans heure'} · ${v.technicien?.nom ?? 'Non assigné'}`}
            </span>
            {v.ville && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
                {v.ville}
              </span>
            )}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          {/* AVIS331 — jamais de complétude (« manquant(s) ») sur une visite annulée. */}
          {v.statut !== 'annulee' && <AvancementVisite v={v} />}
          <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </Card>
      {/* CADV134 — visite passée non notée : « Visite faite » sans relevé, puis « Devis final » ;
          R2-09 : la pastille prend le statut renvoyé, sans recharger. */}
      <div className="px-3 pb-3 empty:hidden">
        <VisiteFaiteBouton visite={v} onFait={apresConstat} />
      </div>
    </li>
  )

  return (
    <div className={vue === 'semaine' ? 'page max-w-[1200px]' : 'page max-w-[720px]'}>
      <PageHeader title="Visites techniques" subtitle="Planning et liste des visites de l’équipe" />

      <div className="mb-3 flex flex-wrap gap-2">
        <Link to="/visites/delais" className="inline-flex min-h-12 items-center rounded-md border border-border px-3 text-sm">
          Délais et retards
        </Link>
        <Segmented
          className={SEGMENT_TERRAIN}
          value={vue}
          onChange={setVue}
          options={[
            { value: 'liste', label: 'Liste' },
            { value: 'semaine', label: 'Semaine' },
          ]}
        />
        {vue === 'liste' && (
          <Segmented
            className={SEGMENT_TERRAIN}
            value={scope}
            onChange={(s) => { setScope(s); setPage(1) }}
            options={[
              { value: 'mine', label: 'Mes visites' },
              { value: 'toutes', label: 'Toutes' },
            ]}
          />
        )}
      </div>

      {vue === 'semaine' ? (
        <PlanningSemaine />
      ) : loading ? (
        <Spinner />
      ) : erreur ? (
        <MessageErreur>{erreur}</MessageErreur>
      ) : visites.length === 0 ? (
        <EmptyState
          title="Aucune visite technique"
          description="Planifiez une visite depuis la fiche d'un lead (onglet « Visite »)."
        />
      ) : (
        <>
          <div className="mb-3">
            <Label htmlFor="visites-recherche">Rechercher (client, ville)</Label>
            <Input
              id="visites-recherche" type="search" className="min-h-12" value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
          <ul className="space-y-2">{actives.map(carteVisite)}</ul>
          {annulees.length > 0 && (
            <div className="mt-3">
              <Button type="button" variant="outline" className="min-h-12" onClick={() => setAnnuleesOuvertes(!annuleesOuvertes)}>
                {`Annulées (${annulees.length})`}
              </Button>
              {annuleesOuvertes && <ul className="mt-2 space-y-2">{annulees.map(carteVisite)}</ul>}
            </div>
          )}
        </>
      )}
      {vue === 'liste' && !loading && (page > 1 || suivante) && (
        <div className="mt-3 flex justify-between">
          <Button variant="outline" className="min-h-12" disabled={page <= 1} onClick={() => setPage(page - 1)}>Page précédente</Button>
          <Button variant="outline" className="min-h-12" disabled={!suivante} onClick={() => setPage(page + 1)}>Page suivante</Button>
        </div>
      )}
    </div>
  )
}

// Le tableau des délais (AVIS300) se charge DANS le morceau de cette liste : une page de plus ne
// fait pas un morceau de plus (plafond du nombre de morceaux, check_bundle_budget).
export { default as VisitesDelaisPage } from './VisitesDelaisPage'
// Même raison (plafond du nombre de morceaux) : le tableau de bord du responsable
// (AVIS70) se charge avec la liste des visites.
export { default as TableauDeBordVisitesPage } from './TableauDeBordVisitesPage'
