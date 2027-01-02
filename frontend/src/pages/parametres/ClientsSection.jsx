// Onglet « Clients » de la page Paramètres.
// L791 — remplace l'ancien texte placeholder « apparaîtront ici » par une vraie
// gestion des champs personnalisés des fiches clients (module « client »).
// Manager autonome bâti sur le même customFieldsApi que la carte « Avancé » :
// lister / ajouter / activer-désactiver / supprimer les champs du module client.
// Le ré-ordonnancement et l'édition fine restent dans l'onglet Avancé (évite de
// dupliquer l'éditeur complet) — un repère le rappelle.
import { useEffect, useState } from 'react'
import EchecLecture from './EchecLecture'
import { Plus, Trash2 } from 'lucide-react'
import { toast, useConfirmDialog } from '../../ui/confirm'
import customFieldsApi from '../../api/customFieldsApi'
import toutesLesPages from './toutesLesPages'
import api from '../../api/axios'
import {
  Card, CardContent, Input, Button, IconButton, Badge, Switch, Checkbox,
  EmptyState, Spinner,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { SectionTitle, SelectTypeChamp, ErreurChamp } from './peComponents'
import useBrouillonGarde from './useBrouillonGarde'
import useRefusCreation from './useRefusCreation'
import { ErreursChamps } from './valeursAvant'
import { BoutonSupprimerLigne } from './EtatsSection'
import useDroitsReglages from './useDroitsReglages'
import { PhraseLectureSeule } from './SectionEnregistrement'
import { slugifyCode, erreurServeurLisible } from '../../lib/champsPerso'

const TYPE_LABELS = {
  text: 'Texte', number: 'Nombre', date: 'Date',
  choice: 'Choix', boolean: 'Oui/Non',
}

const blankDraft = () => ({
  libelle: '', type: 'text', options: '', obligatoire: false,
  visible_liste: false,
})

export default function ClientsSection() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  // TP-42 — les champs personnalisés s'écrivent par l'administrateur seul.
  const { admin } = useDroitsReglages()
  const [defs, setDefs] = useState([])
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState(blankDraft)
  useBrouillonGarde(draft, { depuisLeDepart: true })
  // Le code envoyé est tiré du libellé : son refus se lit sous le libellé.
  const refus = useRefusCreation()

  // `loading` démarre à true ; on ne (re)déclenche le spinner que sur les
  // rechargements explicites, jamais en synchrone dans l'effet (évite les
  // rendus en cascade signalés par react-hooks/set-state-in-effect).
  const load = () => {
    toutesLesPages((params) => api.get('/custom-fields/definitions/', { params }), { module: 'client' })
      .then(rows => { setDefs(rows ?? []); setEchec(null) })
      .catch((e) => setEchec(e || true))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const addCf = async () => {
    const libelle = draft.libelle.trim()
    if (!libelle) return
    setBusy(true)
    try {
      await customFieldsApi.saveDef(null, {
        module: 'client', code: slugifyCode(libelle), libelle, type: draft.type,
        obligatoire: draft.obligatoire, visible_liste: draft.visible_liste,
        options: draft.type === 'choice'
          ? draft.options.split(',').map(o => o.trim()).filter(Boolean) : null,
      })
      setDraft(blankDraft())
      refus.effacer()
      load()
    } catch (e) {
      const champs = ['libelle', 'code', ...(draft.type === 'choice' ? ['options'] : [])]
      if (!refus.noter(e, champs)) toast.error(erreurServeurLisible(e, 'Ajout impossible.'))
    }
    finally { setBusy(false) }
  }

  const toggleActif = async (d) => {
    try {
      await customFieldsApi.saveDef(d.id, { actif: !d.actif })
      load()
    } catch (e) { toast.error(erreurServeurLisible(e, 'Modification impossible.')) }
  }

  const delCf = async (d) => {
    if (!(await confirmerSuppression({ title: `Supprimer le champ « ${d.libelle} » ?` }))) return
    try { await customFieldsApi.deleteDef(d.id); load() }
    catch (e) { toast.error(erreurServeurLisible(e, 'Suppression impossible.')) }
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Champs personnalisés des fiches clients" icon={<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Ajoutez vos propres champs aux fiches clients (ICE, mentions légales
          B2B, segment commercial…). Ils apparaissent dans le formulaire client ;
          rien n'est perdu si vous désactivez ou retirez un champ. Le
          ré-ordonnancement et l'édition fine se font dans l'onglet
          <strong> Calculs, chantiers et champs</strong> (module « Clients »).
        </p>
        {!admin && <PhraseLectureSeule />}

        {loading ? (
          <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
            <Spinner className="size-4 text-primary" /> Chargement…
          </div>
        ) : echec ? (
          <EchecLecture erreur={echec} onRetry={load} />
        ) : defs.length === 0 ? (
          <div className="mb-2">
            <EmptyState
              title="Aucun champ client pour l'instant"
              description="Ajoutez un champ ci-dessous pour l'afficher sur les fiches clients." />
          </div>
        ) : (
          <div className="mb-2">
            {defs.map((d) => (
              <div key={d.id} role="group" aria-label={d.libelle}
                   className={`mb-1.5 flex items-center gap-1.5 ${d.actif ? '' : 'opacity-50'}`}>
                <span className="flex-1 text-sm text-foreground">
                  {d.libelle}{d.obligatoire ? ' *' : ''}
                </span>
                {d.visible_liste && <Badge tone="outline">Liste</Badge>}
                <span className="text-[11px] text-muted-foreground">
                  {TYPE_LABELS[d.type] ?? d.type}
                </span>
                <Switch checked={!!d.actif} onCheckedChange={() => toggleActif(d)}
                        disabled={!admin}
                        aria-label={d.actif ? 'Désactiver le champ' : 'Réactiver le champ'} />
                {admin && (
                  <BoutonSupprimerLigne size="md" label="Supprimer le champ"
                                        onClick={() => delCf(d)} />
                )}
              </div>
            ))}
          </div>
        )}

        {admin && !echec && (
          <ErreursChamps.Provider value={refus.refus}>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="min-w-[8.75rem] flex-[1_1_8.75rem]">
              <Input placeholder="Libellé du champ"
                     value={draft.libelle}
                     onChange={e => setDraft(c => ({ ...c, libelle: e.target.value }))}
                     onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCf() } }} />
              <ErreurChamp champ="libelle" />
              <ErreurChamp champ="code" />
            </div>
            <SelectTypeChamp value={draft.type}
                             onValueChange={v => setDraft(c => ({ ...c, type: v }))} />
            {draft.type === 'choice' && (
              <div className="min-w-[10rem] flex-[1_1_10rem]">
                <Input placeholder="Options (a, b, c)"
                       value={draft.options}
                       onChange={e => setDraft(c => ({ ...c, options: e.target.value }))} />
                <ErreurChamp champ="options" />
              </div>
            )}
            <label className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Checkbox checked={!!draft.obligatoire}
                        onCheckedChange={v => setDraft(c => ({ ...c, obligatoire: !!v }))} />
              Obligatoire
            </label>
            <label className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Checkbox checked={!!draft.visible_liste}
                        onCheckedChange={v => setDraft(c => ({ ...c, visible_liste: !!v }))} />
              Visible en liste
            </label>
            <Button type="button" loading={busy} disabled={busy || !draft.libelle.trim()}
                    onClick={addCf} aria-label="Ajouter le champ">
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          </div>
          </ErreursChamps.Provider>
        )}
      </CardContent>
    </Card>
  )
}
