// NTUX27 — Réglages UX du module par tenant : écran /parametres/ux
// (lecture : palier responsable ; écriture : `parametres_modifier`, D-ADRG-5 —
// backend `apps.uxviews.UxParametres` déjà complet, singleton par société).
import { useEffect, useState } from 'react'
import { Settings2 } from 'lucide-react'
import api from '../../api/axios'
import rolesApi from '../../api/rolesApi'
import {
  Card, CardContent, Input, MultiSelect, Switch,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { PageChargement, PageReglages } from './EtatsSection'
import { useFormulaireReglage } from './useFormulaireReglage'
import { ChampsReglage, BarreReglage } from './FormulaireReglage'
import { Field } from './peComponents'
import { frErrDetail } from '../../lib/frErr'
import toutesLesPages from './toutesLesPages'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { LectureEchouee } from './SectionEnregistrement'

const emptyForm = {
  duree_hover_peek_ms: 400,
  duree_undo_toast_s: 10,
  permettre_vues_partagees_equipe: true,
  roles_autorises_definir_defaut: [],
  max_vues_par_utilisateur: 50,
  max_favoris_par_utilisateur: 30,
}

const NOMS = {
  duree_hover_peek_ms: 'Délai avant aperçu (ms)',
  duree_undo_toast_s: 'Durée du bandeau « annuler » (s)',
  permettre_vues_partagees_equipe: 'Vues partagées d’équipe',
  roles_autorises_definir_defaut: 'Rôles autorisés',
  max_vues_par_utilisateur: 'Maximum de vues',
  max_favoris_par_utilisateur: 'Maximum de favoris',
}

// Rôles triés : le même choix coché dans un autre ordre n'est pas un changement.
const triRoles = (ids) => [...ids].sort((a, b) => a - b)

function depuisServeur(data) {
  const d = Object.fromEntries(Object.entries(emptyForm)
    .map(([cle, defaut]) => [cle, data?.[cle] ?? defaut]))
  return { ...d, roles_autorises_definir_defaut: triRoles(d.roles_autorises_definir_defaut) }
}

const lire = () => api.get('/uxviews/parametres/').then((r) => depuisServeur(r.data))

export default function UxParametresPage() {
  const [form, setForm] = useState(emptyForm)
  const formulaire = useFormulaireReglage(form, { lire, poser: setForm, noms: NOMS })
  const { recaler } = formulaire // TP-08
  const peutModifier = useCanModifierParametres()
  const [roleOptions, setRoleOptions] = useState([])
  const [loading, setLoading] = useState(true)
  // AERR56 — lecture (réglages OU rôles) rejetée : formulaire jamais proposé.
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setLectureEchouee(false); setLoading(true); setEssai((n) => n + 1) }

  useEffect(() => {
    let active = true
    Promise.all([api.get('/uxviews/parametres/'), toutesLesPages((params) => rolesApi.getRoles(params))])
      .then(([paramRes, roles]) => {
        if (!active) return
        setForm(depuisServeur(paramRes.data))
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

  const enregistrer = () => {
    if (lectureEchouee || !formulaire.modifie) return
    formulaire.enregistrer((changes) => api.patch('/uxviews/parametres/', changes)
      .then((r) => {
        setForm((f) => depuisServeur({ ...f, ...r.data }))
        toast.success('Réglages UX enregistrés.')
      })
      .catch((e) => {
        toast.error(frErrDetail(e, "L'enregistrement a échoué."))
        throw e
      }))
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
      <form noValidate className="flex flex-col gap-4"
        onSubmit={(e) => { e.preventDefault(); enregistrer() }}>
        <fieldset disabled={!peutModifier} className="contents">
        <ChampsReglage formulaire={formulaire}>
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Settings2 className="size-4 text-muted-foreground" aria-hidden="true" />
              Vues sauvegardées
            </h2>

            <Field champ="permettre_vues_partagees_equipe">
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
            </Field>

            <Field label="Rôles autorisés à définir une vue par défaut" htmlFor="ux-roles-defaut"
              champ="roles_autorises_definir_defaut">
              <MultiSelect
                id="ux-roles-defaut"
                options={roleOptions}
                value={form.roles_autorises_definir_defaut}
                onChange={(vals) => setField('roles_autorises_definir_defaut', triRoles(vals))}
                placeholder="Tous (Directeur/Admin) si aucun rôle choisi"
              />
            </Field>

            <div className="max-w-xs">
              <Field label="Nombre maximum de vues personnelles par utilisateur" htmlFor="ux-max-vues" champ="max_vues_par_utilisateur">
              <Input
                id="ux-max-vues" type="number" step="1" noValidate
                value={form.max_vues_par_utilisateur}
                onChange={(e) => setField('max_vues_par_utilisateur', e.target.value)}
              />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">Favoris</h2>
            <div className="max-w-xs">
              <Field label="Nombre maximum de favoris par utilisateur" htmlFor="ux-max-favoris" champ="max_favoris_par_utilisateur">
              <Input
                id="ux-max-favoris" type="number" step="1" noValidate
                value={form.max_favoris_par_utilisateur}
                onChange={(e) => setField('max_favoris_par_utilisateur', e.target.value)}
              />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">Interactions</h2>
            <div className="max-w-xs">
              <Field label="Délai avant aperçu au survol (ms)" htmlFor="ux-hover" champ="duree_hover_peek_ms">
              <Input
                id="ux-hover" type="number" step="10" noValidate
                value={form.duree_hover_peek_ms}
                onChange={(e) => setField('duree_hover_peek_ms', e.target.value)}
              />
              </Field>
            </div>
            <div className="max-w-xs">
              <Field label="Durée du bandeau « annuler » (s)" htmlFor="ux-undo" champ="duree_undo_toast_s">
              <Input
                id="ux-undo" type="number" step="1" noValidate
                value={form.duree_undo_toast_s}
                onChange={(e) => setField('duree_undo_toast_s', e.target.value)}
              />
              </Field>
            </div>
          </CardContent>
        </Card>

        </ChampsReglage>
        </fieldset>
        <BarreReglage formulaire={formulaire} save={enregistrer}
          lectureSeule={!peutModifier} />
      </form>
      )}
    </PageReglages>
  )
}
