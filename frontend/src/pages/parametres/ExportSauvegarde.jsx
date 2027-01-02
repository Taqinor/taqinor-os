import { useEffect, useRef, useState } from 'react'
import { Download, Archive, Settings, Upload } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import {
  Card, CardContent, Button, Checkbox, Segmented, Spinner, toast,
} from '../../ui'
import api from '../../api/axios'
import importApi, { downloadBlob, filenameFromResponse } from '../../api/importApi'
import { todayLocalIso } from '../../lib/dateLocale'
import EchecLecture from './EchecLecture'

// ADEV73 — date du jour à Casablanca (jamais la veille UTC entre minuit et 01 h).
const today = () => todayLocalIso()

const REFUS_FICHIER = 'Fichier de configuration invalide ou import refusé.'
const FICHIER_CHANGE = 'Le contenu à importer a changé depuis l’aperçu. '
  + 'Vérifiez de nouveau avant d’importer.'

// TP-44 — `dry_run=1` : le serveur dit ce qu'il ferait, sans rien écrire.
const urlImport = (params, overwrite) => {
  const q = new URLSearchParams(params)
  if (overwrite) q.set('mode', 'overwrite')
  return `/parametres/config-import/?${q}`
}

const ACTIONS = [['cree', 'Sera créé'], ['change', 'Sera changé'], ['ignore', 'Sera ignoré']]

function Liste({ titre, lignes }) {
  if (lignes.length === 0) return null
  return (
    <div>
      <p className="font-medium">{`${titre} (${lignes.length})`}</p>
      <ul className="ml-1 list-disc pl-4">
        {lignes.map((texte, i) => <li key={`${i}-${texte}`}>{texte}</li>)}
      </ul>
    </div>
  )
}

