// Le formulaire d'une règle, le même pour l'ajouter et pour la modifier.
import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useBrouillon } from './useBrouillonGarde'
import useRefusCreation from './useRefusCreation'
import { ErreursChamps } from './valeursAvant'
import { ErreurChamp } from './peComponents'
import ConfigAutomatisation from './ConfigAutomatisation'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import {
  TRIGGERS, actionsProposees, ficheVisee, lire, manquesDeLAction,
} from './reglesAutomatisation'
import { Input, Button, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { toast } from '../../ui/confirm'
import { toastErreurNonAffichee } from '../../lib/toast'

const VIERGE = {
  nom: '', trigger_type: 'lead_stage_change', trigger_config: '',
  action_type: 'create_activity', action_config: '',
  requires_approval: false, approval_threshold: '',
}

const enTexte = (obj) => (obj && Object.keys(obj).length ? JSON.stringify(obj, null, 2) : '')

/** Une règle enregistrée ou un modèle, en valeurs de formulaire. */
const saisieDe = (regle) => (regle ? {
  nom: regle.nom,
  trigger_type: regle.trigger_type,
  trigger_config: enTexte(regle.trigger_config),
  action_type: regle.action_type,
  action_config: enTexte(regle.action_config),
  requires_approval: Boolean(regle.requires_approval),
  approval_threshold: regle.approval_threshold ?? '',
} : VIERGE)

// Le nom technique d'une clé ne se dit pas à l'écran.
const sansCle = (phrase) => String(phrase).replace(/\s*\(clé [^)]*\)/g, '')

