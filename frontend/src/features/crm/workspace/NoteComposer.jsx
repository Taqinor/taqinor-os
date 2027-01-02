import {
  useCallback, useLayoutEffect, useRef, useState,
} from 'react'
import { Paperclip } from 'lucide-react'
import { Button, IconButton, HelpTip } from '../../../ui'
// EZ15 — dictée INLINE navigateur (bureau).
import {
  DictationButton, DICTATION_PRIVACY_FR,
} from '../../../ui/DictationButton'
import api from '../../../api/axios'
import CallLogPopover from '../CallLogPopover'
import { toastError, errorMessageFrom } from '../../../lib/toast'
import CitationsListe from './CitationsListe'
import { useCitations } from './useCitations'

// Zone de saisie d'une note de lead (texte, pièce jointe, dictée, journal d'appel). Rendue dans l'onglet
// Historique (`TimelineTab`) et, au téléphone, dans la feuille du bas (`NoteFeuille`) : un seul brouillon,
// celui du moteur, reçu en props.
// Les formats que le serveur accepte (`records.storage.store_attachment`) : les autres sont refusés dès le choix.
const NOTE_ACCEPT = 'application/pdf,image/png,image/jpeg,image/webp'
const formatAccepte = (f) => (f.type
  ? NOTE_ACCEPT.split(',').includes(f.type)
  : /\.(pdf|png|jpe?g|webp)$/i.test(f.name))
const INVITE = 'Écrire une note… Ctrl + Entrée pour l’enregistrer'
const INVITE_COURTE = 'Écrire une note…'

