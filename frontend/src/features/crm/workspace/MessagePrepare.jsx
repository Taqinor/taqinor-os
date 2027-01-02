import { useEffect, useRef, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { buildWaUrl } from '../../../lib/contactLinks'
import { toastError } from '../../../lib/toast'
import { Button, Dialog, DialogContent, DialogTitle, Textarea } from '../../../ui'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { signalerWhatsAppExemple } from '../../onboarding/priseEnMain/priseEnMainApi'

// L5F-235 — « Message préparé, relu avant l'ouverture » : les modèles des
// Paramètres, tels quels. Les variables sont remplacées par le serveur
// (`render`) ; le texte reste modifiable, rien ne part sans « Ouvrir WhatsApp ».
// L5F-069 — l'ouverture écrit « Discussion ouverte » au journal par la route
// `discussion-ouverte` (ouverte à tout commercial qui modifie la fiche) ; un
// échec du journal ne retient jamais l'ouverture de WhatsApp. Sans modèle,
// WhatsApp s'ouvre sans texte et l'écran dit que rien n'est noté.

const LANGUES = { fr: 'français', darija: 'darija' }

function useModeles() {
  const [lu, setLu] = useState({ modeles: null, erreur: false })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let actif = true
    Promise.resolve()
      .then(() => lireToutesLesPages((p) => crmApi.getMessageTemplates(p)))
      .then((liste) => {
        if (actif) setLu({ modeles: liste.filter((m) => !m.archived), erreur: false })
      })
      .catch(() => { if (actif) setLu({ modeles: null, erreur: true }) })
    return () => { actif = false }
  }, [essai])
  return { ...lu, reessayer: () => { setLu({ modeles: null, erreur: false }); setEssai((n) => n + 1) } }
}

/**
 * @param {boolean} open @param {(open: boolean) => void} onOpenChange
 * @param {number|string} leadId @param {string} [prenom] @param {string} [ville]
 * @param {string} waPhone  numéro déjà normalisé pour wa.me.
 * @param {boolean} [exemple]  lead d'exemple de la prise en main.
 * @param {string|null} [refus]  le lead refuse le contact (`refusWhatsApp`) : rien ne s'ouvre.
 * @param {() => void} [onNote]  la ligne est au journal : le parent relit le fil.
 */
export default function MessagePrepare({
  open, onOpenChange, leadId, prenom = '', ville = '', waPhone, exemple = false, refus = null, onNote,
}) {
  const { modeles, erreur, reessayer } = useModeles()
  const [choix, setChoix] = useState(null) // { modele, texte, echec }
  const demande = useRef(0)

  const nomDe = (m) => (modeles.filter((autre) => autre.nom === m.nom).length > 1
    ? `${m.nom} (${LANGUES[m.langue] ?? m.langue})` : m.nom)

  // Une réponse en retard (autre modèle choisi entre-temps) est ignorée.
  const choisir = (modele) => {
    demande.current += 1
    const numero = demande.current
    setChoix({ modele, texte: null, echec: false })
    Promise.resolve()
      .then(() => crmApi.renderMessageTemplate(modele.id, { prenom, ville, lead_id: leadId }))
      .then((r) => { if (demande.current === numero) setChoix({ modele, texte: r.data?.texte ?? '', echec: false }) })
      .catch(() => { if (demande.current === numero) setChoix({ modele, texte: null, echec: true }) })
  }

  // Sans modèle choisi (aucun, ou liste illisible) : WhatsApp sans texte, rien au journal.
  const ouvrir = () => {
    if (refus) return
    window.open(buildWaUrl(waPhone, choix?.texte), '_blank', 'noopener,noreferrer')
    if (exemple) signalerWhatsAppExemple(leadId)
    else if (choix) {
      Promise.resolve()
        .then(() => crmApi.journaliserDiscussionOuverte(leadId, choix.modele.id))
        .then(() => onNote?.())
        .catch(() => toastError('WhatsApp ouvert, mais pas noté au journal.'))
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="crm-jetons lw-message" aria-describedby={undefined}>
        <DialogTitle>Message préparé, relu avant l’ouverture</DialogTitle>

        {!choix && erreur && (
          <p role="alert">
            Modèles de message illisibles.{' '}
            <Button type="button" variant="outline" size="sm" onClick={reessayer}>Réessayer</Button>
          </p>
        )}
        {!choix && !erreur && !modeles && <p role="status">Chargement…</p>}
        {!choix && modeles?.length === 0 && <p>Aucun modèle de message. Ajoutez-en dans les Paramètres.</p>}
        {!choix && (erreur || modeles?.length === 0) && (
          <div className="lw-message__relecture">
            <p>Sans modèle, rien n’est noté au journal.</p>
            <div className="lw-message__pied">
              <Button type="button" disabled={!waPhone} onClick={ouvrir}>Ouvrir WhatsApp sans texte</Button>
            </div>
          </div>
        )}
        {!choix && modeles?.length > 0 && (
          <ul className="lw-message__liste">
            {modeles.map((m) => (
              <li key={m.id}>
                <button type="button" className="lw-message__modele" onClick={() => choisir(m)}>{nomDe(m)}</button>
              </li>
            ))}
          </ul>
        )}

        {choix && (
          <div className="lw-message__relecture">
            <p className="lw-message__nom">{nomDe(choix.modele)}</p>
            {choix.echec && <p role="alert">Ce modèle n’a pas pu être préparé.</p>}
            {!choix.echec && choix.texte === null && <p role="status">Chargement…</p>}
            {choix.texte !== null && (
              <Textarea
                aria-label="Message" dir="auto" rows={7}
                value={choix.texte} onChange={(e) => setChoix({ ...choix, texte: e.target.value })}
              />
            )}
            {choix.modele.corps?.includes('{lien}') && (
              <p className="lw-message__avis">Ce modèle prévoit un lien de devis : il n’est pas ajouté ici.</p>
            )}
            <div className="lw-message__pied">
              <Button type="button" variant="outline" onClick={() => { demande.current += 1; setChoix(null) }}>
                Autre modèle
              </Button>
              <Button type="button" disabled={!choix.texte || !waPhone} onClick={ouvrir}>Ouvrir WhatsApp</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
