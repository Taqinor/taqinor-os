import { useState } from 'react'
import { ChevronLeft, Lock } from 'lucide-react'
import { Badge, Card, Checkbox, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui'
import { comparerRoles } from './comparerDroits'
import DonnerRole from './DonnerRole'
import { enListe } from './droitsParDomaine'
import { compteDesPorteurs } from './etatCompte'
import { nomDuRole } from '../../lib/nomDuRole'

function Choix({ id, label, valeur, roles, onChange }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={valeur ? String(valeur) : undefined} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger id={id}><SelectValue placeholder="Choisir un rôle" /></SelectTrigger>
        <SelectContent>
          {roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{nomDuRole(r.nom)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function Cote({ role, mot, seuls, plusLarge }) {
  return (
    <td className="block px-1 py-1 align-top text-sm text-foreground sm:table-cell sm:px-3 sm:py-3">
      <span className="text-[13px] text-muted-foreground sm:hidden">{nomDuRole(role.nom)} : </span>
      <span className="font-medium">{mot}</span>
      {plusLarge && <Badge tone="warning" className="ml-2">plus large</Badge>}
      {seuls.length > 0 && <Badge tone="success" className="ml-2">+ {seuls.length}</Badge>}
      {seuls.length > 0 && <span className="block">En plus : {seuls.join(', ')}</span>}
    </td>
  )
}

const minuscule = (t) => t.charAt(0).toLowerCase() + t.slice(1)

function Tableau({ gauche, droite, tout }) {
  const { lignes, identiques, portees, plusLarge, niLunNiLautre } = comparerRoles(gauche, droite, tout)
  const memePortee = portees?.[0] === portees?.[1]
  const pareils = lignes.length === 0 && !portees
  return (
    <>
      {pareils ? <p className="text-sm text-foreground">Ces deux rôles donnent exactement les mêmes droits.</p> : (
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">{tout ? 'Tout ce que donnent' : 'Seulement ce qui diffère entre'} {nomDuRole(gauche.nom)} et {nomDuRole(droite.nom)}</caption>
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-border text-sm">
              <th scope="col" className="w-1/4 px-1 py-2 font-medium text-muted-foreground">Domaine</th>
              {[gauche, droite].map((r) => <th key={r.id} scope="col" className="px-3 py-2 font-semibold">
                {nomDuRole(r.nom)}
                <span className="block text-[13px] font-normal text-muted-foreground">
                  {r.users_count > 0 ? compteDesPorteurs(r) : 'Personne'}
                </span>
              </th>)}
            </tr>
          </thead>
          <tbody>
            {portees && (
              <tr className="block border-b border-border py-2 sm:table-row sm:py-0">
                <th scope="row" className="block px-1 py-1 text-sm font-semibold sm:table-cell sm:py-3 sm:align-top">Dossiers visibles</th>
                <Cote role={gauche} mot={portees[0]} seuls={[]} plusLarge={!memePortee && plusLarge === 0} />
                <Cote role={droite} mot={portees[1]} seuls={[]} plusLarge={!memePortee && plusLarge === 1} />
              </tr>
            )}
            {lignes.map((l) => (
              <tr key={l.label} className="block border-b border-border py-2 sm:table-row sm:py-0">
                <th scope="row" className="block px-1 py-1 text-sm font-semibold sm:table-cell sm:py-3 sm:align-top">{l.label}</th>
                <Cote role={gauche} {...l.cotes[0]} />
                <Cote role={droite} {...l.cotes[1]} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {niLunNiLautre.length > 0 && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>Aucun des deux ne peut : {enListe(niLunNiLautre.map(minuscule))}.</span>
        </p>
      )}
      {identiques > 0 && !pareils && !tout && (
        <p className="text-sm text-muted-foreground">
          {identiques > 1 ? `${identiques} droits sont identiques et cachés ici.` : '1 droit est identique et caché ici.'}
        </p>
      )}
    </>
  )
}

/** TR-48 — deux rôles côte à côte, les différences seulement. */
export default function ComparerRoles({ roles, gauche, droite, onChoisir, onRetour, onDonne }) {
  const [differences, setDifferences] = useState(true)
  return (
    <Card className="flex flex-col gap-5 p-4 sm:p-5">
      <button type="button" onClick={onRetour}
        className="flex min-h-11 items-center gap-1 self-start text-sm font-medium text-foreground">
        <ChevronLeft className="size-4" aria-hidden="true" /> Retour au rôle
      </button>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h1 className="font-display text-xl font-semibold tracking-tight">Comparer deux rôles</h1>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-foreground">
          <Checkbox checked={differences} onCheckedChange={(v) => setDifferences(v === true)} /> Seulement les différences
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Choix id="comparer-gauche" label="Ce rôle" valeur={gauche.id} roles={roles.filter((r) => r.id !== droite?.id)}
          onChange={(id) => onChoisir(id, droite?.id ?? '')} />
        <Choix id="comparer-droite" label="Avec" valeur={droite?.id} roles={roles.filter((r) => r.id !== gauche.id)}
          onChange={(id) => onChoisir(gauche.id, id)} />
      </div>
      {droite ? <Tableau gauche={gauche} droite={droite} tout={!differences} />
        : <p className="text-sm text-muted-foreground">Choisissez le deuxième rôle.</p>}
      {droite && <DonnerRole key={`${gauche.id}-${droite.id}`} de={gauche} vers={droite} onDonne={onDonne} />}
    </Card>
  )
}
