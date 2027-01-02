// FG36/XSAL17 — Modèles de messages CRM (crm.MessageTemplate), distincts des
// modèles WhatsApp de relance/devis/facture (parametres.MessageTemplate, voir
// MessagesSection.jsx). Admin CRUD minimal : nom, langue, corps + aperçu.
// XSAL17 — {lien_rdv} : résolu UNIQUEMENT côté serveur (render/) quand un
// lead_id est fourni ; ici on documente juste le placeholder disponible.
import { useEffect, useState } from 'react'
import { Plus, Trash2, Archive, ArchiveRestore, Eye } from 'lucide-react'
import {
  Card, CardContent, Input, Textarea, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Button, IconButton,
} from '../../ui'
import { SectionTitle, Field, ChargementErreur, ErreurChamp } from './peComponents'
import crmApi from '../../api/crmApi'
import { useConfirmDialog } from '../../ui/confirm'
import toutesLesPages from './toutesLesPages'
import useDroitsReglages, { lectureSi } from './useDroitsReglages'
import useEchecsLecture from './useEchecsLecture'
import EchecLecture from './EchecLecture'
import { garderLeSens } from './sensLecture'
import useDirtyGuard from '../../ui/useDirtyGuard'
import { useEcritureSure } from './ecrituresConcurrentes'
import { ErreursChamps, erreursDeReponse } from './valeursAvant'
import { phraseNonEnregistre } from './enregistrement'

// Placeholders disponibles au rendu (render_template, apps/crm/views.py) :
// {prenom}/{ville}/{lien} toujours substituables ; {lien_rdv} (XSAL17) exige
// un lead_id au moment du rendu — sans lui, le placeholder disparaît (no-op).
const PLACEHOLDERS = ['{prenom}', '{ville}', '{lien}', '{lien_rdv}']

const LANGUES = [
  { value: 'fr', label: 'Français' },
  { value: 'darija', label: 'Darija' },
]
const NOMS = { nom: 'Nom', corps: 'Corps du message', langue: 'Langue', archived: 'Archivé' }
const lireModeles = () => toutesLesPages((params) => crmApi.getMessageTemplates(params))

