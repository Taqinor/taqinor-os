import { screen } from '@testing-library/react'

// fid-tel-2 (D-CHL5-19) — le nom de l'arrêt mène à « Sur le toit » ; la fiche
// complète de l'arrêt en cours s'ouvre par « Photo rapide », dans le pli.
// Aide de test partagée par les tests de « Ma journée ».
export async function ouvrirFiche(user) {
  const pli = await screen.findByRole('button', { name: 'Carte et liste du jour' })
  // Une feuille Radix démontée ouverte (test précédent) laisse le corps inerte.
  document.body.style.pointerEvents = ''
  await user.click(pli)
  await user.click(screen.getByRole('button', { name: 'Photo rapide' }))
}
