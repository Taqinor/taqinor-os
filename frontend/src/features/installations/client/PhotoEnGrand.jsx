import { useRef } from 'react'
import useRetourDabord from '../../crm/workspace/useRetourDabord'
import { useT } from '../../lien/langueLien'
import { Dialog, DialogContent, DialogTitle } from '../../../ui/Dialog'

/* PT-17 — une photo du chantier en grand, sur la page du client (et dans l'aperçu du
   bureau, déjà une fenêtre : d'où le dialogue de la maison, qui s'y empile). UN geste
   la ferme : un appui n'importe où, Échap, ou le retour du téléphone (qui revient à la
   page au lieu de quitter le lien). Aucun nouvel onglet. `photo` = { url, titre } ou null. */
export default function PhotoEnGrand({ photo, onFermer }) {
  useRetourDabord(!!photo, onFermer)
  const t = useT()
  const avant = useRef(null) // la vignette appuyée : le focus y revient (ouvert sans DialogTrigger)
  return (
    <Dialog open={!!photo} onOpenChange={(o) => { if (!o) onFermer() }}>
      {photo && (
        <DialogContent showClose={false} className="chantiers-v2 ch-photo" aria-describedby={undefined}
          onOpenAutoFocus={() => { avant.current = document.activeElement }}
          onCloseAutoFocus={(e) => { e.preventDefault(); avant.current?.focus?.() }}>
          <DialogTitle className="ch-photo__titre">{photo.titre}</DialogTitle>
          <button type="button" className="ch-photo__surface" aria-label={t('Fermer la photo')} onClick={onFermer}>
            <span className="ch-photo__fermer" aria-hidden="true">{t('Fermer')}</span>
            <img className="ch-photo__image" src={photo.url} alt="" />
          </button>
        </DialogContent>
      )}
    </Dialog>
  )
}
