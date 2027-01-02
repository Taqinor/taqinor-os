// M-17 — les précisions d'une automatisation se choisissent, elles ne s'écrivent
// pas en JSON. Le texte JSON reste la valeur portée par l'écran (modèles, refus
// du serveur, envoi) et reste accessible sous « Réglage avancé ».
import { useContext, useEffect, useState } from 'react'
import crmApi from '../../api/crmApi'
import { CHAMPS, CHAMPS_MODIFIABLES, SANS_PRECISION, lire } from './reglesAutomatisation'
import { ErreursChamps } from './valeursAvant'
import { ErreurChamp } from './peComponents'
import { Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'

const TOUS = '__tous__'

function usePersonnes(actif) {
  const [personnes, setPersonnes] = useState([])
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    crmApi.getAssignableUsers()
      .then((r) => { if (vivant) setPersonnes(r.data ?? []) })
      .catch(() => {})
    return () => { vivant = false }
  }, [actif])
  return personnes.map((u) => [u.id, [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username])
}

function Champ({ champ, valeur, onChange }) {
  const personnes = usePersonnes(!!champ.personnes)
  const faux = useContext(ErreursChamps)?.[champ.cle] ? true : undefined
  const options = champ.personnes ? personnes : champ.choix
  if (!options) {
    const Saisie = champ.long ? Textarea : Input
    return (
      <Saisie aria-label={champ.label} placeholder={champ.label} {...(champ.long ? { rows: 2 } : {})}
        {...(champ.date ? { type: 'date' } : {})} aria-invalid={faux}
        value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
    )
  }
  const lus = new Map(options.map(([k]) => [String(k), k]))
  return (
    <Select value={valeur == null || valeur === '' ? (champ.tous ? TOUS : '') : String(valeur)}
      onValueChange={(v) => onChange(v === TOUS ? '' : lus.get(v))}>
      <SelectTrigger aria-label={champ.label} aria-invalid={faux}><SelectValue placeholder={champ.label} /></SelectTrigger>
      <SelectContent>
        {champ.tous && <SelectItem value={TOUS}>{champ.tous}</SelectItem>}
        {options.map(([k, nom]) => <SelectItem key={k} value={String(k)}>{nom}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

// « Mettre à jour un champ » : le champ, puis la valeur adaptée à ce champ.
function champsDeMiseAJour(fiche, choisi) {
  const modifiables = CHAMPS_MODIFIABLES[fiche] ?? []
  if (!modifiables.length) return []
  const champ = modifiables.find((c) => c.cle === choisi)
  return [
    { cle: 'field', label: 'Champ à modifier', choix: modifiables.map((c) => [c.cle, c.label]) },
    ...(champ ? [{ ...champ, cle: 'value', label: 'Nouvelle valeur', propre: champ.cle }] : []),
  ]
}

export default function ConfigAutomatisation({ type, texte, onChange, placeholder, invalide, fiche }) {
  const config = lire(texte)
  const champs = type === 'set_field'
    ? champsDeMiseAJour(fiche, config?.field) : (CHAMPS[type] ?? [])
  const avance = champs.length === 0 && !SANS_PRECISION.includes(type)
  const ecrire = (cle, v) => {
    const suite = { ...config, [cle]: v }
    if (v === '' || v == null) delete suite[cle]
    if (cle === 'field') delete suite.value
    if (cle === 'body') delete suite.message // ancien nom du texte, même rôle
    onChange(Object.keys(suite).length ? JSON.stringify(suite, null, 2) : '')
  }
  return (
    <div className="flex min-w-[10rem] flex-1 flex-col gap-1.5">
      {config && champs.map((c) => (
        <div key={`${type}:${c.cle}:${c.propre ?? ''}`} className="flex flex-col gap-1">
          <Champ champ={c} valeur={config[c.cle] ?? (c.cle === 'body' ? config.message : undefined)}
            onChange={(v) => ecrire(c.cle, v)} />
          <ErreurChamp champ={c.cle} />
        </div>
      ))}
      <details key={type} open={avance || config === null || undefined}>
        <summary className="cursor-pointer text-[11.5px] text-muted-foreground">Réglage avancé</summary>
        <Textarea className="mt-1 w-full font-mono text-xs" rows={2} placeholder={placeholder}
          aria-invalid={invalide ? true : undefined}
          value={texte} onChange={(e) => onChange(e.target.value)} />
      </details>
    </div>
  )
}
