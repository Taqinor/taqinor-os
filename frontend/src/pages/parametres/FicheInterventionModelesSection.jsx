// WIR114 (ZFSM3) — Modèles de fiche d'intervention : champs de compte-rendu
// personnalisés par type d'intervention.
//
// Un modèle (`FicheInterventionTemplate`) cible un `type_intervention` et porte
// une liste ordonnée de champs (`FicheInterventionChamp` : case / texte /
// nombre / mesure, `obligatoire` gate la clôture). Le modèle actif du type
// s'applique aux nouvelles interventions de ce type. CRUD minimal (Paramètres),
// gabarit Card comme les autres sections. Les modèles protégés (système) ne se
// suppriment pas.
import { useCallback, useEffect, useState } from 'react'
import { useConfirmDialog } from '../../ui/confirm'
import { Plus, Trash2 } from 'lucide-react'
import {
  Card, CardContent, Input, Badge, IconButton, Button, Checkbox,
} from '../../ui'
import { Field, ChargementErreur } from './peComponents'
import Pli from './Pli'
import { RefusSousChamp } from './ChampLigne'
import useRefusCreation from './useRefusCreation'
import useDirtyGuard from '../../ui/useDirtyGuard'
import { ErreursChamps } from './valeursAvant'
import installationsApi from '../../api/installationsApi'
import toutesLesPages from './toutesLesPages'
import { apiErrorMessage } from '../../lib/apiError'

const TYPE_CHAMPS = [
  ['case', 'Case à cocher'], ['texte', 'Texte court'],
  ['nombre', 'Nombre'], ['mesure', 'Mesure (avec unité)'],
]

export default function FicheInterventionModelesSection() {
  const { confirmDelete } = useConfirmDialog()
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [newNom, setNewNom] = useState('')
  const [newType, setNewType] = useState('')
  const [busyId, setBusyId] = useState(null)

  const creation = useRefusCreation()
  useDirtyGuard(Boolean(newNom.trim() || newType.trim()))
  // Modèles dont un champ est tapé mais pas encore ajouté.
  const [saisies, setSaisies] = useState({})
  const noterSaisie = useCallback((id, oui) => setSaisies((s) => (
    Boolean(s[id]) === oui ? s : { ...s, [id]: oui })), [])

  const load = () => {
    setLoading(true)
    toutesLesPages((params) => installationsApi.getFicheTemplates(params))
      .then((rows) => setTemplates(rows))
      .catch(() => setError('Impossible de charger les modèles de fiche.'))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial : setState dans le callback async, jamais synchrone (D-ENF22)
  useEffect(() => { load() }, [])

  const addTemplate = async () => {
    if (!newNom.trim() || !newType.trim()) {
      setError('Nom et type d\'intervention sont requis.')
      return
    }
    try {
      await installationsApi.saveFicheTemplate(null, {
        nom: newNom.trim(), type_intervention: newType.trim(), actif: true,
      })
      setNewNom(''); setNewType(''); setError(null); creation.effacer()
      load()
    } catch (e) {
      setError(creation.noter(e, ['nom', 'type_intervention'])
        ? null : apiErrorMessage(e, 'La création du modèle a échoué.'))
    }
  }

  const delTemplate = async (tpl) => {
    if (!(await confirmDelete({ title: `Supprimer le modèle « ${tpl.nom} » ?`, description: 'Cette action est définitive.' }))) return
    setBusyId(tpl.id)
    try {
      await installationsApi.deleteFicheTemplate(tpl.id)
      load()
    } catch (e) {
      setError(apiErrorMessage(e, 'Suppression impossible.'))
    } finally { setBusyId(null) }
  }

  return (
    <Card>
      <CardContent className="py-2 sm:py-2">
        <ChargementErreur loading={loading} error={error} />
        <Pli titre="Modèles de fiche d'intervention"
          aEnregistrer={Boolean(newNom.trim() || newType.trim() || Object.values(saisies).some(Boolean))}
          valeurs={loading ? 'Chargement…' : templates.length
            ? templates.map((t) => t.nom).join(', ') : error && 'Non chargé'}>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Champs de compte-rendu personnalisés par type d'intervention. Le
          modèle actif d'un type s'applique aux nouvelles interventions de ce
          type ; un champ obligatoire non renseigné bloque la clôture.
        </p>

        {!loading && templates.length === 0 && (
          <p className="mb-3 text-xs text-muted-foreground">Aucun modèle de fiche configuré.</p>
        )}

        {!loading && templates.map((tpl) => (
          <TemplateBlock key={tpl.id} template={tpl} busy={busyId === tpl.id}
            onDelete={() => delTemplate(tpl)} onChanged={load} onSaisie={noterSaisie} />
        ))}

        <div className="mt-2 flex flex-wrap gap-1.5">
          <Input className="flex-[2_1_10rem]" placeholder="Nom du modèle" value={newNom}
            onChange={(e) => { creation.effacer(); setNewNom(e.target.value) }} />
          <Input className="min-w-0 flex-[1_1_10rem]" placeholder="Type d'intervention" value={newType}
            onChange={(e) => { creation.effacer(); setNewType(e.target.value) }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTemplate() } }} />
          <Button type="button" onClick={addTemplate} aria-label="Ajouter le modèle"><Plus className="size-4" aria-hidden="true" /></Button>
        </div>
        <RefusSousChamp champ="nom" phrase={creation.refus.nom} />
        <RefusSousChamp champ="type_intervention" phrase={creation.refus.type_intervention} />
        </Pli>
      </CardContent>
    </Card>
  )
}

