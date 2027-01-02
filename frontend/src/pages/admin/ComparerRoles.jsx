import { ChevronLeft } from 'lucide-react'
import { Badge, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui'
import { comparerRoles } from './comparerDroits'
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

function Tableau({ gauche, droite }) {
  const { lignes, identiques, portees, plusLarge } = comparerRoles(gauche, droite)
  const pareils = lignes.length === 0 && !portees
  return (
    <>
      {pareils ? <p className="text-sm text-foreground">Ces deux rôles donnent exactement les mêmes droits.</p> : (
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Seulement ce qui diffère entre {nomDuRole(gauche.nom)} et {nomDuRole(droite.nom)}</caption>
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-border text-sm">
              <th scope="col" className="w-1/4 px-1 py-2 font-medium text-muted-foreground">Seulement les différences</th>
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
                <Cote role={gauche} mot={portees[0]} seuls={[]} plusLarge={plusLarge === 0} />
                <Cote role={droite} mot={portees[1]} seuls={[]} plusLarge={plusLarge === 1} />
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
      {identiques > 0 && !pareils && (
        <p className="text-sm text-muted-foreground">
          {identiques > 1 ? `${identiques} droits sont identiques et cachés ici.` : '1 droit est identique et caché ici.'}
        </p>
      )}
    </>
  )
}

/** TR-48 — deux rôles côte à côte, les différences seulement. */
export default function ComparerRoles({ roles, gauche, droite, onChoisir, onRetour }) {
  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={onRetour}
        className="flex min-h-11 items-center gap-1 self-start text-sm font-medium text-foreground">
        <ChevronLeft className="size-4" aria-hidden="true" /> Retour au rôle
      </button>
      <h1 className="font-display text-xl font-semibold tracking-tight">Comparer deux rôles</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Choix id="comparer-gauche" label="Ce rôle" valeur={gauche.id} roles={roles.filter((r) => r.id !== droite?.id)}
          onChange={(id) => onChoisir(id, droite?.id ?? '')} />
        <Choix id="comparer-droite" label="Avec" valeur={droite?.id} roles={roles.filter((r) => r.id !== gauche.id)}
          onChange={(id) => onChoisir(gauche.id, id)} />
      </div>
      {droite ? <Tableau gauche={gauche} droite={droite} />
        : <p className="text-sm text-muted-foreground">Choisissez le deuxième rôle.</p>}
    </div>
  )
}
