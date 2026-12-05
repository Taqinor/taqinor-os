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
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, AlertCircle, CheckCircle2, ListTodo, Circle, PlayCircle, BadgeCheck,
  RotateCcw, XCircle, MapPin, CalendarDays, ChevronRight,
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
import { STATUT_VISITE_LABEL, libelleJour } from './visiteHelpers'

// AVIS50 — une icône par statut, le libellé reste le texte.
const ICONE_STATUT = {
  brouillon: Circle,
  en_cours: PlayCircle,
  terminee: CheckCircle2,
  validee: BadgeCheck,
  a_refaire: RotateCcw,
  annulee: XCircle,
}

function StatutVisite({ statut }) {
  const Icone = ICONE_STATUT[statut] ?? Circle
  return (
    <span className="inline-flex items-center gap-1">
      <Icone size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      {STATUT_VISITE_LABEL[statut] ?? statut}
    </span>
  )
}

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
        {c ? `${hhmm(c.debut)}–${hhmm(c.fin)}` : 'Sans heure'} · {libelleVisite(v)}
      </p>
      <p><StatutVisite statut={v.statut} /></p>
      {avec && (
        <p role="alert" className="flex items-start gap-1 font-medium text-foreground" data-testid={`conflit-${v.id}`}>
          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" className="mt-px shrink-0 text-destructive" />
          Conflit : chevauche {avec.map((b) => `${libelleVisite(b)} (${hhmm(creneau(b).debut)}–${hhmm(creneau(b).fin)})`).join(', ')}
        </p>
      )}
      {!STATUTS_FIGES.includes(v.statut) && (
        <Button
          type="button" size="sm" variant="outline" className="mt-1 min-h-12"
          aria-label={`Déplacer la visite ${libelleVisite(v)}`}
          onClick={() => onDeplacer(v)}
        >
          Déplacer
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed border-collapse text-xs">
            <caption className="sr-only">Planning de la semaine du {debut}, par technicien</caption>
            <thead>
              <tr>
                <th scope="col" className="w-28 p-1 text-left font-medium">Technicien</th>
                {jours.map((j, i) => (
                  <th key={j} scope="col" className="p-1 text-left font-medium">{JOURS[i]} {j.slice(8)}/{j.slice(5, 7)}</th>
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
                        key={j} className="border border-border p-1"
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
  const [scope, setScope] = useState('mine')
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

  return (
    <div className={vue === 'semaine' ? 'page max-w-[1200px]' : 'page max-w-[720px]'}>
      <PageHeader title="Visites techniques" subtitle="Checklist photos/mesures guidée sur le terrain" />

      <div className="mb-3 flex flex-wrap gap-2">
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
        <ul className="space-y-2">
          {visites.map((v) => (
            <li key={v.id}>
              <Card
                role="button"
                tabIndex={0}
                className="flex min-h-14 cursor-pointer items-center justify-between gap-3 p-3 text-foreground"
                onClick={() => navigate(`/visites/${v.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/visites/${v.id}`) } }}
              >
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-semibold">{v.lead_nom}</p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <StatutVisite statut={v.statut} />
                    {v.date_prevue && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays size={14} strokeWidth={1.75} aria-hidden="true" />
                        {`prévue ${libelleJour(v.date_prevue) || v.date_prevue}`}
                      </span>
                    )}
                    {v.ville && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
                        {v.ville}
                      </span>
                    )}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge tone="outline">
                    {v.complet
                      ? <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
                      : <ListTodo size={13} strokeWidth={2} aria-hidden="true" />}
                    {v.complet ? 'Complète' : `${v.manquants_count ?? 0} manquant(s)`}
                  </Badge>
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
              </Card>
            </li>
          ))}
        </ul>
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
