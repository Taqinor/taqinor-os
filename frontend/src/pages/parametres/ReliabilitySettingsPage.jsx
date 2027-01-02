// NTOBS21 — Paramètres → Fiabilité → Réglages : préférences de notification
// et d'affichage de la société (`core.ReliabilitySettings`, singleton GET/PATCH
// `/core/fiabilite/reglages/`). Lecture `fiabilite_voir`, écriture
// `fiabilite_administration` (Directeur/Administrateur toujours) — un refus
// d'écriture s'affiche comme tel, sans casser l'écran.
import { useHasPermission, useIsAdmin } from '../../hooks/useHasPermission'
import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import parametresApi from '../../api/parametresApi'
import { Card, CardContent, Input, Switch } from '../../ui'
import { toast } from '../../ui/confirm'
import { frErrDetail as frErr } from '../../lib/frErr'
import { PageChargement, PageReglages } from './EtatsSection'
import { useFormulaireReglage } from './useFormulaireReglage'
import { ChampsReglage, BarreReglage } from './FormulaireReglage'
import { Field } from './peComponents'
import useFormulaireReglages from './useFormulaireReglages'
import { LectureEchouee } from './SectionEnregistrement'

const DEFAUTS = {
  notifier_maintenance_email: true,
  notifier_quota_email: true,
  notifier_incident_region: '',
  afficher_badge_sla_dashboard: true,
}

const INTERRUPTEURS = [
  {
    cle: 'notifier_maintenance_email',
    titre: 'Prévenir des fenêtres de maintenance',
    aide: 'Annonce 24 h puis 1 h avant chaque maintenance planifiée.',
  },
  {
    cle: 'notifier_quota_email',
    titre: 'Prévenir des quotas',
    aide: "Alerte quand une ressource atteint 80 % puis 100 % de sa limite.",
  },
  {
    cle: 'afficher_badge_sla_dashboard',
    titre: 'Afficher le badge SLA sur le tableau de bord',
    aide: 'Carte « Disponibilité ce mois-ci » du tableau de bord.',
  },
]

const NOMS = {
  ...Object.fromEntries(INTERRUPTEURS.map(({ cle, titre }) => [cle, titre])),
  notifier_incident_region: 'Région suivie',
}

function depuisServeur(data) {
  const d = data ?? {}
  return {
    notifier_maintenance_email: d.notifier_maintenance_email ?? true,
    notifier_quota_email: d.notifier_quota_email ?? true,
    notifier_incident_region: d.notifier_incident_region ?? '',
    afficher_badge_sla_dashboard: d.afficher_badge_sla_dashboard ?? true,
  }
}

export default function ReliabilitySettingsPage() {
  const {
    form, setForm, loading, setLoading, setField,
  } = useFormulaireReglages(DEFAUTS)
  const formulaire = useFormulaireReglage(form, {
    lire: () => parametresApi.getReliabilitySettings().then((r) => depuisServeur(r.data)),
    poser: setForm,
    noms: NOMS,
  })
  const { recaler } = formulaire
  // TP-42 — droit d'écriture du serveur (`core.maintenance_windows.FiabilitePermission`).
  const estAdmin = useIsAdmin()
  const direction = useHasPermission(null, ['Directeur', 'Administrateur'])
  const administre = useHasPermission('fiabilite_administration')
  const peutAdministrer = estAdmin || direction || administre
  // AERR56 — lecture rejetée : jamais de formulaire par défaut enregistrable.
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setLectureEchouee(false); setLoading(true); setEssai((n) => n + 1) }

  useEffect(() => {
    let active = true
    parametresApi.getReliabilitySettings()
      .then((r) => { if (active) { setForm(depuisServeur(r.data)); recaler() } })
      .catch((err) => {
        if (active) setLectureEchouee(true)
        toast.error(frErr(err, 'Chargement des réglages de fiabilité impossible.'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [setForm, setLoading, recaler, essai])

  const enregistrer = () => {
    if (lectureEchouee || !formulaire.modifie) return
    formulaire.enregistrer((changes) => parametresApi.saveReliabilitySettings(changes)
      .then((r) => {
        setForm((f) => depuisServeur({ ...f, ...r.data }))
        toast.success('Réglages de fiabilité enregistrés.')
      })
      .catch((e) => {
        toast.error(frErr(e, "L'enregistrement a échoué."))
        throw e
      }))
  }

  if (loading) return <PageChargement />

  return (
    <PageReglages titre="Réglages fiabilité"
      sousTitre="Ce que votre société reçoit et affiche au sujet de la disponibilité du service.">
      {lectureEchouee ? <LectureEchouee onRetry={reessayer} /> : (
      <form noValidate className="flex flex-col gap-4"
        onSubmit={(e) => { e.preventDefault(); enregistrer() }}>
        <fieldset disabled={!peutAdministrer} className="contents">
        <ChampsReglage formulaire={formulaire}>
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <BellRing className="size-4 text-muted-foreground" aria-hidden="true" />
              Notifications et affichage
            </h2>
            {INTERRUPTEURS.map(({ cle, titre, aide }) => (
              <Field key={cle} champ={cle}>
              <div className="flex items-center justify-between gap-3 rounded-md border p-3">
                <div>
                  <p className="text-sm font-medium">{titre}</p>
                  <p className="text-xs text-muted-foreground">{aide}</p>
                </div>
                <Switch
                  id={`fiab-${cle}`}
                  checked={form[cle]}
                  onCheckedChange={(v) => setField(cle, v)}
                  aria-label={titre}
                />
              </div>
              </Field>
            ))}
            <div className="max-w-sm">
              <Field label="Région suivie pour les maintenances" htmlFor="fiab-region"
                champ="notifier_incident_region">
              <Input
                id="fiab-region"
                value={form.notifier_incident_region}
                maxLength={100}
                placeholder="Vide = toutes les régions"
                onChange={(e) => setField('notifier_incident_region', e.target.value)}
              />
              </Field>
              <p className="mt-1 text-xs text-muted-foreground">
                Renseignée, seules les maintenances de cette région (ou sans région) sont annoncées.
              </p>
            </div>
          </CardContent>
        </Card>
        </ChampsReglage>
        </fieldset>
        <BarreReglage formulaire={formulaire} save={enregistrer}
          lectureSeule={!peutAdministrer} />
      </form>
      )}
    </PageReglages>
  )
}
