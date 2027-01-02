// NTUX27 — Réglages UX du module par tenant : écran /parametres/ux
// (lecture : palier responsable ; écriture : `parametres_modifier`, D-ADRG-5 —
// backend `apps.uxviews.UxParametres` déjà complet, singleton par société).
import { useEffect, useState } from 'react'
import { Settings2 } from 'lucide-react'
import api from '../../api/axios'
import rolesApi from '../../api/rolesApi'
import {
  Card, CardContent, Input, Label, MultiSelect, Switch,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { PageChargement, PageReglages, FormulaireReglages } from './EtatsSection'
import toutesLesPages from './toutesLesPages'
import useBrouillonGarde from './useBrouillonGarde'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { LectureEchouee } from './SectionEnregistrement'
import { useResultatEnregistrement } from './enregistrement'

const emptyForm = {
  duree_hover_peek_ms: 400,
  duree_undo_toast_s: 10,
  permettre_vues_partagees_equipe: true,
  roles_autorises_definir_defaut: [],
  max_vues_par_utilisateur: 50,
  max_favoris_par_utilisateur: 30,
}

export default function UxParametresPage() {
  const [form, setForm] = useState(emptyForm)
  const { resultat, reussir, refuser } = useResultatEnregistrement(form)
  const recaler = useBrouillonGarde(form) // TP-08
  const peutModifier = useCanModifierParametres()
  const [roleOptions, setRoleOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // AERR56 — lecture (réglages OU rôles) rejetée : formulaire jamais proposé.
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setLectureEchouee(false); setLoading(true); setEssai((n) => n + 1) }

  useEffect(() => {
    let active = true
    Promise.all([api.get('/uxviews/parametres/'), toutesLesPages((params) => rolesApi.getRoles(params))])
      .then(([paramRes, roles]) => {
        if (!active) return
        const data = paramRes.data ?? {}
        setForm({
          duree_hover_peek_ms: data.duree_hover_peek_ms ?? 400,
          duree_undo_toast_s: data.duree_undo_toast_s ?? 10,
          permettre_vues_partagees_equipe: data.permettre_vues_partagees_equipe ?? true,
          roles_autorises_definir_defaut: data.roles_autorises_definir_defaut ?? [],
          max_vues_par_utilisateur: data.max_vues_par_utilisateur ?? 50,
          max_favoris_par_utilisateur: data.max_favoris_par_utilisateur ?? 30,
        })
        recaler()
        setRoleOptions(roles.map((r) => ({ value: r.id, label: r.nom })))
      })
      .catch(() => {
        if (active) setLectureEchouee(true)
        toast.error('Chargement des réglages UX impossible.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [recaler, essai])

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = (e) => {
    e.preventDefault()
    if (lectureEchouee) return
    setSaving(true)
    api.patch('/uxviews/parametres/', form)
      .then((r) => {
        const data = r.data ?? {}
        setForm((f) => ({ ...f, ...data }))
        recaler()
        reussir()
        toast.success('Réglages UX enregistrés.')
      })
      .catch(refuser)
      .finally(() => setSaving(false))
  }

  if (loading) return <PageChargement />

  return (
    <PageReglages titre="Réglages UX"
      sousTitre={
        <>
          Réglages transverses de l'expérience power-user (vues sauvegardées,
          favoris, édition en masse) pour votre société.
        </>
      }>

      {lectureEchouee ? <LectureEchouee onRetry={reessayer} /> : (
      <FormulaireReglages onSubmit={submit} saving={saving} resultat={resultat}
        lectureSeule={!peutModifier}>
        <fieldset disabled={!peutModifier} className="contents">
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Settings2 className="size-4 text-muted-foreground" aria-hidden="true" />
              Vues sauvegardées
            </h2>

            <div className="flex items-center justify-between gap-3 rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">Autoriser les vues partagées d'équipe</p>
                <p className="text-xs text-muted-foreground">
                  Désactiver empêche tout nouveau partage à l'équipe ; les vues
                  déjà partagées restent visibles, repassées en lecture seule.
                </p>
              </div>
              <Switch
                id="ux-partage-equipe"
                checked={form.permettre_vues_partagees_equipe}
                onCheckedChange={(v) => setField('permettre_vues_partagees_equipe', v)}
                aria-label="Autoriser les vues partagées d'équipe"
              />
            </div>

            <div>
              <Label htmlFor="ux-roles-defaut">Rôles autorisés à définir une vue par défaut</Label>
              <MultiSelect
                id="ux-roles-defaut"
                options={roleOptions}
                value={form.roles_autorises_definir_defaut}
                onChange={(vals) => setField('roles_autorises_definir_defaut', vals)}
                placeholder="Tous (Directeur/Admin) si aucun rôle choisi"
              />
            </div>

            <div className="max-w-xs">
              <Label htmlFor="ux-max-vues">Nombre maximum de vues personnelles par utilisateur</Label>
              <Input
                id="ux-max-vues" type="number" step="1" noValidate
                value={form.max_vues_par_utilisateur}
                onChange={(e) => setField('max_vues_par_utilisateur', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">Favoris</h2>
            <div className="max-w-xs">
              <Label htmlFor="ux-max-favoris">Nombre maximum de favoris par utilisateur</Label>
              <Input
                id="ux-max-favoris" type="number" step="1" noValidate
                value={form.max_favoris_par_utilisateur}
                onChange={(e) => setField('max_favoris_par_utilisateur', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">Interactions</h2>
            <div className="max-w-xs">
              <Label htmlFor="ux-hover">Délai avant aperçu au survol (ms)</Label>
              <Input
                id="ux-hover" type="number" step="10" noValidate
                value={form.duree_hover_peek_ms}
                onChange={(e) => setField('duree_hover_peek_ms', e.target.value)}
              />
            </div>
            <div className="max-w-xs">
              <Label htmlFor="ux-undo">Durée du bandeau « annuler » (s)</Label>
              <Input
                id="ux-undo" type="number" step="1" noValidate
                value={form.duree_undo_toast_s}
                onChange={(e) => setField('duree_undo_toast_s', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        </fieldset>
      </FormulaireReglages>
      )}
    </PageReglages>
  )
}
