/** Le pied d'une carte de réglages : le bouton d'enregistrement (avec le droit seulement), le refus qui ne
    vise aucun champ, puis la confirmation. `prefixe` porte les repères de test de chaque carte. */
export default function PiedReglage({
  prefixe, libelle, peutGerer, enCours, desactive = false, onEnregistrer, erreur = null, message = null,
}) {
  return (
    <>
      {peutGerer && (
        <button
          type="button"
          disabled={desactive || enCours}
          data-testid={`${prefixe}-enregistrer`}
          className="mt-4 text-sm font-semibold underline"
          onClick={onEnregistrer}
        >
          {enCours ? 'Enregistrement…' : libelle}
        </button>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-xs text-destructive" data-testid={`${prefixe}-erreur-generale`}>
          {erreur}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-muted-foreground" data-testid={`${prefixe}-message`}>
          {message}
        </p>
      )}
    </>
  )
}
