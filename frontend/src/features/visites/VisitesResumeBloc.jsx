// AVIS14-AVIS16 (L5 Visites, 05/12/2026) — bloc partagé « Visites techniques »
// pour la fiche client, le détail d'un chantier et le lien du devis. Il LIT la
// liste résumée des visites (contrat L0 `visite_resume`, filtres ?lead= ?client=
// ?installation=) et l'agrégat `visite_terrain.json` pour les photos et mesures
// d'une visite validée. Lecture seule : jamais de prix, jamais d'écriture.
import { useContext, useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { ReactReduxContext } from 'react-redux'
import { Link } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import { formatDate } from '../../lib/format'
import { lireToutesLesPages } from '../../utils/fetchAllPages'

// Droit `visites_voir`, lu SANS exiger un Provider Redux (la fiche client se
// monte aussi hors store dans ses tests) : pas de store => pas de bloc.
function useVoitVisites() {
  const ctx = useContext(ReactReduxContext)
  const permissions = ctx?.store?.getState?.()?.auth?.permissions
  return Array.isArray(permissions) && permissions.includes('visites_voir')
}

function lignes(data) {
  const rows = Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : [])
  // La plus récente d'abord (date prévue décroissante, id en départage).
  return [...rows].sort((a, b) =>
    String(b.date_prevue || '').localeCompare(String(a.date_prevue || '')) || (b.id - a.id))
}

function libelleCreneau(v) {
  const date = v?.date_prevue ? formatDate(v.date_prevue) : 'date à fixer'
  const heure = v?.heure_debut ? ` à ${String(v.heure_debut).slice(0, 5)}` : ''
  const duree = v?.duree_minutes ? ` (${v.duree_minutes} min)` : ''
  return `${date}${heure}${duree}`
}

function lienVisite(v) {
  return v?.url || `/visites/${v?.id}`
}

// Charge les visites d'un contexte ; `filtre` = { client } | { lead } | { installation }.
function useVisitesResume(filtre, actif = true) {
  const cle = JSON.stringify(filtre)
  const { lead, client, installation } = filtre || {}
  const [etat, setEtat] = useState({ cle: null, rows: [], erreur: false })
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    // ADOC38 / APRF29 — lu en entier (l'endpoint rend {count, results}, 200 lignes au plus : un seul appel).
    lireToutesLesPages((p) => visitesApi.getVisitesResume({ lead, client, installation, ...p }))
      .then((res) => { if (vivant) setEtat({ cle, rows: lignes(res), erreur: false }) })
      .catch(() => { if (vivant) setEtat({ cle, rows: [], erreur: true }) })
    return () => { vivant = false }
  }, [cle, actif, lead, client, installation])
  const charge = etat.cle === cle
  return { rows: charge ? etat.rows : [], erreur: charge && etat.erreur, chargement: actif && !charge }
}

function LigneVisite({ v }) {
  const pct = v.completude_pourcent
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border px-3 py-2 text-sm"
        data-testid="visite-resume-ligne">
      <span className="min-w-0 break-words font-medium">{v.statut_libelle || v.statut}</span>
      <span className="min-w-0 break-words">{libelleCreneau(v)}</span>
      <span className="min-w-0 break-words text-muted-foreground">
        {v.technicien?.nom ? `Technicien : ${v.technicien.nom}` : 'Technicien : non assigné'}
      </span>
      <span className="text-muted-foreground">
        Complétude : {pct != null ? `${pct} %` : '—'}
      </span>
      <span className="text-muted-foreground">Photos : {v.photos_count ?? 0}</span>
      <Link className="link-blue ml-auto inline-flex min-h-12 shrink-0 items-center" to={lienVisite(v)}>
        Ouvrir
      </Link>
    </li>
  )
}

// AVIS14 — liste des visites d'un client (ou, par `filtre`, d'un contexte).
export default function VisitesResumeBloc({ filtre, titre = 'Visites techniques', className = '' }) {
  const peut = useVoitVisites()
  const { rows, erreur, chargement } = useVisitesResume(filtre, peut)
  if (!peut) return null
  return (
    <section className={className} aria-label={titre}>
      <h4 className="mb-2 text-sm font-semibold">{titre}</h4>
      {chargement && <p className="text-sm text-muted-foreground">Chargement des visites…</p>}
      {!chargement && erreur && (
        <p className="text-sm text-muted-foreground">Visites indisponibles pour le moment.</p>
      )}
      {!chargement && !erreur && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucune visite technique.</p>
      )}
      {rows.length > 0 && <ul className="space-y-2">{rows.map((v) => <LigneVisite key={v.id} v={v} />)}</ul>}
    </section>
  )
}