/** `onEnvoyee` : appelé une fois la note enregistrée par le serveur. */
export default function NoteComposer({
  leadId, composer, setComposer, resetComposer, refreshHistorique, onAction, onEnvoyee,
}) {
  // MAJEUR2 — un appel journalisé bouge la cadence et peut poser « Relance le » : fiche, frise et historique
  // sont relus ensemble, l'historique seul laissait l'ancienne relance à l'écran.
  const apresAppel = onAction ? () => onAction('cadence-refresh') : refreshHistorique

  // ── Composer (note + pièce jointe VX111 + CallLogPopover) — état MOTEUR ──
  const noteFileInputRef = useRef(null)
  // L'envoi en cours vit avec le brouillon, pas ici : au téléphone la zone de saisie se ferme et se rouvre pendant
  // l'envoi, et la même note partirait deux fois.
  const posting = Boolean(composer.envoi)
  const [callLogOpen, setCallLogOpen] = useState(false)

  /* ORDRE FONDATEUR 2026-08-01 — la zone de note grandit avec ce qu'on y
     écrit. On remet la hauteur à `auto` AVANT de lire `scrollHeight` : sans
     ça on mesure la hauteur qu'on a soi-même posée au frame précédent, et le
     champ ne peut plus jamais RÉTRÉCIR (l'erreur classique de l'autosize).
     Les BORNES ne sont pas ici : `min-height`/`max-height` vivent en CSS, en
     `em`, donc solidaires de la taille de police et du zoom — et c'est le
     `max-height` qui produit le défilement interne au-delà de ~8 lignes,
     sans aucun calcul de lignes en JS. `useLayoutEffect` (et non `useEffect`)
     : la mesure se fait avant la peinture, le champ ne saute jamais. */
  const noteRef = useRef(null)
  useLayoutEffect(() => {
    const el = noteRef.current
    if (!el) return
    el.style.height = 'auto'
    // L5F-220 — au-delà d'une ligne, le champ prend toute la largeur et les gestes passent dessous.
    // Il n'en revient que vidé : sinon, élargi, il retiendrait sur une ligne et oscillerait.
    if (!composer.note) delete el.dataset.longue
    let haut = el.scrollHeight
    if (composer.note && el.dataset.longue === undefined && (composer.note.includes('\n') || haut > 48)) {
      el.dataset.longue = ''
      haut = el.scrollHeight // remesuré à la nouvelle largeur
    }
    el.style.height = `${haut}px`
  }, [composer.note])

  // Champ étroit (fiche à deux colonnes) : l'invite raccourcit au lieu d'être coupée.
  const [etroit, setEtroit] = useState(false)
  useLayoutEffect(() => {
    const el = noteRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const mesurer = () => {
      if (!el.clientWidth) return // pas encore mis en page : l'invite entière reste
      const s = getComputedStyle(el)
      const toile = document.createElement('canvas').getContext('2d')
      if (!toile) return
      toile.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
      const place = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
      setEtroit(toile.measureText(INVITE).width > place)
    }
    const veille = new ResizeObserver(mesurer)
    veille.observe(el)
    document.fonts?.ready.then(mesurer) // la police arrivée change la largeur du texte
    return () => veille.disconnect()
  }, [])

  const choisirFichier = (e) => {
    const fichier = e.target.files?.[0] ?? null
    if (fichier && !formatAccepte(fichier)) {
      toastError(`« ${fichier.name} » n’est pas joint : format non supporté (PDF, PNG, JPEG ou WebP uniquement).`)
      e.target.value = ''
      return
    }
    setComposer({ file: fichier })
  }
  const citations = useCitations({
    leadId, champRef: noteRef, texte: composer.note || '', onTexte: (note) => setComposer({ note }),
  })

  const postNote = useCallback(() => {
    if (!leadId || posting) return
    const body = (composer.note || '').trim()
    if (!body && !composer.file) return
    setComposer({ envoi: true })
    const done = () => {
      resetComposer()
      if (noteFileInputRef.current) noteFileInputRef.current.value = ''
      refreshHistorique?.()
      onEnvoyee?.()
    }
    const fail = (err) => {
      toastError(errorMessageFrom(err, "La note n'a pas pu être enregistrée — réessayez."))
      setComposer({ envoi: false })
    }
    if (composer.file) {
      const form = new FormData()
      form.append('body', body)
      form.append('file', composer.file)
      api.post(`/crm/leads/${leadId}/noter/`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }).then(done).catch(fail)
    } else {
      api.post(`/crm/leads/${leadId}/noter/`, { body }).then(done).catch(fail)
    }
  }, [leadId, composer, posting, setComposer, resetComposer, refreshHistorique, onEnvoyee])

  return (
    <>
      <div className="chatter-note-box">
        {/* ORDRE FONDATEUR 2026-08-01 — « la zone de NOTE est trop petite ».
            C'était une <input> d'UNE ligne de 36 px : on y écrit le compte
            rendu d'un appel, et on ne relisait jamais que les huit derniers
            mots tapés. C'est un <textarea> qui s'ouvre sur TROIS lignes et
            grandit avec le texte jusqu'à huit, puis défile — les bornes
            vivent en CSS (en `em`, donc solidaires de la taille de police),
            le JS ne fait que suivre le contenu.
            Conséquence directe : Entrée écrit une NOUVELLE LIGNE (sinon une
            note multiligne serait impossible à taper). L'envoi passe par
            Ctrl/⌘+Entrée — la convention de tous les composers — et par le
            bouton « Noter », qui n'a jamais bougé. */}
        <textarea
          ref={noteRef}
          className="form-control chatter-note-input"
          rows={1}
          aria-label="Écrire une note"
          placeholder={etroit ? INVITE_COURTE : INVITE}
          aria-describedby="chatter-note-aide"
          aria-controls={citations.propositions.length ? citations.listId : undefined}
          aria-activedescendant={citations.activeId}
          value={composer.note}
          onChange={(e) => {
            setComposer({ note: e.target.value })
            citations.suivre(e.target)
          }}
          onBlur={citations.fermer}
          onKeyDown={(e) => {
            if (citations.toucheListe(e)) return
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              postNote()
            }
          }}
        />
        {/* L5F-220 — une seule ligne : le champ prend la place libre, les gestes (dictée, pièce
            jointe, journal d'appel, « Noter ») sont à sa droite ; il grandit avec le texte. */}
        <div className="chatter-note-actions">
        {/* EZ15 — dictée inline au BUREAU. Le bouton n'existe pas sur un
            navigateur sans Web Speech (Firefox) : le champ est alors
            strictement celui d'avant. Le texte s'AJOUTE (jamais un
            remplacement) — on peut dicter après avoir tapé, et l'inverse. */}
        <DictationButton
          label="Dicter la note"
          onText={(txt) => setComposer({
            note: composer.note ? `${composer.note} ${txt}` : txt,
          })}
        />
        <HelpTip label="Confidentialité de la dictée">{DICTATION_PRIVACY_FR}</HelpTip>
        <input
          ref={noteFileInputRef}
          type="file"
          accept={NOTE_ACCEPT}
          className="chatter-note-file-input"
          aria-label="Joindre un fichier à la note"
          onChange={choisirFichier}
        />
        <IconButton
          type="button"
          variant="outline"
          label="Attacher une pièce jointe à la note"
          onClick={() => noteFileInputRef.current?.click()}
        >
          <Paperclip aria-hidden="true" size={16} />
        </IconButton>
        <CallLogPopover
          leadId={leadId}
          open={callLogOpen}
          onOpenChange={setCallLogOpen}
          onLogged={apresAppel}
          onPartiel={apresAppel}
          trigger={(
            <Button
              type="button" variant="outline" size="sm" className="lw-note-journal"
              data-call-log-trigger title="Journaliser un appel"
            >
              Journal d’appel
            </Button>
          )}
        />
        <Button type="button" variant="outline" className="lw-noter" disabled={posting} onClick={postNote}>
          {posting ? '…' : 'Noter'}
        </Button>
        </div>
      </div>
      <CitationsListe citations={citations} />
      <p id="chatter-note-aide" className="chatter-note-aide">« @ » pour prévenir un collègue</p>
      {composer.file && (
        <p className="chatter-note-file-preview" data-testid="chatter-note-file-preview">
          <Paperclip size={12} aria-hidden="true" /> {composer.file.name}
          <button
            type="button"
            className="chatter-note-file-clear"
            aria-label="Retirer la pièce jointe"
            onClick={() => {
              setComposer({ file: null })
              if (noteFileInputRef.current) noteFileInputRef.current.value = ''
            }}
          >
            ✕
          </button>
        </p>
      )}
    </>
  )
}
