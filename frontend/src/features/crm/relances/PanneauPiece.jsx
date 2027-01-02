// Le panneau « Pièce reçue » d'une ligne de relance : AFFICHAGE seul. L'état
// reste dans `RelanceEtapeRow.jsx`, l'envoi dans `envoiFait.js`.
import {
  Button, Textarea, Input, Label,
} from '../../../ui'
import BoutonDore from './BoutonDore'
import BoutonChoix from './BoutonChoix'

// CAD101 — les pièces qu'un client envoie spontanément (clés servies par le
// serveur, `services.TYPES_PIECE_RECUE`).
const PIECES_RECUES = [
  { cle: 'facture', label: 'Facture' },
  { cle: 'adresse', label: 'Adresse' },
  { cle: 'localisation', label: 'Localisation' },
]

export default function PanneauPiece({
  etape, typePiece, setTypePiece, setFichierPiece, note, setNote, envoiPiece,
  erreurPiece, setErreurPiece, onAnnuler, onConfirmer,
}) {
  return (
    <div className="mt-2 flex flex-col gap-1.5" data-testid="panneau-piece-recue">
      <p className="text-sm font-medium">Qu’a envoyé le client ?</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pièce reçue">
        {PIECES_RECUES.map((p) => (
          <BoutonChoix
            key={p.cle} type="button" size="sm"
            choisi={typePiece === p.cle}
            aria-pressed={typePiece === p.cle}
            onClick={() => { setTypePiece(p.cle); setErreurPiece('') }}
          >
            {p.label}
          </BoutonChoix>
        ))}
      </div>
      {/* La conséquence est DITE avant le clic (règle CAD17 : jamais un
          effet caché) : c'est exactement ce que le serveur fait. */}
      <p className="text-xs text-muted-foreground" data-testid="suite-piece-recue">
        L’étape est close (le client a répondu), le document est joint à la fiche et
        l’étape « Préparer et envoyer le devis » est posée.
      </p>
      <div className="flex flex-col gap-1">
        <Label className="text-xs" htmlFor={`piece-fichier-${etape.id}`}>Fichier (facultatif)</Label>
        <Input
          id={`piece-fichier-${etape.id}`} type="file"
          onChange={(e) => { setFichierPiece(e.target.files?.[0] ?? null); setErreurPiece('') }}
        />
      </div>
      <Textarea
        rows={2} placeholder="Note (facultative) — ex. l’adresse exacte"
        value={note} onChange={(e) => setNote(e.target.value)}
      />
      {erreurPiece && (
        <p className="text-xs text-danger" role="alert" data-testid="erreur-piece-recue">
          {erreurPiece}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" disabled={envoiPiece} onClick={onAnnuler}>
          Annuler
        </Button>
        <BoutonDore size="sm" disabled={!typePiece || envoiPiece} loading={envoiPiece} onClick={onConfirmer}>
          Confirmer
        </BoutonDore>
      </div>
    </div>
  )
}
