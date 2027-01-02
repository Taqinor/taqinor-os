import { useCallback, useEffect, useState } from 'react'
import { Mail, Plus } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import { getApiError } from '../../lib/apiError'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { PageHeader } from '../../ui/PageHeader'
import {
  Button, Card, CardContent, CardHeader, CardTitle, EmptyState, StatusPill,
} from '../../ui'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { ChargementPage } from '../../ui/ChargementPage'
import LigneEnvoi from './envois/LigneEnvoi'
import PanneauEnvoi from './envois/PanneauEnvoi'
import { dateHeure } from './envois/formatsEnvoi'

/* ============================================================================
   AANA45 / D16 — « Envois programmés » : le seul système d'envoi par e-mail.
   ----------------------------------------------------------------------------
   Un envoi programmé EST un rapport sauvegardé (`reporting/saved-reports/`,
   réservé responsable/admin). La période couverte, le prochain envoi et les
   droits sont calculés par le serveur : l'écran les affiche, jamais ne les
   recalcule. Les anciens abonnements restent envoyés et sont en lecture seule.
   Contrat partagé : `apps/reporting/contract_samples/rapports_programmes.json`
   et `envois_rapports.json` (les choix de envoisProgrammesChoix.js y sont
   égalés par le test).
   ========================================================================== */

const ENTETES = ['Rapport et période couverte', 'Rythme', 'Destinataires', 'Prochain envoi', 'Dernier envoi']

function useEnvois() {
  const [etat, setEtat] = useState({ chargement: true, rapports: [], collegues: [], anciens: [] })
  const [tour, setTour] = useState(0)
  useEffect(() => {
    let vivant = true
    const secondaire = (appel) => appel.then((r) => r.data).catch(() => null)
    Promise.all([
      lireToutesLesPages((p) => reportingApi.listSavedReports(p)),
      secondaire(reportingApi.listDestinataires()),
      secondaire(reportingApi.listAnciensEnvois()),
    ])
      .then(([rapports, collegues, anciens]) => {
        if (vivant) {
          setEtat({
            rapports, collegues: collegues ?? [], anciens: anciens ?? [], anciensIllisibles: anciens === null,
          })
        }
      })
      .catch(() => { if (vivant) setEtat({ erreur: true, rapports: [], collegues: [], anciens: [] }) })
    return () => { vivant = false }
  }, [tour])
  const recharger = useCallback(() => setTour((n) => n + 1), [])
  const reessayer = () => { setEtat((e) => ({ ...e, erreur: false, chargement: true })); recharger() }
  return { ...etat, tour, recharger, reessayer }
}

function useGestes(recharger) {
  const { confirm, confirmDelete } = useConfirmDialog()
  const [enCours, setEnCours] = useState(null)

  const envoyer = async (rapport) => {
    if (enCours) return
    setEnCours(rapport.id)
    try {
      const { data } = await reportingApi.envoyerMaintenant(rapport.id)
      const manque = data.envois.find((e) => e.statut !== 'envoye')
      if (!data.envois.length) toast.error('Aucun envoi : ajoutez un destinataire.')
      else if (manque) toast.error(manque.erreur || manque.statut_label)
      else toast.success('Rapport envoyé.')
      recharger()
    } catch (err) {
      toast.error(getApiError(err, "L'envoi n'a pas pu être lancé.").message)
    } finally {
      setEnCours(null)
    }
  }

  const supprimer = async (rapport) => {
    const ok = await confirmDelete({
      title: 'Supprimer cet envoi ?',
      description: `L'envoi « ${rapport.name} » et son historique seront supprimés.`,
    })
    if (!ok) return
    try {
      await reportingApi.deleteSavedReport(rapport.id)
      toast.success('Envoi programmé supprimé.')
      recharger()
    } catch (err) {
      toast.error(getApiError(err, 'Suppression impossible.').message)
    }
  }

  // APUB41 — coupe le lien public déjà transféré (l'ancien lien rend 404).
  const couperLien = async (rapport) => {
    const ok = await confirm({
      title: 'Couper le lien public ?',
      description: `Le lien partagé du rapport « ${rapport.name} » ne s'ouvrira plus.`,
      confirmLabel: 'Couper le lien',
    })
    if (!ok) return
    try {
      await reportingApi.couperPartageSavedReport(rapport.id)
      toast.success('Lien public coupé.')
    } catch (err) {
      toast.error(getApiError(err, 'Impossible de couper le lien.').message)
    }
  }
  return { enCours, envoyer, supprimer, couperLien }
}

