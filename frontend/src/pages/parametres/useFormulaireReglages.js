import { useCallback, useEffect, useState } from 'react'
import { useResultatEnregistrement } from './enregistrement'

/* État commun des pages de réglages « un formulaire / un singleton » (Achats,
   Gammes & marques, Réglages UX) : id du singleton, valeurs du formulaire,
   chargement, enregistrement en cours et mise à jour d'un champ. */
export default function useFormulaireReglages(emptyForm) {
  const [id, setId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  // TP-39 — « Enregistré » ou la phrase d'échec, près du bouton.
  const { resultat, reussir, refuser } = useResultatEnregistrement(form)
  return {
    id, setId, form, setForm, loading, setLoading, saving, setSaving, setField,
    resultat, reussir, refuser,
  }
}

/** Lecture d'un réglage au montage ; un échec ne montre jamais un formulaire
    vide enregistrable. `lire` et `recevoir` stables. */
export function useLectureReglage(lire, recevoir) {
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const charger = useCallback(() => {
    lire().then((r) => { setLectureEchouee(false); recevoir(r.data || {}) })
      .catch(() => setLectureEchouee(true))
  }, [lire, recevoir])
  useEffect(() => { charger() }, [charger])
  return { lectureEchouee, charger }
}
