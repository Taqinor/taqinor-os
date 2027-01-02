import { useConfirmDialog } from '../../ui/confirm'

// Un « oui » plus rapide que cela est la seconde tape du geste qui a ouvert.
const DELAI_MS = 500

const posee = (confirmer) => async (options) => {
  for (;;) {
    const ouverte = performance.now()
    const oui = await confirmer(options)
    if (!oui || performance.now() - ouverte >= DELAI_MS) return oui
  }
}

/* `useConfirmDialog`, qu'une double tape ne valide pas. */
export default function useConfirmationPosee() {
  const { confirm, confirmDelete } = useConfirmDialog()
  return { confirm: posee(confirm), confirmDelete: posee(confirmDelete) }
}
