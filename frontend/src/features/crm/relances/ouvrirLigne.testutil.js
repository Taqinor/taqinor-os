import { fireEvent, screen } from '@testing-library/react'

/* SE13 — dans la file, les panneaux d'une ligne sont repliés : un essai l'ouvre par sa phrase
   avant d'y agir. Rend la ligne elle-même, ouverte. */
export function ouvrirLigne(rangee) {
  const li = rangee.closest('[data-ligne]') ?? rangee
  const phrase = li.querySelector('.cs-ligne__phrase')
  if (phrase?.getAttribute('aria-expanded') === 'false') fireEvent.click(phrase)
  return li
}

// Les lignes de la file, sans les panneaux ouverts sous elles.
export const lignesDeLaFile = (toutes) => toutes.filter((r) => !r.closest('[data-dessous]'))

// Ouvre toutes les lignes de la file, une fois qu'elles sont lues.
export async function ouvrirLaFile() {
  lignesDeLaFile(await screen.findAllByTestId('relance-etape-row')).forEach(ouvrirLigne)
}

// Ouvre la ligne puis note « Client joint ».
export async function noterClientJoint() {
  await ouvrirLaFile()
  for (const name of [/^Fait$/, 'Client joint', 'Confirmer']) {
    fireEvent.click(screen.getByRole('button', { name }))
  }
}
