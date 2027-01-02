// Onglet « Supervision » de la page Paramètres (N52).
// Règle la détection de SOUS-PERFORMANCE par société : seuil (% sous l'attendu)
// et bascule d'auto-création d'un ticket SAV. Section autonome (comme Statuts) :
// elle charge son propre réglage et s'enregistre via monitoringApi. Défauts =
// comportement d'aujourd'hui (bascule DÉSACTIVÉE : rien n'est créé tant qu'on
// ne l'active pas).
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import monitoringApi from '../../api/monitoringApi'
import { Card, CardContent, Input, Button, Spinner, Switch } from '../../ui'
import { Field, SectionTitle } from './peComponents'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useFormulaireReglage } from './useFormulaireReglage'
import { BarreReglage, ChampsReglage } from './FormulaireReglage'

const NOMS = {
  underperf_threshold_pct: 'Seuil de sous-performance (%)',
  auto_create_ticket: 'Ticket SAV automatique',
}
const depuisServeur = (d) => ({
  underperf_threshold_pct: d?.underperf_threshold_pct ?? '20',
  auto_create_ticket: !!d?.auto_create_ticket,
})
const lire = () => monitoringApi.getSettings().then(r => depuisServeur(r.data))

export default function MonitoringSection() {
  // ADRG46 (D-ADRG-5) — réglage de toute la société : écriture sous
  // `parametres_modifier` (garde serveur MonitoringSettingsViewSet).
  const peutModifier = useCanModifierParametres()
  const [settings, setSettings] = useState(null) // null = chargement
  // ERR62 — distinguer « serveur indisponible » des valeurs par défaut : un
  // échec de chargement affiche un état d'erreur + Réessayer au lieu de faire
  // passer les défauts pour les réglages réels.
  const [loadError, setLoadError] = useState(false)
  const formulaire = useFormulaireReglage(settings, { lire, poser: setSettings, noms: NOMS })
  const { recaler } = formulaire

  const load = useCallback(() => lire()
    .then((d) => { setSettings(d); setLoadError(false); recaler() })
    .catch(() => setLoadError(true)), [recaler])
  useEffect(() => { load() }, [load])

  const save = () => formulaire.enregistrer(changes => monitoringApi.saveSettings(changes)
    .then(r => setSettings(depuisServeur({ ...settings, ...r.data }))))

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-2 py-6">
        <p className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          Réglages de supervision indisponibles (serveur ?).
        </p>
        <Button type="button" size="sm" variant="outline" onClick={load}>Réessayer</Button>
      </div>
    )
  }

  if (settings === null) {
    return <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner /> Chargement…</p>
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5">
        <SectionTitle
          icon={<><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></>}
          label="Supervision de la production"
        />
        <p className="text-xs text-muted-foreground">
          Quand des relevés existent pour un système, sa production est comparée à
          l’attendu. Sous le seuil ci-dessous, le système est signalé en
          sous-performance. Activez l’auto-ticket pour créer automatiquement un
          ticket SAV (sans doublon par drapeau ouvert).
        </p>

        <ChampsReglage formulaire={formulaire}>
        <fieldset disabled={!peutModifier} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <div className="max-w-xs">
          <Field label="Seuil de sous-performance (%)" htmlFor="underperf-threshold" champ="underperf_threshold_pct"
            aide="Pourcentage SOUS l’attendu déclenchant le signalement (défaut 20 %).">
            <Input id="underperf-threshold" type="number" step="any"
              value={settings.underperf_threshold_pct}
              onChange={(e) => setSettings((s) => ({ ...s, underperf_threshold_pct: e.target.value }))} />
          </Field>
        </div>

        <Field champ="auto_create_ticket">
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={settings.auto_create_ticket}
              onCheckedChange={(v) => setSettings((s) => ({ ...s, auto_create_ticket: v }))}
            />
            Créer automatiquement un ticket SAV en cas de sous-performance
          </label>
        </Field>
        </fieldset>
        </ChampsReglage>

        {peutModifier ? <BarreReglage formulaire={formulaire} save={save} /> : (
          <p data-testid="supervision-lecture-seule" className="text-xs text-muted-foreground">
            Lecture seule — le droit « Modifier » des paramètres est requis pour enregistrer.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
