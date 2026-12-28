import Piece from './coque/Piece'

/* L5S-134 — la file du suivi en UNE pièce blanche : ce qu'on lui confie défile dans son cadre, avec un
   pied et un fondu au bas. Elle ne lit et ne trie rien : les lignes restent dessinées par l'appelant, dans
   son ordre. Un clic ou le clavier dans une ligne la marque (`onMarquer` reçoit la touche). */
const LIGNE = '[data-testid="relance-etape-row"]'

export default function FileSuivi({ lignes = [], onMarquer, cadre, children, ...reste }) {
  const marquer = (evenement) => {
    const ligne = evenement.target.closest?.(LIGNE)
    if (!ligne) return
    // Les lignes sont dessinées dans l'ordre de `lignes` : le rang suffit, sans toucher à la ligne.
    const rang = [...evenement.currentTarget.querySelectorAll(LIGNE)].indexOf(ligne)
    if (lignes[rang]) onMarquer?.(lignes[rang].id)
  }
  return (
    <Piece className="cs-file" aria-label="File du suivi" {...reste}>
      <div className="cs-file__cadre" ref={cadre} onClickCapture={marquer} onFocusCapture={marquer}>
        {children}
      </div>
      <p className="cs-file__pied">D’après ce que vous notez : l’ERP ne lit pas WhatsApp.</p>
    </Piece>
  )
}
