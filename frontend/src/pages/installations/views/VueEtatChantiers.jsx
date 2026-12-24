import { useEffect, useState } from 'react'
import { HardHat } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import { Badge, Button, Card, EmptyState, Spinner } from '../../../ui'
import FriseEtapes from '../../../features/installations/coque/FriseEtapes'
import { useCadrePlein } from '../../../features/installations/coque/contexteCoque'

/* ACHT1427 — Décision fondateur 19/12/2026 : lecture ouverte au commercial,
   restreinte à l'état. Rendu quand le serveur SERT `vue: "etat"` (contrat
   installations/chantier_vue_etat.json) : des cartes (client, référence,
   étape, date de pose, retard), aucun glisser, aucune action ; ouvrir une
   carte montre l'en-tête et la frise des étapes, rien d'autre. Seules routes
   appelées : la liste et le détail du chantier (les autres répondraient 403). */

export const PHRASE_VUE_ETAT = "Vous voyez l'état du chantier. Le détail est suivi par le bureau."

function datePose(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null
}

function Retard({ retard }) {
  if (!retard?.en_retard) return null
  return (
    <Badge tone="danger">
      En retard{retard.jours ? ` de ${retard.jours} j` : ''}
    </Badge>
  )
}

function EnteteEtat({ chantier }) {
  const pose = datePose(chantier.date_pose)
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">
        {chantier.reference}{chantier.devis_reference ? ` · ${chantier.devis_reference}` : ''}
      </p>
      <h2 className="text-lg font-semibold">{chantier.client_nom || 'Client'}</h2>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {chantier.ville && <span>{chantier.ville}</span>}
        <span>{pose ? `Pose le ${pose}` : 'Pose non planifiée'}</span>
        <Retard retard={chantier.retard} />
      </p>
    </div>
  )
}

function FicheEtat({ id, onClose }) {
  const [etat, setEtat] = useState({ chargement: true, chantier: null })
  useEffect(() => {
    let vivant = true
    installationsApi.getInstallation(id)
      .then((r) => { if (vivant) setEtat({ chargement: false, chantier: r.data }) })
      .catch(() => { if (vivant) setEtat({ chargement: false, chantier: null }) })
    return () => { vivant = false }
  }, [id])
  const { chargement, chantier } = etat
  return (
    <section aria-label="État du chantier" className="flex flex-col gap-4">
      <div>
        <Button size="sm" variant="outline" onClick={onClose}>Retour aux chantiers</Button>
      </div>
      {chargement && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Chargement…
        </p>
      )}
      {!chargement && !chantier && (
        <EmptyState icon={HardHat} title="Chantier introuvable" description="Ce chantier n'est pas dans vos chantiers." />
      )}
      {chantier && (
        <>
          <EnteteEtat chantier={chantier} />
          <FriseEtapes statut={chantier.statut} frise={chantier.frise ?? []} annule={chantier.annule} niveauTitre={3} />
          <p className="text-sm text-muted-foreground">{PHRASE_VUE_ETAT}</p>
        </>
      )}
    </section>
  )
}

export default function VueEtatChantiers({ items, wantedId, onOpen, onClose }) {
  // P42-02 — dans le cadre du module, l'en-tête dit déjà « Chantiers » : ici, le nombre et son nom.
  const plein = useCadrePlein()
  if (wantedId) return <div className="page lp-page"><FicheEtat id={wantedId} onClose={onClose} /></div>
  return (
    <div className="page lp-page">
      <div className="page-header lp-header">
        <h2 className="flex flex-wrap items-center gap-2">
          {plein ? <><span className="sr-only">Chantiers</span> <span>{`${items.length} chantier${items.length > 1 ? 's' : ''}`}</span></> : <>Chantiers <Badge tone="primary">{items.length}</Badge></>}
        </h2>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">{PHRASE_VUE_ETAT}</p>
      {items.length === 0 ? (
        <EmptyState icon={HardHat} title="Aucun chantier" description="Aucun chantier issu de vos devis pour l'instant." />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <li key={it.id}>
              <Card className="h-full">
                <button type="button" className="flex w-full flex-col gap-1 p-3 text-left"
                        onClick={() => onOpen(it)} aria-label={`Voir l'état de ${it.reference}`}>
                  <span className="font-medium">{it.client_nom || 'Client'}</span>
                  <span className="text-xs text-muted-foreground">{it.reference}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge tone={it.annule ? 'neutral' : 'primary'}>{it.annule ? 'Annulé' : it.statut_display}</Badge>
                    <span className="text-muted-foreground">
                      {datePose(it.date_pose) ? `Pose le ${datePose(it.date_pose)}` : 'Pose non planifiée'}
                    </span>
                    <Retard retard={it.retard} />
                  </span>
                </button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
