// VTA16 — ADMINISTRATION LÉGÈRE DANS L'APP VISITES (perm `visites_valider`).
//
// Le chemin « bureau » sans ouvrir le CRM : chercher un lead, l'assigner à un
// commercial, dater la visite. La création depuis la fiche lead (VisiteTab,
// côté crm) reste — ce n'est pas un remplacement, c'est le second point
// d'entrée pour quelqu'un qui n'a PAS la fiche sous les yeux.
//
// PÉRIMÈTRE VOLONTAIREMENT ÉTROIT : la recherche renvoie {id, nom, ville,
// telephone} et rien d'autre. Ce n'est PAS une liste CRM, on ne l'affiche pas
// sans requête (aucun listing « tous les leads »), et la porte est côté
// SERVEUR : `visites_valider` est portée par l'endpoint lui-même — cet écran
// est gaté en plus (module.config), il ne se substitue pas à cette garde.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import {
  Button, Card, Input, Label, Spinner,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { toast } from '../../ui/confirm'

// Sous ce seuil on n'interroge pas le serveur : une requête à une lettre
// ramènerait un pan entier de l'annuaire — exactement ce que cet écran refuse.
const MIN_CARACTERES = 2
const DELAI_FRAPPE_MS = 300

// AVIS28 (D-VIS-1) — durée proposée par type de visite ; ce sont les mêmes
// valeurs que `DUREE_PAR_DEFAUT_MIN` du serveur (toiture 60, point d'eau 90,
// site professionnel 120). Le type n'est qu'une AIDE de pré-remplissage : le
// gabarit réel de la visite reste décidé par le serveur d'après le lead.
const DUREE_PAR_GABARIT = { toiture: 60, point_eau: 90, ci: 120 }
const TYPES_VISITE = [
  { value: 'toiture', label: 'Résidentiel · toiture' },
  { value: 'point_eau', label: 'Agricole · pompage' },
  { value: 'ci', label: 'Commercial · site professionnel' },
]
// « 2026-12-10T09:30:00+01:00 » -> « 09:30 » ; une valeur sans heure est rendue telle quelle.
const heureDe = (iso) => (String(iso).includes('T') ? String(iso).slice(11, 16) : String(iso))