function ApercuImport({ pending, busy, onImporter, onAbandonner }) {
  const { details = [], refus = [] } = pending.apercu
  const ecrit = refus.length === 0 && details.some((d) => d.action !== 'ignore')
  return (
    <div role="region" aria-label="Aperçu de l’import"
         className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
      <p className="font-semibold">Aperçu de l’import : rien n’est encore écrit.</p>
      {pending.perime && <p role="alert" className="text-destructive">{FICHIER_CHANGE}</p>}
      <Liste titre="Refusé" lignes={refus.map((r) => `${r.lieu} : ${r.message}`)} />
      {ACTIONS.map(([action, titre]) => (
        <Liste key={action} titre={titre}
               lignes={details.filter((d) => d.action === action).map((d) => d.libelle)} />
      ))}
      {refus.length > 0 && <p>Corrigez le fichier, puis choisissez-le de nouveau.</p>}
      {refus.length === 0 && !ecrit && <p>Rien à créer ni à changer.</p>}
      {refus.length === 0 && !pending.overwrite && (
        <p className="text-muted-foreground">
          Un réglage déjà rempli n’est pas modifié, même s’il diffère du fichier.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {ecrit && (
          <Button type="button" variant={pending.overwrite ? 'destructive' : 'outline'}
                  loading={busy} onClick={onImporter}>
            {pending.overwrite ? 'Écraser et importer' : 'Importer la configuration'}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onAbandonner}>
          Abandonner l’import
        </Button>
      </div>
    </div>
  )
}

// N97 — Export configurable & sauvegarde complète (admin uniquement).
// L'utilisateur choisit les objets + le format et télécharge un fichier par
// objet OU une archive ZIP. Les prix d'achat / marges ne sont jamais inclus
// (garanti côté serveur).
export default function ExportSauvegarde() {
  const [objects, setObjects] = useState([])
  const [formats, setFormats] = useState([])
  const [selected, setSelected] = useState(() => new Set())
  const [format, setFormat] = useState('csv')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [denied, setDenied] = useState(false)
  const [echec, setEchec] = useState(null)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setEchec(null); setLoading(true); setEssai((n) => n + 1) }
  // FG24 — export/import de la configuration entre sociétés.
  const [cfgBusy, setCfgBusy] = useState(false)
  const [cfgOverwrite, setCfgOverwrite] = useState(false)
  const cfgFileRef = useRef(null)

  const exportConfig = async () => {
    setCfgBusy(true)
    try {
      const { data } = await api.get('/parametres/config-export/')
      const blob = new Blob([JSON.stringify(data, null, 2)],
        { type: 'application/json' })
      downloadBlob(blob, `configuration_${today()}.json`)
    } catch {
      toast.error('L’export de configuration a échoué.')
    } finally { setCfgBusy(false) }
  }

  // TP-44 — jamais d'écriture au simple choix du fichier : un aperçu d'abord,
  // puis un second geste qui applique ce qui a été montré.
  const [cfgPending, setCfgPending] = useState(null)

  const montrerApercu = async (file, texte, overwrite) => {
    setCfgBusy(true)
    try {
      const { data } = await api.post(
        urlImport({ dry_run: '1' }, overwrite), JSON.parse(texte))
      setCfgPending({ file, texte, overwrite, apercu: data })
    } catch {
      setCfgPending(null)
      toast.error(REFUS_FICHIER)
    } finally { setCfgBusy(false) }
  }

  const importConfig = async (file) => {
    if (!file) return
    setCfgPending(null)
    try {
      await montrerApercu(file, await file.text(), cfgOverwrite)
    } catch {
      toast.error(REFUS_FICHIER)
    } finally {
      // Le même fichier, corrigé, doit pouvoir être choisi de nouveau.
      if (cfgFileRef.current) cfgFileRef.current.value = ''
    }
  }

  const changerEcrasement = (overwrite) => {
    setCfgOverwrite(overwrite)
    if (cfgPending) montrerApercu(cfgPending.file, cfgPending.texte, overwrite)
  }

  const confirmerImport = async () => {
    const { file, texte, overwrite, apercu } = cfgPending
    let actuel
    try {
      actuel = await file.text()
    } catch {
      setCfgPending(null)
      toast.error('Le fichier a changé. Choisissez-le de nouveau.')
      return
    }
    if (actuel !== texte) {
      await montrerApercu(file, actuel, overwrite)
      setCfgPending((p) => p && { ...p, perime: true })
      return
    }
    setCfgBusy(true)
    try {
      await api.post(
        urlImport({ empreinte: apercu.empreinte }, overwrite), JSON.parse(texte))
      setCfgPending(null)
      toast.success('Configuration importée.')
    } catch (e) {
      if (e?.response?.status === 409) {
        setCfgPending({ file, texte, overwrite, apercu: e.response.data, perime: true })
      } else {
        toast.error(REFUS_FICHIER)
      }
    } finally { setCfgBusy(false) }
  }

  useEffect(() => {
    importApi.getExportObjects()
      .then((r) => {
        const objs = r.data.objects || []
        setObjects(objs)
        setFormats(r.data.formats || [])
        setFormat(r.data.default_format || 'csv')
        // Par défaut : tout coché (sauvegarde complète prête en un clic).
        setSelected(new Set(objs.map((o) => o.key)))
      })
      .catch((e) => {
        if (e?.response?.status === 403) setDenied(true)
        else setEchec(e || true)
      })
      .finally(() => setLoading(false))
  }, [essai])

  const toggle = (key) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const allSelected = objects.length > 0 && selected.size === objects.length
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(objects.map((o) => o.key)))

  const exportOne = async (key) => {
    setBusy(true)
    try {
      const res = await importApi.exportObject(key, format)
      downloadBlob(res.data, filenameFromResponse(res, `${key}_${today()}.${format}`))
    } catch {
      toast.error('L’export a échoué.')
    } finally {
      setBusy(false)
    }
  }

  const sauvegarder = async () => {
    if (selected.size === 0) {
      toast.error('Sélectionnez au moins un objet.')
      return
    }
    setBusy(true)
    try {
      const res = await importApi.sauvegarde([...selected], format)
      downloadBlob(res.data, filenameFromResponse(res, `sauvegarde_${today()}.zip`))
    } catch {
      toast.error('La sauvegarde a échoué.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Spinner />
      </div>
    )
  }

  if (denied) {
    return (
      <div className="p-4 sm:p-6">
        <PageHeader title="Export & sauvegarde" />
        <Card>
          <CardContent className="pt-5 sm:pt-5 text-sm text-muted-foreground">
            Accès réservé aux administrateurs.
          </CardContent>
        </Card>
      </div>
    )
  }

  const formatOptions = formats.map((f) => ({ value: f.key, label: f.label }))

  return (
    <div className="pe-ecran p-4 sm:p-6">
      <PageHeader
        title="Export & sauvegarde"
        subtitle={
          'Exportez les données de votre société (clients, leads, '
          + 'devis, factures, chantiers, stock…) ou générez une '
          + 'sauvegarde complète (ZIP). Les prix d’achat et marges ne '
          + 'sont jamais inclus.'
        }
        actions={!echec && (
          <Button onClick={sauvegarder} loading={busy} disabled={busy || selected.size === 0}>
            <Archive className="size-4" aria-hidden="true" />
            Sauvegarde complète (ZIP)
          </Button>
        )}
      />

      <EchecLecture erreur={echec} onRetry={reessayer} />
      {!echec && <Card className="mt-4">
        <CardContent className="pt-5 sm:pt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium">Format :</span>
            {/* MB5 — la liste de formats vient du serveur (longueur non bornée) :
                l'enveloppe évite tout débordement horizontal sur mobile. */}
            <Segmented
              className="flex-wrap"
              options={formatOptions}
              value={format}
              onChange={setFormat}
            />
            <span className="text-sm text-muted-foreground">
              {selected.size} {selected.size > 1 ? 'listes choisies' : 'liste choisie'}
            </span>
          </div>

          <div className="rounded-lg border border-border divide-y divide-border">
            <label className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Tout sélectionner"
              />
              Tout sélectionner
            </label>
            {objects.map((o) => (
              <div key={o.key} role="group" aria-label={o.label} className="flex items-center gap-3 px-3 py-1">
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-sm">
                  <Checkbox
                    checked={selected.has(o.key)}
                    onCheckedChange={() => toggle(o.key)}
                    aria-label={`Sélectionner ${o.label}`}
                  />
                  {o.label}
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportOne(o.key)}
                  disabled={busy}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  Exporter
                </Button>
              </div>
            ))}
            {objects.length === 0 && (
              <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                Aucun objet exportable.
              </div>
            )}
          </div>
        </CardContent>
      </Card>}

      {/* FG24 — Configuration (réplication entre sociétés). Jamais de secrets
          ni de données métier ; import additif (admin uniquement). */}
      <Card className="mt-4">
        <CardContent className="pt-5 sm:pt-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Settings className="h-4 w-4" /> Configuration (réplication entre sociétés)
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            Le fichier contient les <strong>réglages de la société</strong>,
            les messages coupés, les rôles personnalisés, les modèles de
            message et d’e-mail, les automatisations, les statuts et les textes
            des documents. Il ne contient pas l’identité de la société, son
            compte en banque, la tarification, les niveaux de relance, les
            listes de référence ni vos clients et devis. Un aperçu s’affiche
            avant toute écriture.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={exportConfig} loading={cfgBusy}>
              <Download className="h-4 w-4" /> Exporter la configuration
            </Button>
            <input
              ref={cfgFileRef} type="file" accept="application/json,.json"
              className="hidden"
              onChange={(e) => importConfig(e.target.files?.[0])}
            />
            <Button
              variant="outline"
              onClick={() => cfgFileRef.current?.click()}
              loading={cfgBusy}
            >
              <Upload className="h-4 w-4" /> Importer un fichier
            </Button>
            <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={cfgOverwrite}
                     onChange={(e) => changerEcrasement(e.target.checked)} />
              Écraser l’existant
            </label>
          </div>
          {cfgPending && (
            <ApercuImport pending={cfgPending} busy={cfgBusy}
              onImporter={confirmerImport} onAbandonner={() => setCfgPending(null)} />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