function TemplateBlock({ template, busy, onDelete, onChanged, onSaisie }) {
  const [cle, setCle] = useState('')
  const [libelle, setLibelle] = useState('')
  const [typeChamp, setTypeChamp] = useState('texte')
  const [unite, setUnite] = useState('')
  // WIR266 — `obligatoire` (gate de clôture ZFSM1) existait sur le modèle et
  // dans le sérialiseur, mais n'était RÉGLABLE nulle part : un champ était
  // toujours créé facultatif, et un champ existant ne pouvait jamais le
  // devenir. Aucun changement backend.
  const [obligatoire, setObligatoire] = useState(false)
  const [busyChampId, setBusyChampId] = useState(null)
  const { confirmDelete } = useConfirmDialog()
  const [error, setError] = useState(null)
  const champs = template.champs ?? []
  const creation = useRefusCreation()
  const saisie = Boolean(cle.trim() || libelle.trim() || unite.trim())
  useDirtyGuard(saisie)
  useEffect(() => { onSaisie?.(template.id, saisie) }, [onSaisie, template.id, saisie])

  const addChamp = async () => {
    if (!cle.trim() || !libelle.trim()) { setError('Clé et libellé requis.'); return }
    try {
      await installationsApi.saveFicheChamp(null, {
        template: template.id, cle: cle.trim(), libelle: libelle.trim(),
        type_champ: typeChamp, unite: typeChamp === 'mesure' ? (unite || '') : '',
        ordre: champs.length, obligatoire,
      })
      setCle(''); setLibelle(''); setUnite(''); setObligatoire(false); setError(null); creation.effacer()
      onChanged?.()
    } catch (e) {
      setError(creation.noter(e, ['cle', 'libelle', 'unite'])
        ? null : apiErrorMessage(e, "Ajout du champ impossible."))
    }
  }

  // WIR266 — bascule d'un champ EXISTANT : PATCH ciblé sur `obligatoire`
  // seul (aucun autre attribut n'est réécrit), puis rechargement.
  const toggleObligatoire = async (champ, valeur) => {
    setBusyChampId(champ.id)
    setError(null)
    try {
      await installationsApi.saveFicheChamp(champ.id, { obligatoire: valeur })
      onChanged?.()
    } catch (e) {
      setError(apiErrorMessage(e, 'Modification du champ impossible.'))
    } finally {
      setBusyChampId(null)
    }
  }

  const delChamp = async (champ) => {
    if (!(await confirmDelete({ title: `Retirer le champ « ${champ.libelle} » ?`, description: 'Les valeurs déjà relevées sur des interventions empêcheront la suppression.' }))) return
    setError(null)
    try {
      await installationsApi.deleteFicheChamp(champ.id)
      onChanged?.()
    } catch (e) {
      setError(apiErrorMessage(e, 'Suppression du champ impossible.'))
    }
  }

  return (
    <div className={['mb-3 rounded-lg border border-border p-3', template.actif ? '' : 'opacity-60'].join(' ')}
      data-testid={`fiche-template-${template.id}`}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-sm">{template.nom}</span>
        <Badge tone="neutral">{template.type_intervention}</Badge>
        {template.protege
          ? <Badge tone="info">système</Badge>
          : (
            <IconButton size="md" variant="outline" label="Supprimer le modèle"
              className="ml-auto text-destructive hover:text-destructive"
              disabled={busy} onClick={onDelete}>
              <Trash2 className="size-4" aria-hidden="true" />
            </IconButton>
          )}
      </div>

      {champs.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {champs.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{c.libelle}</span>
              <Badge tone="neutral">{c.type_champ}{c.unite ? ` (${c.unite})` : ''}</Badge>
              {/* WIR266 — la bascule remplace le badge lecture seule : le
                  drapeau se règle enfin, l'état reste lisible d'un coup d'œil. */}
              <label className="flex items-center gap-1">
                <Checkbox
                  checked={Boolean(c.obligatoire)}
                  disabled={busyChampId === c.id}
                  onCheckedChange={(v) => toggleObligatoire(c, Boolean(v))}
                  aria-label={`Obligatoire (bloque la clôture) : ${c.libelle}`}
                />
                <span>Obligatoire</span>
              </label>
              {c.obligatoire && <Badge tone="warning">bloque la clôture</Badge>}
              <IconButton size="sm" variant="ghost" label="Retirer le champ"
                className="ml-auto text-destructive hover:text-destructive"
                onClick={() => delChamp(c)}>
                <Trash2 className="size-3.5" aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <ErreursChamps.Provider value={creation.refus}>
      <div className="flex flex-wrap items-end gap-1.5">
        <div className="flex-1">
          <Field label="Clé" champ="cle" htmlFor={`ch-cle-${template.id}`}>
            <Input id={`ch-cle-${template.id}`} value={cle} onChange={(e) => { creation.effacer(); setCle(e.target.value) }} placeholder="ex. tension_v" />
          </Field>
        </div>
        <div className="flex-[2_1_8.75rem]">
          <Field label="Libellé" champ="libelle" htmlFor={`ch-lib-${template.id}`}>
            <Input id={`ch-lib-${template.id}`} value={libelle} onChange={(e) => { creation.effacer(); setLibelle(e.target.value) }} placeholder="ex. Tension mesurée" />
          </Field>
        </div>
        <Field label="Type" htmlFor={`ch-type-${template.id}`}>
          <select id={`ch-type-${template.id}`} className="form-control" value={typeChamp} onChange={(e) => setTypeChamp(e.target.value)}>
            {TYPE_CHAMPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        {typeChamp === 'mesure' && (
          <Field label="Unité" champ="unite" htmlFor={`ch-unite-${template.id}`}>
            <Input id={`ch-unite-${template.id}`} value={unite} onChange={(e) => { creation.effacer(); setUnite(e.target.value) }} placeholder="V, A, °C…" />
          </Field>
        )}
        {/* WIR266 — le drapeau se pose DÈS la création du champ. */}
        <label className="flex items-center gap-1.5 pb-1 text-xs">
          <Checkbox
            checked={obligatoire}
            onCheckedChange={(v) => setObligatoire(Boolean(v))}
            aria-label="Obligatoire (bloque la clôture)"
          />
          <span>Obligatoire (bloque la clôture)</span>
        </label>
        <Button type="button" size="sm" onClick={addChamp}>
          <Plus className="size-4" aria-hidden="true" /> Champ
        </Button>
      </div>
      </ErreursChamps.Provider>
      {error && <p className="form-error mt-1" role="alert">{error}</p>}
    </div>
  )
}
