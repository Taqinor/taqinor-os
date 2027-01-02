import { MessageCircle, X } from 'lucide-react'

/* L5S-146 — « Dernier geste » (maquette, `bandeau()`) : bleu nuit, au bas de la file. Il reste jusqu'au geste
   suivant ou jusqu'à sa croix, ne prend jamais le clavier, et propose le geste d'avant après « Annuler ».
   L5S-142 — après « Pas joint », il porte le message de l'étape suivante : un clic ouvre son aperçu, rien ne part seul.
   L'annonce lue vit à part : elle est toujours montée, donc toujours dite. */
export default function BandeauAnnuler({ geste, occupe = false, onAnnuler, onCacher, etapeDuMessage, onOuvrirMessage }) {
  const phrase = geste && `${geste.etape.libelle} : ${geste.texte}.${geste.suite ? ` ${geste.suite}` : ''}`
  return (
    <>
      <p role="status" className="sr-only" data-testid="annonce-geste">
        {geste && !geste.refus && `${geste.etape.lead_nom}, ${phrase}${geste.annulable ? ' Annuler est possible.' : ''}`}
      </p>
      {geste && (
        <div className="cs-dernier" role="group" aria-label="Dernier geste" data-testid="bandeau-geste">
          <p className="cs-dernier__texte">
            <b><bdi>{geste.etape.lead_nom}</bdi></b>{' '}{phrase}
            {geste.motif && <span className="cs-dernier__motif">{' '}{geste.motif}</span>}
            {geste.refus && <span role="alert" className="cs-dernier__refus">{geste.refus}</span>}
          </p>
          {geste.message && onOuvrirMessage && (
            <button type="button" className="cs-action__geste cs-dernier__bouton cs-dernier__bouton--wa" onClick={() => etapeDuMessage().then((etape) => etape && onOuvrirMessage(etape))}>
              <MessageCircle className="size-4" aria-hidden="true" /> Ouvrir le WhatsApp prêt
            </button>
          )}
          {geste.annulable && (
            <button type="button" className="cs-action__geste cs-dernier__bouton" data-annuler disabled={occupe} onClick={onAnnuler}>Annuler</button>
          )}
          <button type="button" className="cs-dernier__croix" aria-label="Cacher ce message, sans rien annuler" onClick={onCacher}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  )
}
