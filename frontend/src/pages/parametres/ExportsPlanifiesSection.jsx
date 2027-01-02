// PACT123 — Onglet « Exports planifiés » de la page Paramètres (FG383).
//
// `core.ScheduledExport` planifie un extrait de données vers une destination
// EXTERNE (SFTP / bucket S3) : le modèle et son ViewSet existaient depuis FG383
// sans aucun appelant frontend.
//
// À NE PAS CONFONDRE avec l'export manuel ponctuel déjà présent dans Paramètres
// (onglet « Données ») : celui-là télécharge un fichier tout de suite dans le
// navigateur et n'a aucun lien avec ce modèle ; celui-ci DÉCLARE une livraison
// récurrente vers un système tiers.
//
// ⚠ SANS IDENTIFIANTS PROVISIONNÉS, l'exécution reste sans effet et le serveur
// renvoie le statut « non_configure ». L'écran l'affiche EXPLICITEMENT (jamais
// une erreur, jamais un plantage, jamais un faux « ok ») — c'est le
// comportement attendu tant que le fondateur n'a pas fourni les accès SFTP/S3.
//
// Sécurité : lecture et écriture au Directeur seul (REP-5) — le SERVEUR décide
// (`core/exports_directeur.py`). `company` n'est JAMAIS envoyée : imposée côté
// serveur (TenantMixin).
import { useEffect, useState } from 'react'
import { CalendarClock, Play, Plus } from 'lucide-react'
import api from '../../api/axios'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { useConfirmDialog } from '../../ui/confirm'
import {
  Card, CardContent, Input, Button, Badge, EmptyState, Select, SelectTrigger,
  SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { SectionTitle, ErreurChamp } from './peComponents'
import { useBrouillon } from './useBrouillonGarde'
import { useResultatEnregistrement } from './enregistrement'
import { EtatEnregistrement } from './SectionEnregistrement'
import { ErreursChamps } from './valeursAvant'
import {
  ChargementTexte, ErreurChargementListe, BoutonSupprimerLigne, ZoneCreation, LigneChamps,
} from './EtatsSection'
import { formatDateTime } from '../../lib/format'
import { toastErreurNonAffichee } from '../../lib/toast'

// Miroir de ScheduledExport.FORMAT_CHOICES / DEST_CHOICES.
// source-choix: core.ScheduledExport.format
const FORMATS = [['csv', 'CSV'], ['parquet', 'Parquet']]
// source-choix: core.ScheduledExport.destination
const DESTINATIONS = [['sftp', 'SFTP'], ['s3', 'Bucket S3']]

// Statuts renvoyés par le runner `core.scheduled_export` (+ le cas « jamais
// exécuté », qui n'est pas un statut mais une absence).
const STATUT_LABELS = {
  ok: 'Livré',
  non_configure: 'Non configuré',
  erreur: 'Erreur',
}
const STATUT_TONES = { ok: 'success', non_configure: 'warning', erreur: 'danger' }

const VIDE = {
  titre: '', dataset: '', format: 'csv', destination: 'sftp',
  frequence: 'aucune', jourSemaine: '1', jourMois: '1', heure: '6',
}

const FREQUENCES = [
  ['aucune', 'Sans planification'], ['jour', 'Chaque jour'],
  ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois'],
]
// L'indice est le numéro du jour lu par le serveur (`cron_du` : 0 = dimanche).
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const CHOIX_JOURS = [1, 2, 3, 4, 5, 6, 0].map((j) => [String(j), `Le ${JOURS[j]}`])
const quantieme = (j) => (Number(j) === 1 ? '1er' : String(j))
const CHOIX_QUANTIEMES = Array.from({ length: 28 }, (_, i) => [String(i + 1), `Le ${quantieme(i + 1)}`])
// Le passage des exports a lieu une fois par heure, à cette minute (`erp_agentique/celery.py`).
const PASSAGE = 35
const CHOIX_HEURES = Array.from({ length: 24 }, (_, h) => [String(h), `À ${h} h ${PASSAGE}`])

// Ordre lu par `core/scheduled_export.py::cron_du` : minute heure jour-du-mois mois jour-de-semaine.
function cronDe({ frequence, jourSemaine, jourMois, heure }) {
  if (frequence === 'aucune') return ''
  return `0 ${heure} ${frequence === 'mois' ? jourMois : '*'} * ${frequence === 'semaine' ? jourSemaine : '*'}`
}

function planificationEnMots(cron) {
  const [, heure, quantiemeLu, jour] = /^0 (\d{1,2}) (\d{1,2}|\*) \* ([0-6]|\*)$/.exec(cron.trim()) ?? []
  const auMois = quantiemeLu !== '*'
  if (heure === undefined || Number(heure) > 23 || (auMois && (jour !== '*' || quantiemeLu < 1 || quantiemeLu > 28))) {
    return `Planification particulière : ${cron}`
  }
  const quand = auMois ? `mois le ${quantieme(Number(quantiemeLu))}` : (JOURS[jour] ?? 'jour')
  return `Chaque ${quand} à ${Number(heure)} h ${PASSAGE}`
}

function ListeChoix({ label, value, choix, onChange }) {
  return (
    <div className="min-w-[7.5rem] flex-1">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          {choix.map(([v, texte]) => (
            <SelectItem key={v} value={v} className="max-sm:min-h-11">{texte}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export default function ExportsPlanifiesSection() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const canManage = useEstDirecteur()

  const [rows, setRows] = useState([])
  const [datasets, setDatasets] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [runningId, setRunningId] = useState(null)
  const [draft, setDraft] = useState(VIDE)
  const { recaler } = useBrouillon(draft, { depuisLeDepart: true })
  const cron = cronDe(draft)
  const { resultat, erreurs, echouer, effacer } = useResultatEnregistrement({ ...draft, cron })
  const [tente, setTente] = useState(false)
  const manques = {
    ...(tente && !draft.titre.trim() && { titre: 'Donnez un titre à cet export.' }),
    ...(tente && !draft.dataset.trim() && { dataset: 'Choisissez les données à exporter.' }),
  }
  const choisir = (champ) => (v) => setDraft((d) => ({ ...d, [champ]: v }))

  const charger = () => api.get('/core/scheduled-exports/')
    .then((res) => {
      setRows(res.data?.results ?? res.data ?? [])
      setLoadError(false)
    })
    .catch(() => setLoadError(true))
    .finally(() => setLoading(false))

  useEffect(() => { charger() }, [])

  // Catalogue des jeux de données interrogeables (explorateur FG382). Son
  // absence ne casse rien : le champ reste saisissable librement.
  useEffect(() => {
    let annule = false
    api.get('/core/saved-queries/datasets/')
      .then((res) => {
        if (annule) return
        const list = res.data?.results ?? res.data ?? []
        setDatasets(Array.isArray(list) ? list : [])
      })
      .catch(() => { if (!annule) setDatasets([]) })
    return () => { annule = true }
  }, [])

  const creer = async () => {
    const titre = draft.titre.trim()
    const saisi = draft.dataset.trim()
    const dataset = datasets.find((d) => d.label === saisi)?.name ?? saisi
    setTente(true)
    if (!titre || !dataset) return
    setBusy(true)
    try {
      await api.post('/core/scheduled-exports/', {
        titre, dataset, format: draft.format,
        destination: draft.destination, cron,
      })
      setDraft(VIDE)
      setTente(false)
      recaler()
      effacer()
      charger()
    } catch (e) {
      echouer(e)
    } finally { setBusy(false) }
  }

  // Exécution immédiate : le serveur renvoie l'extrait mis à jour (statut
  // compris). Un extrait non configuré revient « non_configure » — c'est un
  // résultat NORMAL, affiché tel quel et jamais transformé en erreur.
  const executer = async (row) => {
    setRunningId(row.id)
    try {
      const res = await api.post(`/core/scheduled-exports/${row.id}/executer/`)
      const maj = res.data ?? null
      if (maj && maj.id) {
        setRows((current) => current.map((r) => (r.id === maj.id ? maj : r)))
      } else {
        charger()
      }
    } catch (e) {
      toastErreurNonAffichee(e, 'Exécution impossible.')
    } finally { setRunningId(null) }
  }

  const basculerActif = async (row) => {
    try {
      await api.patch(`/core/scheduled-exports/${row.id}/`, { actif: !row.actif })
      charger()
    } catch (e) {
      toastErreurNonAffichee(e, 'Modification impossible.')
    }
  }

  const supprimer = async (row) => {
    if (!(await confirmerSuppression({ title: `Supprimer l'export planifié « ${row.titre} » ?` }))) return
    try {
      await api.delete(`/core/scheduled-exports/${row.id}/`)
      charger()
    } catch (e) {
      toastErreurNonAffichee(e, 'Suppression impossible.')
    }
  }

  if (loading) return <ChargementTexte />
  if (loadError) {
    return <ErreurChargementListe title="Impossible de charger les exports planifiés" />
  }

  return (
    // Au téléphone, chaque bouton et chaque champ de l'écran fait 44 px de haut.
    <div className="flex flex-col gap-4 max-sm:[--control-h:2.75rem] max-sm:[--control-h-sm:2.75rem]">
      <p className="text-sm text-muted-foreground">
        Envoi régulier d'un jeu de données vers un serveur de fichiers. Différent de l'export manuel de l'onglet « Données », qui
        télécharge un fichier immédiatement. Tant que les accès à ce serveur
        n'ont pas été fournis, rien n'est envoyé et le statut affiché est
        « Non configuré ».
      </p>

      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Exports planifiés"
            icon={<><path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/></>} />

          {rows.length === 0 && (
            <EmptyState icon={CalendarClock} title="Aucun export planifié"
              description="Déclarez votre premier export récurrent ci-dessous."
              className="py-6" />
          )}

          <div className="flex flex-col gap-2">
            {rows.map((row) => {
              const statut = row.dernier_statut || ''
              const jamais = !statut
              return (
                <div key={row.id} role="group" aria-label={row.titre} data-testid={`export-planifie-${row.id}`}
                  className="rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={['min-w-[8.75rem] flex-[1_1_8.75rem] font-medium text-sm',
                      row.actif ? '' : 'opacity-50'].join(' ')}>{row.titre}</span>
                    <Badge tone="neutral">{datasets.find((d) => d.name === row.dataset)?.label ?? row.dataset}</Badge>
                    <Badge tone="neutral">{(row.format || '').toUpperCase()}</Badge>
                    <Badge tone="info">
                      {DESTINATIONS.find(([v]) => v === row.destination)?.[1] ?? row.destination}
                    </Badge>
                    <div className="ml-auto flex flex-wrap items-center gap-1">
                      {canManage && (
                        <Button type="button" size="sm"
                          variant={row.actif ? 'success' : 'secondary'}
                          onClick={() => basculerActif(row)}>
                          {row.actif ? 'Actif' : 'Inactif'}
                        </Button>
                      )}
                      {canManage && (
                        <Button type="button" size="sm" variant="outline"
                          disabled={runningId === row.id}
                          onClick={() => executer(row)}>
                          <Play className="size-4" aria-hidden="true" />
                          {runningId === row.id ? 'Exécution…' : 'Exécuter maintenant'}
                        </Button>
                      )}
                      {canManage && (
                        <BoutonSupprimerLigne label="Supprimer l'export planifié"
                          onClick={() => supprimer(row)} />
                      )}
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2"
                    data-testid={`export-statut-${row.id}`}>
                    {/* Statut TOUJOURS affiché explicitement — y compris
                        « Non configuré » et « Jamais exécuté ». */}
                    <Badge tone={jamais ? 'neutral' : (STATUT_TONES[statut] ?? 'neutral')}>
                      {jamais ? 'Jamais exécuté' : (STATUT_LABELS[statut] ?? statut)}
                    </Badge>
                    {row.derniere_execution_le && (
                      <span className="text-xs text-muted-foreground">
                        Dernière exécution : {formatDateTime(row.derniere_execution_le)}
                      </span>
                    )}
                    {row.cron && (
                      <span className="text-xs text-muted-foreground">
                        {planificationEnMots(row.cron)}
                      </span>
                    )}
                    {statut === 'non_configure' && (
                      <span className="text-xs text-muted-foreground">
                        Les accès à la destination ne sont pas encore fournis :
                        rien n'a été envoyé.
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <ZoneCreation visible={canManage}>
            <ErreursChamps.Provider value={{ ...erreurs, ...manques }}>
              <LigneChamps>
                <div className="min-w-[10rem] flex-[2_1_10rem]">
                  <Input placeholder="Titre (ex. Ventes du mois vers le comptable)"
                    value={draft.titre} invalid={Boolean(manques.titre)}
                    onChange={(e) => choisir('titre')(e.target.value)} />
                  <ErreurChamp champ="titre" />
                </div>
                <div className="min-w-[8.75rem] flex-[1_1_8.75rem]">
                  <Input list="exports-planifies-datasets" placeholder="Jeu de données"
                    value={draft.dataset} invalid={Boolean(manques.dataset)}
                    onChange={(e) => choisir('dataset')(e.target.value)} />
                  <ErreurChamp champ="dataset" />
                </div>
                <datalist id="exports-planifies-datasets">
                  {datasets.map((d) => <option key={d.name} value={d.label ?? d.name} />)}
                </datalist>
              </LigneChamps>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <ListeChoix label="Format du fichier" value={draft.format}
                  choix={FORMATS} onChange={choisir('format')} />
                <ListeChoix label="Destination" value={draft.destination}
                  choix={DESTINATIONS} onChange={choisir('destination')} />
                <ListeChoix label="Fréquence" value={draft.frequence}
                  choix={FREQUENCES} onChange={choisir('frequence')} />
                {draft.frequence === 'semaine' && (
                  <ListeChoix label="Jour de la semaine" value={draft.jourSemaine}
                    choix={CHOIX_JOURS} onChange={choisir('jourSemaine')} />
                )}
                {draft.frequence === 'mois' && (
                  <ListeChoix label="Jour du mois" value={draft.jourMois}
                    choix={CHOIX_QUANTIEMES} onChange={choisir('jourMois')} />
                )}
                {draft.frequence !== 'aucune' && (
                  <ListeChoix label="Heure" value={draft.heure}
                    choix={CHOIX_HEURES} onChange={choisir('heure')} />
                )}
                <Button type="button" onClick={creer} disabled={busy}>
                  <Plus className="size-4" aria-hidden="true" /> Créer l'export
                </Button>
              </div>
              <ErreurChamp champ="cron" />
              {Object.keys(erreurs).length === 0 && <EtatEnregistrement resultat={resultat} />}
            </ErreursChamps.Provider>
            </ZoneCreation>
        </CardContent>
      </Card>
    </div>
  )
}