// AVIS16 — photos par emplacement (vignettes) + mesures clés d'une visite
// validée, lues sur l'agrégat `GET /visites/visites/<id>/`.
export function VisiteValideeApercu({ visiteId }) {
  const [etat, setEtat] = useState({ id: null, data: null, erreur: false })
  useEffect(() => {
    let vivant = true
    visitesApi.getVisite(visiteId)
      .then((res) => { if (vivant) setEtat({ id: visiteId, data: res?.data ?? null, erreur: false }) })
      .catch(() => { if (vivant) setEtat({ id: visiteId, data: null, erreur: true }) })
    return () => { vivant = false }
  }, [visiteId])
  if (etat.id !== visiteId) return <p className="text-sm text-muted-foreground">Chargement du relevé…</p>
  if (etat.erreur || !etat.data) return <p className="text-sm text-muted-foreground">Relevé indisponible.</p>
  const slots = (etat.data.checklist ?? []).flatMap((c) => c.slots ?? []).filter((s) => (s.photos ?? []).length > 0)
  const mesures = Object.entries(etat.data.mesures ?? {}).flatMap(([cat, vals]) =>
    Object.entries(vals ?? {})
      .filter(([, val]) => val !== null && val !== '' && val !== undefined)
      .map(([champ, val]) => ({ cle: `${cat}.${champ}`, champ: champ.replace(/_/g, ' '), val })))
  return (
    <div className="space-y-3" data-testid="visite-validee-apercu">
      <div>
        <h5 className="mb-1 text-sm font-medium">Photos du relevé</h5>
        {slots.length === 0 && <p className="text-sm text-muted-foreground">Aucune photo.</p>}
        {slots.map((s) => (
          <div key={s.code} className="mb-2">
            <p className="text-xs text-muted-foreground">{s.libelle}</p>
            <div className="flex flex-wrap gap-2">
              {s.photos.map((p) => (
                <a key={p.id} href={p.url_originale ?? p.url} target="_blank" rel="noreferrer">
                  <img src={p.url} alt={p.filename || s.libelle}
                       className="size-20 rounded-md border border-border object-cover" />
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div>
        <h5 className="mb-1 text-sm font-medium">Mesures clés</h5>
        {mesures.length === 0 && <p className="text-sm text-muted-foreground">Aucune mesure saisie.</p>}
        {mesures.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {mesures.map((m) => (
              <div key={m.cle} className="contents">
                <dt className="text-muted-foreground">{m.champ}</dt>
                <dd>{typeof m.val === 'boolean' ? (m.val ? 'oui' : 'non') : String(m.val)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  )
}

// AVIS16 — bloc « Visite technique » du chantier : feu vert / statut, date,
// complétude, lien ; la visite validée la plus récente déroule photos + mesures.
export function VisiteChantierBloc({ installationId, leadId = null }) {
  const peut = useVoitVisites()
  const { rows, erreur, chargement } = useVisitesResume({ installation: installationId }, peut)
  if (!peut) return null
  const validee = rows.find((v) => v.statut === 'validee')
  return (
    // AVIS335 — gabarit des cartes voisines du chantier : cadre + icône.
    <section aria-label="Visite technique" className="space-y-2 rounded-lg border border-border bg-card p-4">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="size-4" aria-hidden="true" /> Visite technique
      </h4>
      {chargement && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {!chargement && erreur && <p className="text-sm text-muted-foreground">Visite indisponible pour le moment.</p>}
      {!chargement && !erreur && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune visite technique pour ce chantier.
          {leadId && (
            <>
              {' '}
              <Link className="link-blue inline-flex min-h-12 items-center" to={`/crm/leads?lead=${leadId}`}>
                Voir les visites du lead
              </Link>
            </>
          )}
        </p>
      )}
      {!chargement && !erreur && rows.length > 0 && (
        <p className="text-sm font-medium" data-testid="visite-chantier-feu">
          {validee
            ? `Feu vert : ${validee.statut_libelle || 'visite validée'}`
            : `Pas de feu vert : ${rows[0].statut_libelle || rows[0].statut}`}
        </p>
      )}
      {rows.length > 0 && <ul className="space-y-2">{rows.map((v) => <LigneVisite key={v.id} v={v} />)}</ul>}
      {validee && <VisiteValideeApercu visiteId={validee.id} />}
    </section>
  )
}

// AVIS15 — lien « Visite technique » d'un devis : visite la plus récente du lead
// du devis. Chargée au clic (une liste de devis ne tire jamais N requêtes).
export function VisiteDevisLien({ leadId }) {
  const peut = useVoitVisites()
  // AVIS335 — plus de bouton à déplier : le lien est direct. La requête ne part
  // que quand la ligne entre dans l'écran (une liste de devis ne tire pas N
  // requêtes d'un coup) ; sans IntersectionObserver, elle part au montage.
  const [vu, setVu] = useState(typeof IntersectionObserver === 'undefined')
  const ancre = useRef(null)
  useEffect(() => {
    if (vu || !ancre.current) return undefined
    const obs = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setVu(true) })
    obs.observe(ancre.current)
    return () => obs.disconnect()
  }, [vu])
  const { rows, erreur, chargement } = useVisitesResume({ lead: leadId }, peut && vu)
  if (!peut || !leadId) return null
  if (!vu || chargement) {
    return <span ref={ancre} className="text-xs text-muted-foreground">Visite technique : chargement…</span>
  }
  if (erreur) return <span className="text-xs text-muted-foreground">Visite technique : indisponible</span>
  const recente = rows[0]
  if (!recente) return <span className="text-xs text-muted-foreground">Visite technique : aucune</span>
  return (
    <Link className="link-blue text-xs underline" to={lienVisite(recente)}>
      Visite technique : {recente.statut_libelle || recente.statut} · {libelleCreneau(recente)}
    </Link>
  )
}
