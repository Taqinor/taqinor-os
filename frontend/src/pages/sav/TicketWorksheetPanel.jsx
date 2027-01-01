import { useCallback, useEffect, useState } from 'react'
import {
  Badge, Button, Checkbox, Input, Label, Spinner,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import savApi from '../../api/savApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { AvisMontantReserve } from './SavCommun'
import PointEntretien from '../../components/sav/PointEntretien'
import { ETATS_POINT } from '../../components/sav/etatsPoint'
import { formatDate } from '../../lib/format'

/* ============================================================================
   WIR119 — Panneau de saisie de la feuille de maintenance (worksheet) sur le
   ticket (ZMFG6). Le technicien REMPLIT des champs typés (texte/nombre/case/
   mesure) définis par un modèle. Gaté société par
   `SavSlaSettings.worksheets_maintenance_actifs` (le GET renvoie 404 tant que
   la fonctionnalité n'est pas activée) : dans ce cas le panneau affiche une
   note d'activation au lieu d'un formulaire. Les modèles se gèrent en
   Paramètres SAV (onglet « Feuilles de maintenance »).
   ========================================================================== */

// Rend un champ typé selon sa définition de modèle.
// APX31 — ce panneau sortait du kit : `form-label`/`form-control` et une
// `<input type="checkbox">` NATIVE, là où tous ses voisins (checklist, détail
// ticket, feuille de route) utilisent `Label`/`Input`/`Checkbox`. Résultat :
// des hauteurs, des focus et des cases différents sur le MÊME écran. Il rejoint
// le kit — même comportement, même apparence que le reste du ticket.
function ChampInput({ champ, value, onChange, disabled, feuille }) {
  const id = `ws-${champ.cle}`
  const texteLabel = `${champ.libelle || champ.cle}${champ.requis ? ' *' : ''}`
    + (champ.type === 'mesure' && champ.unite ? ` (${champ.unite})` : '')
  if (champ.type === 'case') {
    return (
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          disabled={disabled}
          checked={value === true || value === 'true'}
          onCheckedChange={(v) => onChange(v === true)}
        />
        <Label htmlFor={id}>{texteLabel}</Label>
      </div>
    )
  }
  const type = (champ.type === 'nombre' || champ.type === 'mesure') ? 'number' : 'text'
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{texteLabel}</Label>
      <Input
        id={id}
        type={type}
        step={type === 'number' ? 'any' : undefined}
        disabled={disabled}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
      <AvisMontantReserve reponse={feuille} champ={champ.cle} />
    </div>
  )
}

// D6 / XS-F19 — la même ligne à la dernière feuille complétée du même chantier
// et du même modèle, avec SA date (rien quand il n'y avait rien).
function Avant({ champ, precedente }) {
  const v = precedente?.valeurs?.[champ.cle]
  let texte = ''
  if (champ.type === 'point') {
    const etat = ETATS_POINT.find(([cle]) => cle === v?.etat)?.[1]
    if (etat) texte = [etat, v.mesure].filter((x) => x !== undefined && x !== '').join(', ')
  } else if (champ.type === 'mesure' && v !== undefined && v !== null && v !== '') {
    texte = champ.unite ? `${v} ${champ.unite}` : String(v)
  }
  if (!texte) return null
  return (
    <p className="text-xs text-muted-foreground">
      Le {formatDate(precedente.complete_le)} : {texte}
    </p>
  )
}

