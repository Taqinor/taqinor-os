// M-17 — les précisions d'une automatisation se choisissent, elles ne s'écrivent
// pas en JSON. Le texte JSON reste la valeur portée par l'écran (modèles, refus
// du serveur, envoi) et reste accessible sous « Réglage avancé ».
import { useEffect, useState } from 'react'
import crmApi from '../../api/crmApi'
import { CHAMPS, SANS_PRECISION, lire } from './reglesAutomatisation'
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
  const options = champ.personnes ? personnes : champ.choix
  if (!options) {
    const Saisie = champ.long ? Textarea : Input
    return (
      <Saisie aria-label={champ.label} placeholder={champ.label} {...(champ.long ? { rows: 2 } : {})}
        value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
    )
  }
  const lus = new Map(options.map(([k]) => [String(k), k]))
  return (
    <Select value={valeur == null || valeur === '' ? (champ.tous ? TOUS : '') : String(valeur)}
      onValueChange={(v) => onChange(v === TOUS ? '' : lus.get(v))}>
      <SelectTrigger aria-label={champ.label}><SelectValue placeholder={champ.label} /></SelectTrigger>
      <SelectContent>
        {champ.tous && <SelectItem value={TOUS}>{champ.tous}</SelectItem>}
        {options.map(([k, nom]) => <SelectItem key={k} value={String(k)}>{nom}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export default function ConfigAutomatisation({ type, texte, onChange, placeholder, invalide }) {
  const config = lire(texte)
  const champs = CHAMPS[type] ?? []
  const avance = champs.length === 0 && !SANS_PRECISION.includes(type)
  const ecrire = (cle, v) => {
    const suite = { ...config, [cle]: v }
    if (v === '' || v == null) delete suite[cle]
    if (cle === 'body') delete suite.message // ancien nom du texte, même rôle
    onChange(Object.keys(suite).length ? JSON.stringify(suite, null, 2) : '')
  }
  return (
    <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
      {config && champs.map((c) => (
        <Champ key={`${type}:${c.cle}`} champ={c} valeur={config[c.cle] ?? (c.cle === 'body' ? config.message : undefined)}
          onChange={(v) => ecrire(c.cle, v)} />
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
