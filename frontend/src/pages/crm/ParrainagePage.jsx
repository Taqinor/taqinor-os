// N98 — programme de parrainage : un client (parrain) recommande un prospect.
// Liste + création + tableau de bord simple (totaux + récompenses). La
// récompense par défaut + l'activation se règlent dans Paramètres.
import { useEffect, useState } from 'react'
import crmApi from '../../api/crmApi'
import parametresApi from '../../api/parametresApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { Table } from '../reporting/Table'
import { formatMAD } from '../../lib/format'
import ChampDecimal from '../../features/crm/workspace/ChampDecimal'

const STATUTS = [
  ['en_attente', 'En attente'],
  ['converti', 'Converti'],
  ['recompense_versee', 'Récompense versée'],
]
const dh = (v) => `${formatMAD(v, { withSymbol: false })} DH`

export default function ParrainagePage() {
  // YSERV11 — « ?parrain=<client_id> » pré-remplit le parrain (lien depuis
  // la notification « Client promoteur — proposer le parrainage »).
  // Lu sur window.location (pas de dépendance au contexte Router).
  const parrainInitial = new URLSearchParams(
    typeof window !== 'undefined' ? window.location.search : '',
  ).get('parrain') || ''
  const [rows, setRows] = useState([])
  const [clients, setClients] = useState([])
  const [leads, setLeads] = useState([])
  const [stats, setStats] = useState(null)
  const [msg, setMsg] = useState(null)
  const [desactive, setDesactive] = useState(false)
  const [form, setForm] = useState(
    { parrain: parrainInitial, filleul_lead: '', filleul_nom: '', recompense: '' })

  const load = () => {
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getParrainages({ page, page_size: pageSize }).then(r => r.data))
      .then(res => setRows(Array.isArray(res) ? res : (res?.results ?? []))).catch(() => {})
    crmApi.parrainageStats().then(r => setStats(r.data)).catch(() => {})
  }
  useEffect(() => {
    // ASOC104 (D-ASOC-7) — `referral_enabled` relu à chaque ouverture ; une
    // lecture en échec ne masque jamais l'écran.
    parametresApi.getProfile()
      .then(r => (r.data?.referral_enabled === false ? setDesactive(true) : load()))
      .catch(() => load())
  }, [])
  useEffect(() => {
    // ALEA20 — sélecteur parrain : TOUS les clients (pagination complète).
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getClients({ page, page_size: pageSize }).then((r) => r.data))
      .then(res => setClients(Array.isArray(res) ? res : (res?.results ?? [])))
      .catch(() => {})
    // ASOC68 — le filleul LEAD : sans lui, l'acceptation de son devis ne
    // convertit jamais le parrainage (le récepteur apparie filleul_lead).
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getLeads({ page, page_size: pageSize }).then((r) => r.data))
      .then(res => setLeads(Array.isArray(res) ? res : (res?.results ?? [])))
      .catch(() => {})
  }, [])

  const create = async () => {
    if (!form.parrain) { setMsg('Choisissez un parrain.'); return }
    try {
      const payload = { ...form }
      if (!payload.recompense) delete payload.recompense
      if (!payload.filleul_lead) delete payload.filleul_lead
      await crmApi.saveParrainage(null, payload)
      setForm({ parrain: '', filleul_lead: '', filleul_nom: '', recompense: '' })
      setMsg(null)
      load()
    } catch (e) { setMsg(e?.response?.data?.detail ?? 'Création impossible.') }
  }
  const setStatut = async (id, statut) => {
    try { await crmApi.saveParrainage(id, { statut }); load() } catch { console.warn('ParrainagePage (setStatut) : échec ignoré (dégradé)') }
  }

  if (desactive) return (
    <div className="page max-w-[1000px] text-muted-foreground">
      Parrainage désactivé — activez-le dans{' '}
      <a className="underline" href="/parametres?onglet=leads">Paramètres › Leads</a>
    </div>
  )

  // P169 — plus aucun style={} en dur : tout passe par des classes Tailwind/tokens.
  const cardCls = 'stat-card min-w-[150px] rounded-xl border border-border bg-card px-[1.1rem] py-[0.85rem]'
  const lblCls = 'text-[11px] uppercase text-muted-foreground'
  const valCls = 'mt-1 text-xl font-bold text-foreground'

  return (
    <div className="page max-w-[1000px]">
      {/* APX10 — dernier `page-header` legacy de pages/crm/ : l'écran rejoint
          la ligne de contrôle LB43 + la pastille d'accent CRM, comme ses
          voisins (« zéro page-header legacy dans pages/crm/ »). */}
      <div className="lp-controlbar crm-controlbar mb-3">
        <h2 className="lp-cb-title">
          <span className="crm-accent-dot" aria-hidden="true" />
          Parrainage
        </h2>
      </div>

      {stats && (
        <div className="mb-4 flex flex-wrap gap-3">
          <div className={cardCls}>
            <div className={lblCls}>Parrainages</div>
            <div className={valCls}>{stats.total}</div>
          </div>
          <div className={cardCls}>
            <div className={lblCls}>Convertis</div>
            <div className={valCls}>{stats.par_statut?.converti || 0}</div>
          </div>
          <div className={cardCls}>
            <div className={lblCls}>Récompenses (total)</div>
            <div className={valCls}>{dh(stats.recompenses_total)}</div>
          </div>
          <div className={cardCls}>
            <div className={lblCls}>Récompenses versées</div>
            <div className={valCls}>{dh(stats.recompenses_versees)}</div>
          </div>
        </div>
      )}

      {msg && (
        <div className="alert alert-info mb-3 rounded-lg border border-destructive/30 bg-destructive/12 px-[0.85rem] py-[0.6rem] text-destructive">
          {msg}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <select className="form-control max-w-[220px]"
                value={form.parrain}
                onChange={e => setForm(f => ({ ...f, parrain: e.target.value }))}>
          <option value="">— Parrain (client) —</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>{c.nom} {c.prenom || ''}</option>
          ))}
        </select>
        <select className="form-control max-w-[220px]" aria-label="Filleul (lead)"
                value={form.filleul_lead}
                onChange={e => setForm(f => ({ ...f, filleul_lead: e.target.value }))}>
          <option value="">— Filleul (lead) —</option>
          {leads.map(l => (
            <option key={l.id} value={l.id}>{l.nom} {l.prenom || ''}</option>
          ))}
        </select>
        <input className="form-control max-w-[200px]"
               placeholder="Nom du filleul" value={form.filleul_nom}
               onChange={e => setForm(f => ({ ...f, filleul_nom: e.target.value }))} />
        <div>
          <ChampDecimal className="form-control max-w-[150px]"
                        placeholder="Récompense (défaut)"
                        value={form.recompense}
                        onValue={x => setForm(f => ({ ...f, recompense: x }))} />
        </div>
        <button className="btn btn-primary" onClick={e => { if (!e.currentTarget.parentElement.querySelector('[data-refus]')) create() }}>+ Ajouter</button>
      </div>

      {/* P167 — migré vers le moteur de tableau partagé (plus de data-table). */}
      <Table
        aria-label="Parrainages"
        getRowKey={(p) => p.id}
        columns={[
          { key: 'parrain', header: 'Parrain', cell: (p) => p.parrain_nom },
          { key: 'filleul', header: 'Filleul', cell: (p) => p.filleul_display_nom || '—' },
          { key: 'recompense', header: 'Récompense', cell: (p) => (p.recompense ? dh(p.recompense) : '—') },
          {
            key: 'statut',
            header: 'Statut',
            cell: (p) => (
              <select className="form-control max-w-[180px]" value={p.statut}
                      onChange={e => setStatut(p.id, e.target.value)}>
                {STATUTS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ),
          },
          { key: 'cree', header: 'Créé le', cell: (p) => (p.date_creation || '').slice(0, 10) },
        ]}
        rows={rows}
        empty={<span className="text-muted-foreground">Aucun parrainage.</span>}
      />
    </div>
  )
}
