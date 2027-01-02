import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PERMISSION_GROUPS, nomDuDroit } from './droitsParDomaine'

/* Le registre du serveur lui-même : sa copie figée (golden/) ne suit pas les droits ajoutés. */
const REGISTRE = readFileSync(join(
  // eslint-disable-next-line no-undef -- vitest tourne sous Node : cwd = frontend/
  process.cwd(), '..', 'backend', 'django_core', 'apps', 'roles', 'permissions_registre.py'), 'utf8')
const droitsDuServeur = () => {
  const debut = REGISTRE.indexOf('\nALL_PERMISSIONS = [')
  const lignes = REGISTRE.slice(debut, REGISTRE.indexOf('\n]', debut)).split('\n').slice(2)
  return lignes.flatMap((l) => [...l.split('#')[0].matchAll(/'(\w+)'/g)].map((m) => m[1]))
}

describe('Le nom des droits', () => {
  const codes = PERMISSION_GROUPS.flatMap((g) => g.codes.map((c) => c.code))

  it('chaque droit du serveur a un nom et un seul domaine ; aucun nom sans droit', () => {
    expect(droitsDuServeur().length).toBeGreaterThan(150)
    expect([...codes].sort()).toEqual(droitsDuServeur().sort())
  })

  it('un nom est une phrase, jamais un code, et ne sert qu’une fois', () => {
    const noms = codes.map(nomDuDroit)
    expect(noms.filter((n) => n.includes('_') || !n.includes(' '))).toEqual([])
    expect(new Set(noms).size).toBe(noms.length)
  })
})
