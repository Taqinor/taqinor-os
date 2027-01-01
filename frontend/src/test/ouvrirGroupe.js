import { fireEvent, waitFor } from '@testing-library/react'

/** Déplie un groupe de « Le reste de la fiche » (sans effet s'il l'est déjà). */
export async function ouvrirGroupe(cle) {
  const ligne = await waitFor(() => {
    const el = document.querySelector(`button[data-groupe="${cle}"]`)
    if (!el) throw new Error(`groupe « ${cle} » introuvable`)
    return el
  })
  if (ligne.getAttribute('aria-expanded') !== 'true') fireEvent.click(ligne)
  return ligne
}
