// ASTK331 — « Est-ce qu'on l'a ? » : rien trouvé, « Créer cet article » pour qui en a le droit.
export default {
  url: '/stock/chercher?q=ondleur',
  qui: 'reda',
  reponse() { return undefined },
  async prep(pg) { await pg.getByRole('button', { name: 'Créer cet article' }).waitFor() },
}
