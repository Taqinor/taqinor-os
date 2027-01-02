import { useState } from 'react'
import { toast } from '../../../ui/confirm'
import calepinageApi from '../../../api/calepinageApi'

/* CALX47 — la porte du module Calepinage, ouverte depuis la fiche du lead. Le serveur
   rend toujours le MÊME calepinage pour un lead. L'atelier s'ouvre dans un nouvel
   onglet : ce geste ne touche pas le brouillon. Un refus s'affiche tel quel. */
export default function useOuvrirCalepinage({ leadId, pompage, existe }) {
  // MAJEUR2b — fenêtre bloquée : l'écran le dit et donne le lien direct.
  const [bloque, setBloque] = useState(null)   // { leadId, chemin }
  const ouvrir = async () => {
    setBloque(null)
    // ACAL1271 — Safari iOS bloque un window.open posé après un await : l'onglet est
    // pré-ouvert ICI, dans le tap, puis dirigé vers l'atelier. Sans `noopener` (il
    // rendrait null) ; le lien opener est coupé à la main.
    const onglet = window.open('', '_blank')
    if (onglet) {
      try { onglet.opener = null } catch (err) {
        console.warn('useOuvrirCalepinage : lien opener non coupé (l’onglet s’ouvre quand même)', err)
      }
    }
    try {
      const res = await calepinageApi.calepinages.depuisLead(leadId)
      const id = res?.data?.calepinage
      if (!id) {
        onglet?.close()
        toast.error('Module Calepinage : le serveur n’a rendu aucun calepinage — rien n’a été ouvert.')
        return
      }
      // P99-03 — pompage sans calepinage encore : l'atelier s'ouvre sur le champ au sol.
      const chemin = `/calepinage/${id}${!existe && pompage ? '?onglet=terrain' : ''}`
      if (onglet) onglet.location.href = chemin
      else {
        window.open(chemin, '_blank', 'noopener')   // dernier essai : avec `noopener` son succès ne se lit pas
        setBloque({ leadId, chemin })
      }
    } catch (err) {
      onglet?.close()
      const corps = err?.response?.data
      const motif = typeof corps === 'string' ? corps : (corps?.lead ?? corps?.company ?? corps?.detail)
      toast.error(`Module Calepinage : ${
        Array.isArray(motif) ? motif.join(' ') : (motif || 'le calepinage n’a pas pu être ouvert.')}`)
    }
  }
  return { ouvrir, chemin: bloque?.leadId === leadId ? bloque.chemin : null }
}
