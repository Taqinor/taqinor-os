import { Link } from 'react-router-dom'
import { ApercuResync, MESSAGE_RIEN_A_CHANGER } from './BoutonDevis'

/* Lot 69 (fondateur 21/12/2026, D-ACAL-73) — l'annonce d'une version 2, partagée par les écrans qui resynchronisent un
   devis sans passer par la carte de « Resynchroniser le devis » (`useVersion2AConfirmer`). Elle réutilise la carte
   d'aperçu de l'atelier : ce qui change, « Créer la version 2 », « Annuler ». Au succès : la phrase servie et le lien de
   la version créée (sans le droit de lire les devis, le serveur ne sert ni référence ni identifiant : rien n'est ajouté). */
export default function AnnonceVersion2({ version }) {
  const { etat, confirmer, annuler, calepinageId } = version
  if (!etat) return null
  if (etat.creee) {
    const creee = etat.creee
    return (
      <div className="mt-3 border border-border p-3" role="status" data-testid="cal-devis-version-resultat">
        <p className="text-sm text-foreground">{creee?.message || MESSAGE_RIEN_A_CHANGER}</p>
        {creee?.id != null && (
          <Link to={`/ventes/devis/${creee.id}`} data-testid="cal-devis-version-creee"
            className="mt-2 inline-flex min-h-[44px] items-center text-sm text-foreground underline">
            {`Ouvrir la version ${creee.version}${creee.reference ? ` (${creee.reference})` : ''}`}
          </Link>
        )}
      </div>
    )
  }
  const refus = etat.refus ? (
    <p className="mt-2 text-sm text-destructive" role="alert" data-testid="cal-devis-version-refus">{etat.refus}</p>
  ) : null
  if (!etat.apercu) {
    // L'aperçu n'a pas pu être lu (ou n'a rien à changer) : on dit l'annonce servie, sans bouton qui écrirait.
    return (
      <div className="mt-3 border border-warning/40 bg-warning/10 p-3" data-testid="cal-devis-version-annonce">
        <p className="text-sm font-semibold text-foreground">{etat.inchange ? MESSAGE_RIEN_A_CHANGER : etat.annonce?.message}</p>
        {refus}
        <button type="button" onClick={annuler} data-testid="cal-devis-version-fermer"
          className="mt-3 inline-flex min-h-[44px] items-center border border-border px-4 py-2 text-sm text-foreground">
          Fermer
        </button>
      </div>
    )
  }
  return (
    <div className="mt-3" data-testid="cal-devis-version-annonce">
      <ApercuResync apercu={etat.apercu} avis={etat.avis} enCours={etat.enCours === true}
        calepinageId={calepinageId} peutDeroger={etat.peutDeroger === true} onConfirmer={() => confirmer()} onAnnuler={annuler} />
      {refus}
    </div>
  )
}
