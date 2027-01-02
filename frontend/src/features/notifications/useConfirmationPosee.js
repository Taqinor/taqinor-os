import { useConfirmDialog } from '../../ui/confirm'

// Une réponse plus rapide que cela est la seconde tape du geste qui a ouvert.
const DELAI_MS = 500

const posee = (confirmer) => async (options) => {
  for (let refus = 0; ;) {
    const ouverte = performance.now()
    const oui = await confirmer(options)
    if (performance.now() - ouverte >= DELAI_MS) return oui
    // « Annuler » touché trop vite : on redemande une fois, puis c'est non.
    if (!oui && refus++) return false
  }
}

/* `useConfirmDialog`, qu'une double tape ne valide ni ne ferme. */
export default function useConfirmationPosee() {
  const { confirm, confirmDelete } = useConfirmDialog()
  return { confirm: posee(confirm), confirmDelete: posee(confirmDelete) }
}
