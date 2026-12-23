import { useEffect, useState } from 'react'
import { Swords } from 'lucide-react'
import { Badge, Button, toast } from '../../ui'
import crmApi from '../../api/crmApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { frenchError } from '../../lib/frenchError'
import ChampDecimal from './workspace/ChampDecimal'

/* ============================================================================
   PACT103 — Concurrents sur affaires perdues (FG242). `crm.ConcurrentPerte`
   capture, sur un lead marqué perdu, le concurrent gagnant et son prix —
   aucun écran ne l'appelait, y compris le popover « perdu » existant.

   `litiges.Reclamation.concurrent_nom/concurrent_prix` capture le MÊME
   besoin métier sur un autre objet, sans unification (dette distincte,
   trou (c), HORS PÉRIMÈTRE ici) : cet écran construit `crm.ConcurrentPerte`
   tel qu'il existe aujourd'hui.
   ========================================================================== */

export default function ConcurrentsPerte() {
  const [recherche, setRecherche] = useState('')
  const [leads, setLeads] = useState([])
  const [chargementLeads, setChargementLeads] = useState(false)
  const leadsAffiches = recherche.trim() ? leads : []

  useEffect(() => {
    if (!recherche.trim()) return
    let cancelled = false
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getLeads({ search: recherche, page, page_size: pageSize }).then((r) => r.data))
      .then((res) => {
        if (cancelled) return
        const rows = Array.isArray(res) ? res : (res?.results ?? [])
        setLeads(rows.filter((l) => l.perdu))
      })
      .catch(() => { if (!cancelled) setLeads([]) })
      .finally(() => { if (!cancelled) setChargementLeads(false) })
    return () => { cancelled = true }
  }, [recherche])

  const [leadSelectionne, setLeadSelectionne] = useState(null)
  const [concurrents, setConcurrents] = useState([])
  const [chargementConcurrents, setChargementConcurrents] = useState(false)

  const chargerConcurrents = (leadId) => {
    setChargementConcurrents(true)
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getConcurrentsPerte({ lead: leadId, page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => setConcurrents((Array.isArray(rows) ? rows : (rows?.results ?? []))))
      .catch(() => setConcurrents([]))
      .finally(() => setChargementConcurrents(false))
  }

  const choisirLead = (lead) => {
    setLeadSelectionne(lead)
    chargerConcurrents(lead.id)
  }

  const [form, setForm] = useState({
    concurrent_nom: '', concurrent_prix: '', devise: 'MAD', motif: '', notes: '',
  })
  const [saving, setSaving] = useState(false)
  // ALEA22 — erreurs SOUS le champ (réponse 400 du serveur ou champ requis) :
  // le formulaire est `noValidate`, plus aucune bulle de validation native.
  const [erreurs, setErreurs] = useState({})
  const setChamp = (champ, valeur) => {
    setForm((f) => ({ ...f, [champ]: valeur }))
    setErreurs((e) => { const { [champ]: _omis, ...reste } = e; return reste })
  }

  const creer = async (event) => {
    event.preventDefault()
    if (event.currentTarget.querySelector('[data-refus]')) return // prix illisible
    if (!leadSelectionne) return
    if (!form.concurrent_nom.trim()) {
      setErreurs({ concurrent_nom: 'Le concurrent gagnant est requis.' })
      return
    }
    setErreurs({})
    setSaving(true)
    try {
      await crmApi.createConcurrentPerte({
        lead: leadSelectionne.id,
        concurrent_nom: form.concurrent_nom,
        concurrent_prix: form.concurrent_prix || undefined,
        devise: form.devise,
        motif: form.motif,
        notes: form.notes,
      })
      toast.success('Concurrent enregistré.')
      setForm({ concurrent_nom: '', concurrent_prix: '', devise: 'MAD', motif: '', notes: '' })
      chargerConcurrents(leadSelectionne.id)
    } catch (err) {
      const data = err?.response?.data
      if (err?.response?.status === 400 && data && typeof data === 'object') {
        const parChamp = {}
        for (const [champ, val] of Object.entries(data)) {
          const premier = Array.isArray(val) ? val.find((v) => typeof v === 'string') : val
          if (typeof premier === 'string' && champ !== 'detail') parChamp[champ] = premier
        }
        setErreurs(parChamp)
      }
      toast.error(frenchError(err, "Impossible d'enregistrer ce concurrent."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <Swords size={20} strokeWidth={1.75} aria-hidden="true" />
        <h1 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Concurrents sur affaires perdues</h1>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 260 }}>
          <input
            placeholder="Rechercher un lead perdu (nom, société…)"
            value={recherche}
            onChange={(e) => {
              const valeur = e.target.value
              if (valeur.trim()) setChargementLeads(true)
              setRecherche(valeur)
            }}
            aria-label="Rechercher un lead perdu"
            style={{ width: '100%', marginBottom: 8 }}
          />
          {chargementLeads && <p>Recherche…</p>}
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {leadsAffiches.map((l) => (
              <li key={l.id}>
                <Button
                  type="button"
                  variant={leadSelectionne?.id === l.id ? 'default' : 'ghost'}
                  onClick={() => choisirLead(l)}
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                >
                  {l.nom} {l.societe ? `— ${l.societe}` : ''}
                </Button>
              </li>
            ))}
            {!chargementLeads && recherche.trim() && leadsAffiches.length === 0 && (
              <li style={{ color: '#64748b' }}>Aucun lead perdu trouvé.</li>
            )}
          </ul>
        </div>

        <div style={{ flex: 1, minWidth: 300 }}>
          {!leadSelectionne && <p style={{ color: '#64748b' }}>Choisissez un lead perdu pour voir son analyse concurrentielle.</p>}
          {leadSelectionne && (
            <>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>
                {leadSelectionne.nom} <Badge tone="danger">Perdu</Badge>
              </h2>

              <form onSubmit={creer} noValidate style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                <span>
                  <input
                    placeholder="Concurrent gagnant"
                    value={form.concurrent_nom}
                    onChange={(e) => setChamp('concurrent_nom', e.target.value)}
                    aria-label="Concurrent gagnant"
                    aria-invalid={erreurs.concurrent_nom ? 'true' : undefined}
                  />
                  {erreurs.concurrent_nom && (
                    <span role="alert" style={{ display: 'block', color: '#b91c1c', fontSize: 12 }}>
                      {erreurs.concurrent_nom}
                    </span>
                  )}
                </span>
                <span>
                  <ChampDecimal
                    placeholder="Prix du concurrent"
                    value={form.concurrent_prix}
                    onValue={(x) => setChamp('concurrent_prix', x)}
                    aria-label="Prix du concurrent"
                    invalid={!!erreurs.concurrent_prix}
                    style={{ width: 130 }}
                  />
                  {erreurs.concurrent_prix && (
                    <span role="alert" style={{ display: 'block', color: '#b91c1c', fontSize: 12 }}>
                      {erreurs.concurrent_prix}
                    </span>
                  )}
                </span>
                <input
                  placeholder="Motif"
                  value={form.motif}
                  onChange={(e) => setChamp('motif', e.target.value)}
                  aria-label="Motif de la perte"
                />
                <input
                  placeholder="Notes"
                  value={form.notes}
                  onChange={(e) => setChamp('notes', e.target.value)}
                  aria-label="Notes"
                />
                <Button type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
              </form>

              {chargementConcurrents && <p>Chargement…</p>}
              {!chargementConcurrents && (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr><th>Concurrent</th><th>Prix</th><th>Motif</th><th>Saisi par</th></tr>
                  </thead>
                  <tbody>
                    {concurrents.map((c) => (
                      <tr key={c.id}>
                        <td>{c.concurrent_nom}</td>
                        <td>{c.concurrent_prix != null ? `${c.concurrent_prix} ${c.devise}` : '—'}</td>
                        <td>{c.motif || '—'}</td>
                        <td>{c.saisi_par_nom || '—'}</td>
                      </tr>
                    ))}
                    {concurrents.length === 0 && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b' }}>Aucun concurrent saisi</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