export default function MessageTemplatesCrmSection() {
  // APAR41 — dialogue de confirmation MAISON (jamais window.confirm).
  const { confirmDelete: confirmerSuppression } = useConfirmDialog()
  const { litCrm } = useDroitsReglages()
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [newNom, setNewNom] = useState('')
  const [echecs, suivre] = useEchecsLecture()
  const verifier = useEcritureSure()
  const [saisies, setSaisies] = useState({}) // { 'id:champ': texte pas encore enregistré }
  const [refus, setRefus] = useState({}) // { id: { champs, phrase } }
  useDirtyGuard(newNom.trim() !== '' || Object.keys(saisies).length > 0)

  // Seul un texte qui diffère de ce qui est enregistré compte comme saisie en cours.
  const noter = (t, champ, valeur) => setSaisies((s) => {
    const reste = { ...s }
    delete reste[`${t.id}:${champ}`]
    return valeur === t[champ] ? reste : { ...reste, [`${t.id}:${champ}`]: valeur }
  })
  const oublier = (id, champs) => setSaisies((s) => Object.fromEntries(
    Object.entries(s).filter(([cle]) => !champs.some((c) => cle === `${id}:${c}`))))

  // Les relectures d'après écriture ne démontent pas la liste : un texte refusé
  // reste dans son champ.
  const load = () => {
    suivre('modeles', lectureSi(litCrm, lireModeles)
      .then((rows) => setTemplates(rows)))
      .finally(() => setLoading(false))
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps -- chargement initial, une fois
  useEffect(() => { load() }, [])

  const addTemplate = async () => {
    if (!newNom.trim()) return
    try {
      await crmApi.saveMessageTemplate(null, { nom: newNom.trim(), corps: '' })
      setNewNom('')
      setError(null)
      load()
    } catch (e) {
      setError(erreursDeReponse(e).nom ?? 'La création du modèle a échoué (nom déjà utilisé ?).')
    }
  }

  const patchTemplate = async (tpl, changes) => {
    setRefus((r) => ({ ...r, [tpl.id]: undefined }))
    try {
      const aEcrire = await verifier({
        lire: () => lireModeles().then((rows) => rows.find((x) => x.id === tpl.id)),
        lu: tpl, saisi: changes, noms: NOMS,
      })
      // Renoncer : le champ reprend la valeur enregistrée, relue ci-dessous.
      if (aEcrire && Object.keys(aEcrire).length) await crmApi.saveMessageTemplate(tpl.id, aEcrire)
      oublier(tpl.id, Object.keys(changes))
      load()
    } catch (e) {
      setRefus((r) => ({ ...r, [tpl.id]: { champs: erreursDeReponse(e), phrase: phraseNonEnregistre(e) } }))
    }
  }

  const archiveTemplate = (tpl) => patchTemplate(tpl, { archived: !tpl.archived })

  const delTemplate = async (tpl) => {
    if (!(await confirmerSuppression({ title: `Supprimer le modèle « ${tpl.nom} » ?` }))) return
    await crmApi.deleteMessageTemplate(tpl.id).catch(() => {})
    load()
  }

  // WIR229/XSAL17 — Aperçu RENDU SERVEUR (render_template) : les placeholders
  // ({prenom}/{ville}/{lien}/{lien_rdv}) sont résolus par le MÊME code que le
  // rendu réel, jamais recalculés côté écran — {lien_rdv} sans lead_id reste
  // vide (no-op documenté ci-dessus).
  const [apercu, setApercu] = useState({})
  const previewTemplate = async (tpl) => {
    setApercu((a) => ({ ...a, [tpl.id]: { loading: true } }))
    try {
      const res = await crmApi.renderMessageTemplate(tpl.id, {
        prenom: 'Jean', ville: 'Casablanca', lien: 'https://exemple.invalid',
      })
      setApercu((a) => ({ ...a, [tpl.id]: { texte: res.data.texte } }))
    } catch {
      setApercu((a) => ({ ...a, [tpl.id]: { erreur: "Aperçu indisponible." } }))
    }
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label="Modèles de messages CRM" icon={<><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.38 8.38 0 0 1-4-1L3 21l1-5.5a8.38 8.38 0 0 1-1-4A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5z"/></>}/>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Modèles réutilisables pour vos messages WhatsApp/SMS aux leads.
          Mots remplacés automatiquement à l’envoi :
          {' '}{PLACEHOLDERS.map((p) => <code key={p} className="mr-1">{p}</code>)}
          {' '}— <code>{'{lien_rdv}'}</code> insère un lien de réservation de
          visite propre au client (seulement si le message part de sa fiche).
        </p>

        <ChargementErreur loading={loading} />
        <EchecLecture erreur={echecs.modeles} onRetry={load} />
        {!loading && !echecs.modeles && templates.length === 0 && (
          <p className="mb-3 text-xs text-muted-foreground">Aucun modèle configuré.</p>
        )}

        {!loading && templates.map((t) => (
          <ErreursChamps.Provider key={t.id} value={refus[t.id]?.champs ?? null}>
          <div
               className={['mb-3 rounded-lg border border-border p-3', t.archived ? 'opacity-50' : ''].join(' ')}>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <Input key={t.nom} className="min-w-[10rem] flex-1" defaultValue={t.nom}
                     aria-label="Nom du modèle"
                     onChange={(e) => noter(t, 'nom', e.target.value)}
                     onBlur={(e) => {
                       if (e.target.value.trim() && e.target.value !== t.nom) {
                         patchTemplate(t, { nom: e.target.value.trim() })
                       } else oublier(t.id, ['nom'])
                     }} />
              <Select value={t.langue} onValueChange={(v) => patchTemplate(t, { langue: v })}>
                <SelectTrigger aria-label="Langue du modèle" className="w-[130px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LANGUES.map((l) => (
                    <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <IconButton size="md" variant="outline" label="Aperçu"
                          onClick={() => previewTemplate(t)}>
                <Eye className="size-4" aria-hidden="true" />
              </IconButton>
              <IconButton size="md" variant="outline"
                          label={t.archived ? 'Réactiver' : 'Archiver'}
                          onClick={() => archiveTemplate(t)}>
                {t.archived
                  ? <ArchiveRestore className="size-4" aria-hidden="true" />
                  : <Archive className="size-4" aria-hidden="true" />}
              </IconButton>
              <IconButton size="md" variant="outline" label="Supprimer le modèle"
                          className="text-destructive hover:text-destructive"
                          onClick={() => delTemplate(t)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </IconButton>
            </div>
            <ErreurChamp champ="nom" />
            <Field champ="corps" label="Corps du message" htmlFor={`mtc-corps-${t.id}`}>
              <Textarea key={t.corps} id={`mtc-corps-${t.id}`} className="min-h-[70px] resize-y"
                        defaultValue={t.corps}
                        onChange={(e) => noter(t, 'corps', e.target.value)}
                        onBlur={(e) => {
                          if (e.target.value !== t.corps) {
                            patchTemplate(t, { corps: e.target.value })
                          }
                        }} />
            </Field>
            {refus[t.id] && !refus[t.id].champs.nom && !refus[t.id].champs.corps && (
              <p role="alert" className="mt-1 text-xs text-destructive">{refus[t.id].phrase}</p>
            )}
            {apercu[t.id]?.loading && (
              <p className="mt-1.5 text-xs text-muted-foreground">Aperçu…</p>
            )}
            {apercu[t.id]?.erreur && (
              <p className="mt-1.5 text-xs text-destructive" role="alert">{apercu[t.id].erreur}</p>
            )}
            {apercu[t.id]?.texte != null && (
              <p dir="auto" className="mt-1.5 rounded-md bg-muted p-2 text-xs" data-testid={`mtc-apercu-${t.id}`}>
                {garderLeSens(apercu[t.id].texte)}
              </p>
            )}
          </div>
          </ErreursChamps.Provider>
        ))}

        <div className="mt-1.5 flex gap-1.5">
          <Input className="flex-1" placeholder="Nouveau modèle" value={newNom}
                 onChange={(e) => { setNewNom(e.target.value); setError(null) }}
                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTemplate() } }} />
          <Button type="button" onClick={addTemplate} aria-label="Ajouter le modèle"><Plus className="size-4" aria-hidden="true" /></Button>
        </div>
        {error && <p role="alert" data-testid="erreur-nouveau-nom" className="mt-1 text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
