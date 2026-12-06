import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

/* ACAL866 — la carte de succès de « Générer le devis » : dit que le devis est créé (référence
   servie, jamais inventée) et ouvre le VRAI devis : sa FICHE (`/ventes/devis/<id>`, D-ACAL-247 — l'écran du
   devis ouvert sur son aperçu : lignes, total, PDF ; `features/ventes/FicheDevisParId.jsx`), pas la liste.
   Les lignes techniques (verdict électrique, marques manquantes) sont repliées pour le technicien.
   T4-X7-008 — les AVERTISSEMENTS de composition (`alertes`, « ce panneau ne convient pas à cet
   onduleur »…) se lisent sur la carte, jamais repliés : un devis n'est pas créé en silence. */
export default function CarteDevisCree({
  devisId, reference = null, onRevenir = null, children = null, aDetails = false, alertes = [], etat = null,
  amenerA = 0,
}) {
  // ACAL1705 — à la CRÉATION (`amenerA` change : un compteur posé par le geste « Générer le devis », jamais par un remontage
  // ni un rendu), la carte est amenée dans la vue et reçoit le focus (`role="status"` : annoncée aux lecteurs d'écran).
  const carte = useRef(null)
  useEffect(() => {
    if (!amenerA || !carte.current) return
    carte.current.scrollIntoView?.({ block: 'nearest' })
    carte.current.focus?.({ preventScroll: true })
  }, [amenerA])
  return (
    <div ref={carte} tabIndex={-1} className="border border-brass-400/40 p-3 outline-none" role="status"
      data-testid="cal-devis-cree">
      <p className="text-sm font-semibold text-foreground">
        {reference ? `Devis ${reference} créé` : 'Devis créé'}
      </p>
      {etat && (
        // R42 — l'état du dossier électrique se lit d'emblée (« À compléter : N points », mots de `etatVerdict.js`),
        // pas seulement dans le repli technique ; il est servi, jamais calculé ici.
        <p className="mt-1 text-sm font-semibold text-foreground" data-testid="cal-devis-etat">{etat}</p>
      )}
      {alertes.length > 0 && (
        <div className="mt-2" data-testid="cal-devis-alertes">
          <p className="text-sm text-foreground">À lire avant d’envoyer ce devis :</p>
          <ul className="mt-1 space-y-1 text-sm text-destructive">
            {alertes.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Link
          to={`/ventes/devis/${devisId}`}
          data-testid="cal-devis-ouvrir"
          className="cal-bouton-or inline-flex min-h-11 items-center px-4 text-sm font-bold no-underline"
        >
          Voir le devis
        </Link>
        <button
          type="button"
          onClick={onRevenir ?? undefined}
          data-testid="cal-devis-revenir"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text underline"
        >
          Revenir à la conception
        </button>
      </div>
      {aDetails && (
        <details className="mt-3" data-testid="cal-devis-details-technicien">
          <summary className="min-h-11 cursor-pointer py-2 text-sm text-muted-foreground">Détails pour le technicien</summary>
          {children}
        </details>
      )}
    </div>
  )
}
