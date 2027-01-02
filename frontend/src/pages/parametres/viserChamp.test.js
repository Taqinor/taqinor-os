import { afterEach, describe, expect, it } from 'vitest'
import viserChamp from './viserChamp'

afterEach(() => { document.body.innerHTML = '' })

describe('viserChamp — où arrive la personne qui ouvre un réglage', () => {
  it('le champ prend le curseur, et le bloc replié qui le contient s’ouvre', () => {
    document.body.innerHTML = '<details><input id="pe-x"></details>'
    viserChamp('#pe-x')
    expect(document.activeElement.id).toBe('pe-x')
    expect(document.querySelector('details').open).toBe(true)
  })
  it('en lecture seule, le champ inerte laisse la place à son bloc', () => {
    document.body.innerHTML = '<fieldset disabled><div data-testid="bloc"><label>Nom</label><input id="pe-x"></div></fieldset>'
    viserChamp('#pe-x')
    expect(document.activeElement.dataset.testid).toBe('bloc')
  })
  it('un champ arrivé après la lecture du serveur est visé quand il paraît', async () => {
    viserChamp('#pe-x')
    document.body.innerHTML = '<input id="pe-x">'
    await new Promise(r => setTimeout(r, 0))
    expect(document.activeElement.id).toBe('pe-x')
  })
})
