// AVIS45 — Tableau de bord des DÉLAIS du responsable : lead créé → visite
// planifiée → réalisée → validée → premier devis envoyé (médiane et 80e
// centile par étape, par technicien et par commercial) + dossiers en retard.
// Forme servie : `contract_samples/delais.json` (AVIS300). Aucun prix.
// Le type d'un retard est écrit en toutes lettres (jamais la couleur seule).
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import { Card, Spinner, EmptyState, Segmented } from '../../ui'
import { apiErrorMessage } from '../../lib/apiError'

const PERIODES = [
  { value: '7', label: '7 jours' },
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
]

const TYPE_RETARD = {
  visite_non_validee: 'Visite terminée, non validée',
  validee_sans_devis: 'Visite validée, devis non envoyé',
  rendez_vous_manque: 'Rendez-vous de visite dépassé',
  lead_sans_visite: 'Lead sans visite planifiée',
}

const jours = (v) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')} j`)

function TableEtapes({ titre, etapes }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-label={titre}>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">Étape</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Dossiers</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Médiane</th>
            <th scope="col" className="py-2 pl-3 text-right font-medium">80e centile</th>
          </tr>
        </thead>
        <tbody>
          {etapes.map((e) => (
            <tr key={e.cle} className="border-t border-border">
              <th scope="row" className="min-h-12 py-3 pr-3 text-left font-normal">{e.libelle}</th>
              <td className="px-3 py-3 text-right">{e.n}</td>
              <td className="px-3 py-3 text-right font-medium">{jours(e.mediane)}</td>
              <td className="py-3 pl-3 text-right">{jours(e.p80)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Groupes({ titre, groupes }) {
  if (!groupes.length) return null
  return (
    <Card className="mb-4 p-4">
      <h2 className="mb-2 text-base font-semibold">{titre}</h2>
      <div className="space-y-4">
        {groupes.map((g) => (
          <div key={String(g.id)}>
            <h3 className="mb-1 text-sm font-medium">{g.nom}</h3>
            <TableEtapes titre={`${titre} — ${g.nom}`} etapes={g.etapes} />
          </div>
        ))}
      </div>
    </Card>
  )
}

export default function VisitesDelaisPage() {
  const [periode, setPeriode] = useState('30')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  const jeton = useRef(0)

  useEffect(() => {
    const mien = ++jeton.current
    visitesApi.getDelaisVisites({ jours: Number(periode) })
      .then((r) => { if (mien === jeton.current) { setData(r.data); setErreur(null) } })
      .catch((e) => {
        if (mien === jeton.current) {
          setData(null)
          setErreur(apiErrorMessage(e, 'Impossible de charger les délais.'))
        }
      })
      .finally(() => { if (mien === jeton.current) setLoading(false) })
  }, [periode])

  // Changer de période remet l'écran en chargement dans le geste lui-même
  // (jamais un setState synchrone dans l'effet — react-hooks/set-state-in-effect).
  const changerPeriode = (valeur) => {
    if (valeur === periode) return
    setLoading(true)
    setErreur(null)
    setPeriode(valeur)
  }

  return (
    <div className="page max-w-[1100px]">
      <PageHeader
        title="Délais des visites"
        subtitle="De la création du lead au premier devis envoyé, et les dossiers en retard"
      />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Link to="/visites/toutes" className="inline-flex min-h-12 items-center text-sm underline">
          ← Toutes les visites
        </Link>
        {/* AVIS45 (T2) — cibles tactiles de 48 px sur CETTE page (le Segmented
            garde sa hauteur partout ailleurs). */}
        <Segmented value={periode} onChange={changerPeriode} options={PERIODES} className="*:min-h-12" />
      </div>

      {loading && <Spinner />}
      {erreur && (
        <p role="alert" className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {erreur}
        </p>
      )}

      {!loading && data && (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {data.leads} lead{data.leads > 1 ? 's' : ''} créé{data.leads > 1 ? 's' : ''} du {data.du} au {data.au}.
          </p>

          <Card className="mb-4 p-4">
            <h2 className="mb-2 text-base font-semibold">Toute l’équipe</h2>
            <TableEtapes titre="Toute l’équipe" etapes={data.etapes} />
          </Card>

          <Groupes titre="Par technicien" groupes={data.par_technicien} />
          <Groupes titre="Par commercial" groupes={data.par_commercial} />

          <Card className="mb-4 p-4">
            <h2 className="mb-1 text-base font-semibold">
              Dossiers en retard ({data.en_retard_total})
            </h2>
            <p className="mb-2 text-xs text-muted-foreground">
              Visite terminée non validée depuis plus de {data.seuils.visite_non_validee_jours_ouvres} jours ouvrés ·
              visite validée sans devis depuis plus de {data.seuils.validee_sans_devis_jours_ouvres} jours ouvrés ·
              rendez-vous de visite dépassé ·
              lead sans visite planifiée depuis plus de {data.seuils.lead_sans_visite_jours} jours.
            </p>
            {data.en_retard.length === 0 ? (
              <EmptyState title="Aucun dossier en retard" description="Tous les dossiers suivent le rythme." />
            ) : (
              <ul className="divide-y divide-border">
                {data.en_retard.map((r) => (
                  <li key={`${r.type}-${r.lead_id}-${r.visite_id ?? 'l'}`}>
                    <Link
                      to={r.url}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    >
                      <span>
                        <strong>{r.lead_nom}</strong>
                        {r.technicien ? <span className="text-muted-foreground"> · {r.technicien}</span> : null}
                      </span>
                      <span className="rounded-md border border-border px-2 py-1 text-xs">
                        {TYPE_RETARD[r.type] || r.type} · depuis {r.jours} j
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
