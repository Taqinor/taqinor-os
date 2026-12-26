// ASTK333 — les états de « Rendre » : déjà rendu par un collègue, après validation, article abîmé.
import base from '../ecrans/TelRendre.mjs'

const geste = { cle: 'geste-10', genre: 'retour', date: '2026-12-28T07:46:00+01:00', par: { id: 99, nom: 'Karim' }, annulee_par: null }

export const collegue = {
  ...base,
  planche: null,
  prep: undefined,
  reponse(p) {
    const r = base.reponse(p)
    if (p === '/stock/gestes/bilan/') return { ...r, lignes: r.lignes.map((l) => ({ ...l, rendu: l.a_rendre, a_rendre: 0 })) }
    if (p === '/stock/journal/') return { count: 1, next: null, previous: null, results: [geste] }
    return r
  },
}
export const apres = {
  ...base,
  planche: null,
  reponse(p, q, methode) {
    if (methode === 'POST') return { id: 31, a_verifier: 0, lignes: [{}, {}] }
    return base.reponse(p)
  },
  async prep(pg) {
    await base.prep(pg)
    await pg.getByRole('button', { name: /^Rendre \d/ }).click()
    await pg.getByText(/^À ranger/).waitFor()
  },
}
export const abime = {
  ...base,
  planche: null,
  async prep(pg) {
    await pg.getByRole('button', { name: 'Abîmé', exact: true }).first().click()
    await pg.getByRole('button', { name: /^Combien sur les/ }).click()
    await pg.getByRole('textbox', { name: 'Quantité' }).fill('2')
    await pg.getByRole('button', { name: 'Garder cette quantité' }).click()
    await pg.mouse.click(5, 300)
  },
}