export default function PlanifierVisitePage() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState([])
  const [cherche, setCherche] = useState(false)
  const [lead, setLead] = useState(null)
  const [datePrevue, setDatePrevue] = useState('')
  const [heureDebut, setHeureDebut] = useState('')
  const [gabarit, setGabarit] = useState('toiture')
  // null = non touchée : la durée affichée suit alors le type choisi.
  const [dureeSaisie, setDureeSaisie] = useState(null)
  const [conflits, setConflits] = useState([])
  const [creee, setCreee] = useState(null)
  const [commercial, setCommercial] = useState('')
  const [membres, setMembres] = useState([])
  const [creation, setCreation] = useState(false)
  const [erreurs, setErreurs] = useState({})
  const abort = useRef(null)

  // T4-X8-017 — seuls les comptes qui peuvent OUVRIR une visite (`visites_voir`).
  const chargerMembres = useCallback(() => {
    visitesApi.getAssignables()
      .then((r) => setMembres(Array.isArray(r?.data) ? r.data : (r?.data?.results ?? [])))
      // Le champ « assigner à » reste alors vide et facultatif : le serveur
      // assignera son défaut. On n'invente pas une liste d'utilisateurs.
      .catch(() => setMembres([]))
  }, [])

  useEffect(() => { chargerMembres() }, [chargerMembres])

  const terme = q.trim()
  const assezLong = terme.length >= MIN_CARACTERES

  // NOTE hooks (react-hooks/set-state-in-effect) : cet effet ne POSE aucun
  // état de façon synchrone. Sous le seuil, on ne vide pas la liste par un
  // setState — on la DÉRIVE au rendu (`resultatsAffiches` plus bas).
  useEffect(() => {
    if (!assezLong) return undefined
    const minuteur = setTimeout(() => {
      abort.current?.abort()
      const ctrl = new AbortController()
      abort.current = ctrl
      setCherche(true)
      visitesApi.rechercherLeads(terme, { signal: ctrl.signal })
        .then((res) => setResultats(res.data?.results ?? res.data ?? []))
        .catch(() => setResultats([]))
        .finally(() => setCherche(false))
    }, DELAI_FRAPPE_MS)
    return () => clearTimeout(minuteur)
  }, [terme, assezLong])

  useEffect(() => () => abort.current?.abort(), [])

  const duree = dureeSaisie ?? String(DUREE_PAR_GABARIT[gabarit] ?? 60)

  const peutCreer = useMemo(() => Boolean(lead) && !creation, [lead, creation])
  // Dérivés (jamais un setState d'effet) : sous le seuil, ou une fois le
  // client choisi, il n'y a rien à proposer.
  const resultatsAffiches = assezLong && !lead ? resultats : []
  const chercheAffiche = assezLong && !lead && cherche

  const planifier = async () => {
    if (!lead) return
    setCreation(true)
    setErreurs({})
    try {
      const corps = { lead: lead.id }
      if (datePrevue) corps.date_prevue = datePrevue
      if (commercial) corps.commercial = Number(commercial)
      if (heureDebut) corps.heure_debut = heureDebut
      if (duree !== '') corps.duree_minutes = Number(duree)
      const res = await visitesApi.createVisite(corps)
      toast.success('Visite planifiée.')
      // AVIS28 — des conflits de créneau sont un AVERTISSEMENT : la visite est
      // créée dans tous les cas. On les dit en texte et on laisse ouvrir la visite.
      const avertissements = Array.isArray(res.data?.conflits) ? res.data.conflits : []
      if (avertissements.length > 0) {
        setConflits(avertissements)
        setCreee(res.data.id)
        return
      }
      navigate(`/visites/${res.data.id}`)
    } catch (err) {
      // Erreurs SERVEUR sous le champ fautif (règle fondateur), jamais un
      // « non enregistré » générique.
      const data = err?.response?.data
      if (data && typeof data === 'object') setErreurs(data)
      else toast.error('Planification impossible.')
    } finally {
      setCreation(false)
    }
  }

  const msg = (champ) => {
    const v = erreurs?.[champ]
    if (!v) return null
    return Array.isArray(v) ? v.join(' ') : String(v)
  }

  return (
    <div
      className="page mx-auto max-w-[640px]"
      /* AVIS333 (T2) — la règle non stratifiée `.page{max-width:1200px}` l'emporte sur la classe
         Tailwind (mesuré 1136 px) : le plafond de 640 px se pose donc en style en ligne. */
      style={{ maxWidth: 640 }}
      data-testid="planifier-colonne"
    >
      <PageHeader
        title="Planifier une visite"
        subtitle="Chercher le client, assigner, dater — sans ouvrir le CRM"
      />

      <Card className="space-y-4 p-4">
        <div>
          <Label htmlFor="visite-recherche-lead">Client</Label>
          <Input
            id="visite-recherche-lead"
            value={q}
            onChange={(e) => { setQ(e.target.value); setLead(null) }}
            placeholder="Nom, ville ou téléphone"
            autoComplete="off"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Tapez au moins {MIN_CARACTERES} caractères. Seuls le nom, la ville et
            le téléphone sont renvoyés.
          </p>
          {msg('lead') && (
            <p role="alert" className="mt-1 text-xs text-destructive">{msg('lead')}</p>
          )}
        </div>

        {chercheAffiche && <Spinner />}

        {!chercheAffiche && assezLong && !lead && resultatsAffiches.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucun client ne correspond à « {terme} ».
          </p>
        )}

        {resultatsAffiches.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border">
            {resultatsAffiches.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm"
                  onClick={() => { setLead(r); setResultats([]) }}
                >
                  <span className="min-w-0 truncate">{r.nom}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {[r.ville, r.telephone].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {lead && (
          <div className="rounded-md border border-border p-3 text-sm" data-testid="visite-lead-choisi">
            <p className="font-medium">{lead.nom}</p>
            <p className="text-xs text-muted-foreground">
              {[lead.ville, lead.telephone].filter(Boolean).join(' · ')}
            </p>
            <Button
              type="button" size="sm" variant="ghost" className="mt-1 px-0"
              onClick={() => { setLead(null); setQ('') }}
            >
              Changer de client
            </Button>
          </div>
        )}

        <div>
          <Label htmlFor="visite-date-prevue">Date prévue</Label>
          <Input
            id="visite-date-prevue"
            type="date"
            value={datePrevue}
            onChange={(e) => setDatePrevue(e.target.value)}
          />
          {msg('date_prevue') && (
            <p role="alert" className="mt-1 text-xs text-destructive">{msg('date_prevue')}</p>
          )}
        </div>

        <div>
          <Label htmlFor="visite-gabarit">Type de visite</Label>
          {/* AVIS333 (T2) — même contrôle ET même largeur (pleine colonne) que « Technicien ». */}
          <Select value={gabarit} onValueChange={setGabarit}>
            <SelectTrigger id="visite-gabarit">
              <SelectValue placeholder="Type de visite" />
            </SelectTrigger>
            <SelectContent>
              {TYPES_VISITE.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="visite-heure">Heure de début</Label>
            <Input
              id="visite-heure" type="time" className="min-h-12"
              value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)}
            />
            {msg('heure_debut') && (
              <p role="alert" className="mt-1 text-xs text-destructive">{msg('heure_debut')}</p>
            )}
          </div>
          <div>
            <Label htmlFor="visite-duree">Durée (minutes)</Label>
            <Input
              id="visite-duree" type="number" inputMode="numeric" step="any" className="min-h-12"
              value={duree} onChange={(e) => setDureeSaisie(e.target.value)}
            />
            {msg('duree_minutes') && (
              <p role="alert" className="mt-1 text-xs text-destructive">{msg('duree_minutes')}</p>
            )}
          </div>
        </div>

        <div>
          <Label htmlFor="visite-commercial">Technicien</Label>
          <Select value={commercial} onValueChange={setCommercial}>
            <SelectTrigger id="visite-commercial">
              <SelectValue placeholder="Technicien" />
            </SelectTrigger>
            <SelectContent>
              {membres.map((m) => (
                <SelectItem key={m.id} value={String(m.id)}>
                  {m.nom_affiche || m.full_name || [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username || `Utilisateur ${m.id}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {msg('commercial') && (
            <p role="alert" className="mt-1 text-xs text-destructive">{msg('commercial')}</p>
          )}
        </div>

        {conflits.length > 0 && (
          <div role="status" className="rounded-md border border-border p-3 text-sm" data-testid="visite-conflits">
            <p className="font-medium">Visite planifiée, mais le créneau chevauche :</p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {[...new Map(conflits.map((c) => [c.id, c])).values()].map((c) => (
                <li key={c.id}>{c.lead_nom} ({heureDe(c.debut)}–{heureDe(c.fin)})</li>
              ))}
            </ul>
            <Button type="button" className="mt-2 min-h-12" onClick={() => navigate(`/visites/${creee}`)}>
              Ouvrir la visite
            </Button>
          </div>
        )}

        <Button type="button" className="min-h-12 w-fit" disabled={!peutCreer || creee != null} onClick={planifier}>
          Planifier la visite
        </Button>
      </Card>
    </div>
  )
}