export default function TicketWorksheetPanel({ ticketId }) {
  const [worksheet, setWorksheet] = useState(null)
  const [modeles, setModeles] = useState([])
  const [loading, setLoading] = useState(true)
  const [featureOff, setFeatureOff] = useState(false)
  const [error, setError] = useState(null)
  const [modeleId, setModeleId] = useState('')
  const [valeurs, setValeurs] = useState({})
  const [busy, setBusy] = useState(false)

  const loadModeles = useCallback(() => {
    // savApi.getWorksheetModeles peut être absent (mocks partiels préexistants
    // dans d'autres tests) : dégrade silencieusement plutôt que de planter.
    if (!savApi.getWorksheetModeles) { setModeles([]); return }
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      savApi.getWorksheetModeles({ page, page_size: pageSize }).then((r) => r.data))
      .then((rows) => setModeles((Array.isArray(rows) ? rows : (rows?.results ?? [])).filter((m) => m.actif)))
      .catch(() => setModeles([]))
  }, [])

  const load = useCallback(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    // savApi.getTicketWorksheet peut être absent (idem) : dégrade sur un
    // panneau « pas encore de feuille » plutôt que de planter.
    if (!savApi.getTicketWorksheet) {
      setWorksheet(null)
      setLoading(false)
      return () => { cancelled = true }
    }
    // ERR-QAH-SAV-WORKSHEET-PROBE-404 — on lit d'abord le drapeau société
    // (`worksheets_maintenance_actifs`) : OFF → aucune requête worksheet (donc
    // plus de 404 + erreur console à chaque ouverture de ticket). Si les
    // réglages sont illisibles/absents, on retombe sur le comportement d'origine.
    const settings = savApi.getSlaSettings
      ? savApi.getSlaSettings().catch(() => null)
      : Promise.resolve(null)
    settings
      .then((s) => (s?.data?.worksheets_maintenance_actifs === false
        ? { off: true }
        : savApi.getTicketWorksheet(ticketId)))
      .then((r) => {
        if (cancelled) return
        if (r.off) { setFeatureOff(true); return }
        setWorksheet(r.data)
        setValeurs(r.data?.valeurs ?? {})
        loadModeles()
      })
      .catch((err) => {
        if (cancelled) return
        const status = err?.response?.status
        const detail = err?.response?.data?.detail || ''
        if (status === 409 && /activ/i.test(detail)) { // ENF50 : fonction éteinte = 409
          setFeatureOff(true)
        } else if (status === 404) {
          setWorksheet(null)
          loadModeles()
        } else {
          setError(detail || 'Chargement impossible.')
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [ticketId, loadModeles])

  // ENF28 — chargement au montage différé d'une microtâche (aucun setState
  // synchrone dans l'effet) ; le nettoyage annule toujours la lecture en cours.
  useEffect(() => {
    let actif = true
    let annuler = null
    Promise.resolve().then(() => { if (actif) annuler = load() })
    return () => {
      actif = false
      if (annuler) annuler()
    }
  }, [load])

  const modeleCourant = worksheet
    ? modeles.find((m) => m.id === worksheet.modele)
    : null
  const champs = modeleCourant?.champs ?? []

  const creer = async () => {
    if (!modeleId) { setError('Choisissez un modèle.'); return }
    setBusy(true); setError(null)
    try {
      await savApi.creerTicketWorksheet(ticketId, Number(modeleId))
      load()
    } catch (err) {
      setError(err?.response?.data?.detail || 'Création impossible.')
    } finally { setBusy(false) }
  }

  // Seules les valeurs changées partent (le serveur les fusionne à la feuille) : un
  // texte du bureau servi masqué et renvoyé tel quel faisait refuser toute la feuille.
  const envoyer = async (complement = {}) => {
    const servies = worksheet.valeurs ?? {}
    const changees = Object.fromEntries(Object.entries(valeurs).filter(([k, v]) => v !== servies[k]))
    const r = await savApi.updateTicketWorksheet(ticketId, { valeurs: changees, ...complement })
    setWorksheet(r.data)
    setValeurs(r.data?.valeurs ?? valeurs)
  }

  const enregistrer = async () => {
    setBusy(true); setError(null)
    try {
      await envoyer()
    } catch (err) {
      setError(err?.response?.data?.detail || 'Enregistrement impossible.')
    } finally { setBusy(false) }
  }

  const marquerComplete = async () => {
    setBusy(true); setError(null)
    try {
      // Enregistre d'abord les valeurs saisies, puis marque complétée.
      await envoyer({ complete: true })
    } catch (err) {
      setError(err?.response?.data?.detail || 'Complétion impossible.')
    } finally { setBusy(false) }
  }

  if (loading) return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner className="size-4 text-primary" /> Chargement…
    </p>
  )
  if (featureOff) return (
    <p className="text-sm text-muted-foreground">
      Les feuilles de maintenance ne sont pas activées. Un directeur peut les
      activer dans Paramètres SAV → SLA / Automatisation.
    </p>
  )

  // Pas encore de feuille : proposer la création depuis un modèle.
  if (!worksheet) {
    return (
      <div className="flex flex-col gap-2">
        {modeles.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun modèle de feuille de maintenance. Créez-en un dans Paramètres SAV.
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            {/* APX31 — le sélecteur rejoint lui aussi le kit (Label + Select),
                comme celui de TicketChecklistPanel juste à côté. */}
            <div className="flex flex-col gap-1">
              <Label htmlFor="ws-modele">Modèle</Label>
              <Select value={modeleId} onValueChange={setModeleId}>
                <SelectTrigger id="ws-modele" className="min-w-[12rem]">
                  <SelectValue placeholder="— Choisir —" />
                </SelectTrigger>
                <SelectContent>
                  {modeles.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.nom}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" loading={busy} disabled={busy} onClick={creer}>
              Créer la feuille
            </Button>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    )
  }

  const manquants = worksheet.champs_requis_manquants ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{worksheet.modele_nom}</span>
        {worksheet.complete
          ? <Badge tone="success">Complétée</Badge>
          : <Badge tone="warning">En cours</Badge>}
      </div>

      <div className="flex flex-col gap-3">
        {champs.map((champ) => (
          <div key={champ.cle} className="flex flex-col gap-1">
            {champ.type === 'point' ? (
              <PointEntretien champ={champ} ticketId={ticketId}
                value={valeurs[champ.cle]}
                disabled={busy || worksheet.complete}
                feuille={worksheet}
                onChange={(maj) => setValeurs((prev) => ({ ...prev, [champ.cle]: maj(prev[champ.cle]) }))} />
            ) : (
              <ChampInput champ={champ}
                value={valeurs[champ.cle]}
                disabled={busy || worksheet.complete}
                feuille={worksheet}
                onChange={(v) => setValeurs((prev) => ({ ...prev, [champ.cle]: v }))} />
            )}
            <Avant champ={champ} precedente={worksheet.precedente} />
          </div>
        ))}
        {champs.length === 0 && (
          <p className="text-sm text-muted-foreground">Ce modèle n'a aucun champ défini.</p>
        )}
      </div>

      {!worksheet.complete && manquants.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Champs requis restants : {manquants.join(', ')}
        </p>
      )}
      <AvisMontantReserve reponse={worksheet} champ="valeurs" />
      {error && <p className="form-error" role="alert">{error}</p>}

      {!worksheet.complete && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" loading={busy} disabled={busy} onClick={enregistrer}>
            Enregistrer
          </Button>
          <Button type="button" loading={busy} disabled={busy} onClick={marquerComplete}>
            {champs.some((c) => c.type === 'point') ? 'Terminer la visite' : 'Marquer complétée'}
          </Button>
        </div>
      )}
    </div>
  )
}
