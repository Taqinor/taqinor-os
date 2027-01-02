import { useCallback, useState } from 'react'

// TP-10 — retient quelle lecture a échoué (par clé), au lieu d'avaler l'erreur.
// `suivre(cle, promesse)` efface l'échec à la réussite et le garde sinon.
export default function useEchecsLecture() {
  const [echecs, setEchecs] = useState({})
  const suivre = useCallback((cle, promesse) => promesse.then(
    () => setEchecs(e => (e[cle] ? { ...e, [cle]: null } : e)),
    (erreur) => setEchecs(e => ({ ...e, [cle]: erreur || true })),
  ), [])
  return [echecs, suivre]
}