function TableauEnvois({ donnees, gestes, ouvert, setOuvert, modifier }) {
  const actions = {
    envoyer: gestes.envoyer,
    supprimer: gestes.supprimer,
    couperLien: gestes.couperLien,
    modifier,
    historique: (r) => setOuvert((id) => (id === r.id ? null : r.id)),
  }
  const n = donnees.rapports.length
  return (
    <Card>
      <CardHeader>
        <CardTitle>{`${n} ${n > 1 ? 'envois programmés' : 'envoi programmé'}`}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Un rapport vide ne part pas. Un échec est signalé à qui a programmé l’envoi.
        </p>
      </CardHeader>
      <CardContent>
        <table className="block w-full text-sm md:table" aria-label="Envois programmés">
          <thead className="hidden md:table-header-group">
            <tr className="text-left text-xs text-muted-foreground">
              {ENTETES.map((t) => <th key={t} className="py-2 pr-3">{t}</th>)}
              <th className="py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {donnees.rapports.map((r) => (
              <LigneEnvoi
                key={r.id}
                rapport={r}
                collegues={donnees.collegues}
                occupe={gestes.enCours === r.id}
                ouvert={ouvert === r.id}
                version={donnees.tour}
                actions={actions}
              />
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

function AnciensEnvois({ anciens, illisibles }) {
  if (illisibles) {
    return <p className="text-sm text-destructive">Les anciens envois n’ont pas pu être lus.</p>
  }
  if (!anciens.length) return null
  return (
    <Card data-testid="anciens-envois">
      <CardHeader>
        <CardTitle>Anciens envois</CardTitle>
        <p className="text-sm text-muted-foreground">Toujours envoyés, en lecture seule.</p>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2 text-sm">
          {anciens.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium">{a.titre}</span>
              <StatusPill tone="neutral" label="ancien envoi" />
              <span>{a.rythme}</span>
              <span className="min-w-0 break-all">{a.destinataires.join(', ')}</span>
              {a.derniere_execution_le && (
                <span className="text-muted-foreground">
                  {`Dernier passage le ${dateHeure(a.derniere_execution_le)}`}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export default function EnvoisProgrammesPage() {
  const donnees = useEnvois()
  const gestes = useGestes(donnees.recharger)
  const [panneau, setPanneau] = useState(null) // null = fermé
  const [ouvert, setOuvert] = useState(null)
  const programmer = () => setPanneau({ rapport: null })
  const emailAbsent = donnees.rapports.some((r) => r.email_configure === false && r.canal === 'email')

  let corps
  if (donnees.chargement) corps = <ChargementPage />
  else if (donnees.erreur) {
    corps = (
      <EmptyState
        tone="error"
        title="Chargement impossible"
        description="La liste des envois n'a pas pu être lue. Cela n'annule aucun envoi."
        action={<Button variant="outline" onClick={donnees.reessayer}>Réessayer</Button>}
        className="my-6"
      />
    )
  } else {
    corps = (
      <div className="flex flex-col gap-5">
        {emailAbsent && (
          <p role="alert" className="text-sm text-destructive">
            {"L'envoi par e-mail n'est pas configuré : aucun rapport ne part par e-mail."}
          </p>
        )}
        {donnees.rapports.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="Aucun envoi programmé"
            description="Un envoi vous adresse un rapport par e-mail à rythme fixe."
            action={<Button onClick={programmer}>Programmer un envoi</Button>}
            className="my-2"
          />
        ) : (
          <TableauEnvois
            donnees={donnees}
            gestes={gestes}
            ouvert={ouvert}
            setOuvert={setOuvert}
            modifier={(rapport) => setPanneau({ rapport })}
          />
        )}
        <AnciensEnvois anciens={donnees.anciens} illisibles={donnees.anciensIllisibles} />
      </div>
    )
  }

  return (
    <div className="page" data-testid="envois-programmes">
      <PageHeader
        title="Envois programmés"
        subtitle="Rapports envoyés à rythme fixe, avec la période qu'ils couvrent."
        actions={donnees.rapports.length > 0
          ? <Button onClick={programmer}><Plus /> Programmer un envoi</Button> : null}
      />
      {corps}
      {panneau && (
        <PanneauEnvoi
          rapport={panneau.rapport}
          collegues={donnees.collegues}
          onFerme={() => setPanneau(null)}
          onEnregistre={() => { setPanneau(null); donnees.recharger() }}
        />
      )}
    </div>
  )
}
