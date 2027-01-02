// NT-37 — l'onglet et la liste qu'il montre se désignent l'un l'autre.
export const ongletDeVue = (id, vue) => `${id}-onglet-${vue}`
export const contenuDeVue = (id, vue) => ({
  role: 'tabpanel', id: `${id}-contenu`, 'aria-labelledby': ongletDeVue(id, vue),
})
