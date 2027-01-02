// Un bloc de réglages se désigne par son titre : la recherche y mène même quand
// le bloc est une liste, sans champ unique à viser.
export const sansAccents = (texte) => String(texte ?? '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export const idBloc = (titre) => `bloc-${sansAccents(titre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

/** À poser sur le titre du bloc : `<h4 {...ancre('Parrainage')}>`. */
export const ancre = (titre) => ({ id: idBloc(titre), tabIndex: -1 })
