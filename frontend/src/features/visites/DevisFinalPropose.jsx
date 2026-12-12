// CADV124 — à la clôture d'une visite, proposer en UN clic (jamais tout seul)
// de marquer le devis courant du lead « Devis final ». Le serveur dit quel
// devis (`devis_final_propose` de l'agrégat, contrat
// `visites/contract_samples/visite_terrain.json`) ; le clic écrit le MÊME champ
// que la case du panneau devis du lead (`PATCH etude-params {devis_final:true}`,
// contrat `ventes/contract_samples/devis_final.json`). Partagé avec le bouton
// « Visite faite » (CADV134).
import { useState } from 'react'
import ventesApi from '../../api/ventesApi'
import { Button } from '../../ui'

export const REFUS_DROIT_DEVIS = 'Votre rôle ne permet pas de modifier les devis : '
  + 'demandez au commercial responsable du dossier de cocher « Devis final ».'
// R2-02 — la route répond 404 (anglais « No Devis matches… ») hors de la portée
// du devis : jamais affiché tel quel.
export const REFUS_PORTEE_DEVIS = 'Ce devis n’est pas dans vos dossiers : '
  + 'demandez au commercial responsable du dossier de cocher « Devis final ».'
// R2-02/R2-03 — `peut_cocher: false` (servi) : pas de bouton, cette phrase.
export const PHRASE_RESTE_A_COCHER = 'Le devis final reste à cocher par le responsable du dossier.'

export default function DevisFinalPropose({ propose }) {
  const [enCours, setEnCours] = useState(false)
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState(null)
  if (!propose || (propose.deja_final && !fait)) return null
  if (propose.peut_cocher === false) {
    return <p role="status" className="mb-3 text-sm" data-testid="devis-final-reste-a-cocher">{PHRASE_RESTE_A_COCHER}</p>
  }

  const marquer = async () => {
    setEnCours(true)
    setErreur(null)
    try {
      await ventesApi.patchEtudeParams(propose.devis_id, { devis_final: true })
      setFait(true)
    } catch (err) {
      const code = err?.response?.status
      setErreur(code === 403 ? REFUS_DROIT_DEVIS : code === 404 ? REFUS_PORTEE_DEVIS
        : (err?.response?.data?.detail
          || "Le choix « Devis final » n'a pas pu être enregistré : vérifiez votre connexion puis réessayez."))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <section
      className="mb-3 space-y-2 rounded-lg border border-border bg-card p-4" data-testid="devis-final-propose"
      aria-label="Devis final"
    >
      {fait ? (
        <p role="status" className="text-sm font-medium">Devis final enregistré pour le devis {propose.reference}.</p>
      ) : (
        <>
          <p className="text-sm">
            Marquer le devis {propose.reference} comme « Devis final » ?
          </p>
          <Button type="button" className="min-h-12 w-full" disabled={enCours} onClick={marquer}>
            {enCours ? 'Enregistrement…' : 'Marquer « Devis final »'}
          </Button>
          {erreur && <p role="alert" className="text-xs text-destructive" data-testid="devis-final-erreur">{erreur}</p>}
        </>
      )}
    </section>
  )
}