/** `onEnregistrer(charge)` envoie ; `onAnnuler` n'existe qu'en modification. */
export default function FormulaireRegle({ depart, onEnregistrer, onAnnuler, onSaisie }) {
  const modification = Boolean(onAnnuler)
  const [draft, setDraft] = useState(() => saisieDe(depart))
  const [manques, setManques] = useState({})
  const { recaler, modifie } = useBrouillon(draft, { depuisLeDepart: true })
  // L'écran demande avant de remplacer une saisie.
  useEffect(() => {
    onSaisie?.(modifie)
    return () => onSaisie?.(false)
  }, [onSaisie, modifie])
  const refus = useRefusCreation()
  const accesSeuil = useAccesMontant()
  // Une règle modifiée garde son déclencheur, même s'il n'est plus proposé.
  const declencheurs = TRIGGERS.filter((t) => !t.indisponible || t.key === depart?.trigger_type)
  const fiche = ficheVisee(draft.trigger_type, lire(draft.trigger_config))

  const changer = (suite) => { setManques({}); setDraft((d) => ({ ...d, ...suite })) }
  const changerDeclencheur = (v) => {
    const perdu = !actionsProposees(ficheVisee(v, null)).some((a) => a.key === draft.action_type)
    changer({
      trigger_type: v, trigger_config: '',
      ...((perdu || draft.action_type === 'set_field') && { action_config: '' }),
      ...(perdu && { action_type: 'create_activity' }),
    })
  }

  const envoyer = async () => {
    const nom = draft.nom.trim()
    const trigCfg = lire(draft.trigger_config)
    const actCfg = lire(draft.action_config)
    if (trigCfg === null || actCfg === null) {
      toast.error('Le réglage avancé est mal écrit (déclencheur ou action).')
      return
    }
    const trous = {
      ...(!nom && { nom: 'Donnez un nom à la règle.' }),
      ...manquesDeLAction(draft.action_type, actCfg, fiche),
    }
    setManques(trous)
    if (Object.keys(trous).length) return
    try {
      await onEnregistrer({
        nom,
        trigger_type: draft.trigger_type,
        trigger_config: trigCfg,
        action_type: draft.action_type,
        action_config: actCfg,
        requires_approval: draft.requires_approval,
        ...(accesSeuil === 'visible' && {
          approval_threshold: draft.approval_threshold === ''
            ? null : Number(draft.approval_threshold),
        }),
      })
      refus.effacer()
      if (!modification) { setDraft(VIERGE); recaler() }
    } catch (e) {
      const champs = ['nom', 'trigger_type', 'trigger_config', 'action_config',
        ...(accesSeuil === 'visible' ? ['approval_threshold'] : [])]
      if (!refus.noter(e, champs)) {
        toastErreurNonAffichee(e, modification ? 'Modification impossible.' : 'Ajout impossible.')
      }
    }
  }

  const erreurs = {
    ...refus.refus,
    ...(refus.refus.action_config && { action_config: sansCle(refus.refus.action_config) }),
    ...manques,
  }

  return (
    <ErreursChamps.Provider value={erreurs}>
      <div className="mt-3 rounded-lg border border-dashed border-border p-3">
        {modification && <p className="mb-2 text-sm font-medium">Modifier la règle</p>}
        <div className="flex flex-wrap gap-1.5">
          <div className="min-w-[10rem] flex-[1_1_10rem]">
            <Input placeholder="Nom de la règle" aria-invalid={erreurs.nom ? true : undefined}
              value={draft.nom} onChange={(e) => changer({ nom: e.target.value })} />
            <ErreurChamp champ="nom" />
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <div className="min-w-[11.25rem] flex-1">
            <Select value={draft.trigger_type} onValueChange={changerDeclencheur}>
              <SelectTrigger aria-label="Quand"><SelectValue /></SelectTrigger>
              <SelectContent>
                {declencheurs.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <ErreurChamp champ="trigger_type" />
          </div>
          <div className="min-w-[11.25rem] flex-1">
            <Select value={draft.action_type}
              onValueChange={(v) => changer({ action_type: v, action_config: '' })}>
              <SelectTrigger aria-label="Alors"><SelectValue /></SelectTrigger>
              <SelectContent>
                {actionsProposees(fiche, draft.action_type)
                  .map((a) => <SelectItem key={a.key} value={a.key}>{a.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <ConfigAutomatisation type={draft.trigger_type}
            placeholder='Config déclencheur (JSON, ex. {"stage": "SIGNED"})'
            texte={draft.trigger_config}
            onChange={(v) => changer({ trigger_config: v })} />
          <ErreurChamp champ="trigger_config" />
          <div className="min-w-[10rem] flex-1">
            <ConfigAutomatisation type={draft.action_type} fiche={fiche}
              placeholder='Config action (JSON, ex. {"body": "..."} )'
              invalide={!!erreurs.action_config}
              texte={draft.action_config}
              // Le refus s'efface dès qu'on retouche ce qui a été refusé.
              onChange={(v) => { refus.effacer(); changer({ action_config: v }) }} />
            <ErreurChamp champ="action_config" />
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <label className="flex min-h-11 items-center gap-1.5 text-sm">
            <input type="checkbox" checked={draft.requires_approval}
              onChange={(e) => changer({ requires_approval: e.target.checked })} />
            Exiger une approbation
          </label>
          {draft.requires_approval && accesSeuil === 'reserve' && (
            <span className="text-sm text-muted-foreground">Seuil : réservé</span>
          )}
          {draft.requires_approval && accesSeuil === 'visible' && (
            <Input className="w-[170px]" type="number" step="any"
              placeholder="Seuil (ex. remise %)"
              value={draft.approval_threshold}
              onChange={(e) => changer({ approval_threshold: e.target.value })} />
          )}
          <div className="ml-auto flex items-center gap-2">
            {modification && (
              <Button type="button" variant="outline" onClick={onAnnuler}>Annuler</Button>
            )}
            <Button type="button" onClick={envoyer}>
              {modification ? 'Enregistrer la règle'
                : <><Plus className="size-4" aria-hidden="true" /> Ajouter la règle</>}
            </Button>
          </div>
        </div>
        <ErreurChamp champ="approval_threshold" />
      </div>
    </ErreursChamps.Provider>
  )
}
