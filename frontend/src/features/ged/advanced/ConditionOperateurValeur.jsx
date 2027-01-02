import { useState } from 'react'
import { Label, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../../ui'
import { resumeCondition } from './shared.js'

/* Condition d'une règle : sur quoi elle porte, la comparaison et la valeur.
   Partagée par les règles d'accès (ReglesAclPage) et les règles de dossier
   (ReglesDossierPage) : le serveur compare les mêmes informations dans les deux. */

// Informations d'un document que le serveur sait comparer.
const CHAMPS = [
  { value: 'tags', label: 'Étiquettes' },
  { value: 'nom', label: 'Nom du document' },
  { value: 'description', label: 'Description' },
  { value: 'texte_ocr', label: 'Texte lu dans le document' },
  { value: 'custom_data', label: 'Information personnalisée' },
]
const PREFIXE_PERSO = 'custom_data.'

function champLabel(champ) {
  if (champ?.startsWith(PREFIXE_PERSO)) return `Information « ${champ.slice(PREFIXE_PERSO.length)} »`
  return CHAMPS.find((c) => c.value === champ)?.label || champ
}

// eslint-disable-next-line react-refresh/only-export-components
export function conditionLisible(groupe, operateurs) {
  const feuille = groupe?.conditions?.[0]
  if (feuille?.field && feuille.operator === 'exists') return `${champLabel(feuille.field)} est renseigné`
  return resumeCondition(
    feuille && { conditions: [{ ...feuille, field: champLabel(feuille.field) }] }, operateurs)
}

/** La condition telle que le serveur l'attend. */
// eslint-disable-next-line react-refresh/only-export-components
export function groupeCondition(champ, operateur, valeur) {
  const value = ['in', 'not_in'].includes(operateur)
    ? valeur.split(',').map((v) => v.trim()).filter(Boolean)
    : (operateur === 'exists' ? true : valeur)
  return { op: 'and', conditions: [{ field: champ, operator: operateur, value }] }
}

export default function ConditionOperateurValeur({
  setChamp, operateurs, operateur, setOperateur, valeur, setValeur,
}) {
  const [sujet, setSujet] = useState('')
  const [nomPerso, setNomPerso] = useState('')

  const choisirSujet = (v) => {
    setSujet(v)
    setNomPerso('')
    setChamp(v === 'custom_data' ? '' : v)
    setOperateur(v === 'tags' ? 'contains' : 'eq')
  }
  const nommer = (nom) => {
    setNomPerso(nom)
    setChamp(nom.trim() ? `${PREFIXE_PERSO}${nom.trim()}` : '')
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label>Sur quoi porte la règle</Label>
          <Select value={sujet} onValueChange={choisirSujet}>
            <SelectTrigger className="w-56" aria-label="Champ de la condition"><SelectValue placeholder="Choisir…" /></SelectTrigger>
            <SelectContent>
              {CHAMPS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {sujet === 'custom_data' && (
          <div>
            <Label htmlFor="regle-info">Nom de l’information</Label>
            <Input id="regle-info" value={nomPerso} onChange={(e) => nommer(e.target.value)} className="w-56" />
          </div>
        )}
        <div>
          <Label>Comparaison</Label>
          <Select value={operateur} onValueChange={setOperateur}>
            <SelectTrigger className="w-56" aria-label="Comparaison"><SelectValue /></SelectTrigger>
            <SelectContent>
              {operateurs.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {operateur !== 'exists' && (
          <div>
            <Label>Valeur</Label>
            <Input aria-label="Valeur de la condition" value={valeur} onChange={(e) => setValeur(e.target.value)} className="w-40" />
          </div>
        )}
      </div>
      {sujet === 'tags' && (
        <p className="text-xs text-muted-foreground">
          Écrivez l’étiquette en minuscules, sans accents, avec des tirets à la place des espaces.
        </p>
      )}
    </>
  )
}
