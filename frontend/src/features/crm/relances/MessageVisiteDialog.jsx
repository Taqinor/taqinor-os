// VISCAD2 — Aperçu du message « proposer la visite » (patron
// `ToucheMessageDialog.jsx` : aperçu AVANT ouverture de WhatsApp, jamais un
// envoi automatique — décision D5). Distinct de `ToucheMessageDialog` :
// `crmApi.getMessageVisite` renvoie LES DEUX corps rendus côté serveur pour
// CE lead (pas un seul, contrairement au message d'une touche) — donc un vrai
// bascule FR/Darija ici.
//
// CAD111 — deux défauts corrigés :
//   * le lien wa.me était construit CÔTÉ ÉCRAN, en chiffres bruts (« 06… »
//     partait tel quel, sans indicatif) : il vient désormais du SERVEUR
//     (`wa_url_fr` / `wa_url_darija`, numéro normalisé E.164 — contrat
//     `lead_message_visite.json`), comme pour les touches normales ;
//   * l'ouverture ne laissait AUCUNE trace : un POST jumeau
//     (`journaliserMessageVisiteOuvert`) est appelé en best-effort APRÈS
//     `window.open` — journalisé « ouvert », jamais « fait » — et, ouvert
//     depuis une touche (`etapeId`), il est rattaché à CETTE touche (son
//     panneau « Fait » sait alors que le message a été ouvert).
import { useEffect, useState } from 'react'
import { Send, Copy } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import api from '../../../api/axios'
import { toastSuccess } from '../../../lib/toast'
import { refusConflit } from '../../../lib/apiError'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Spinner,
} from '../../../ui'
import BoutonChoix from './BoutonChoix'
import { ChoixSobres } from './marqueSuivi'

// AVIS12 (D-VIS-3) — messages client d'une VISITE (confirmation, rappel la
// veille, « en route », compte rendu), rédigés côté serveur en FR + darija :
// `GET /visites/visites/<id>/messages-client/` → {<type>: {fr, darija,
// wa_me_url}}. Le serveur est la source (jamais un texte retapé ici).

const TITRES_TYPE = {
  confirmation: 'Message — confirmer la visite',
  rappel_veille: 'Message — rappel de la veille',
  en_route: 'Message — « nous sommes en route »',
  compte_rendu: 'Message — compte rendu de visite',
}

// Contrat visite_messages_client : le serveur sert les DEUX liens wa.me
// (wa_url_fr, wa_url_darija), gardés par le contact ; rien n'est recomposé ici.

const TITRE_DEFAUT = 'Message — proposer la visite'
// AGR418 — la visite de relevé du point d'eau (AGR414), proposée en fin
// d'appel agricole AVANT le devis : son titre la nomme.
const TITRES = {
  visite_releve_point_eau: 'Message — visite de relevé du point d’eau',
}

export default function MessageVisiteDialog({
  leadId, cle = 'visite_proposition', open, onOpenChange,
  // CAD111 — la touche depuis laquelle le message est ouvert (facultatif).
  etapeId = null,
  // AVIS12 — la visite et le type de message client : serveur d'abord, les
  // textes locaux du lead en repli (404 = serveur pas encore déployé).
  visiteId = null, type = 'confirmation',
}) {
  const [loading, setLoading] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [rendu, setRendu] = useState(null)
  const [langue, setLangue] = useState('fr')
  const [source, setSource] = useState('lead')

  // Même patron que `ToucheMessageDialog.jsx` — `queueMicrotask` plutôt qu'un
  // `setState` synchrone direct dans l'effet (règle react-hooks v7).
  useEffect(() => {
    let active = true
    if (!open || !leadId) {
      queueMicrotask(() => { if (active) setRendu(null) })
      return () => { active = false }
    }
    queueMicrotask(() => {
      if (!active) return
      setLangue('fr'); setLoading(true); setErreur(null)
    })
    const viaLead = () => crmApi.getMessageVisite(leadId, cle)
      .then((r) => { if (active) { setRendu(r.data); setSource('lead') } })
    const requete = visiteId
      ? api.get(`/visites/visites/${visiteId}/messages-client/`)
        .then((r) => {
          const m = (r.data?.messages || []).find((x) => x.type === type)
          if (!m) return viaLead()
          if (!active) return undefined
          // Finale L5 (D1) — date de la visite passée : un message qui annonce une
          // visite à venir n'est plus proposé (jamais un « demain » faux au client).
          if (m.perime) {
            setRendu(null)
            setErreur('La date de cette visite est passée : replanifiez-la avant d’écrire au client.')
            return undefined
          }
          setSource('serveur')
          setRendu({
            corps_fr: m.corps_fr,
            corps_darija: m.corps_darija,
            wa_url_fr: m.wa_url_fr,
            wa_url_darija: m.wa_url_darija,
          })
          return undefined
        })
        .catch((err) => {
          if (err?.response?.status === 404) return viaLead()
          throw err
        })
      : viaLead()
    requete
      // ACVI44 — un 409 dit pourquoi (ne plus contacter, lead perdu…) : montré tel quel.
      .catch((err) => { if (active) setErreur(refusConflit(err, 'Message indisponible pour le moment.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, leadId, cle, visiteId, type])

  const message = langue === 'darija' ? rendu?.corps_darija : rendu?.corps_fr
  // CAD111 — le lien du SERVEUR (E.164), jamais reconstruit ici.
  const wa = (langue === 'darija' ? rendu?.wa_url_darija : rendu?.wa_url_fr) || null

  const copier = async () => {
    if (!message) return
    try {
      await navigator.clipboard.writeText(message)
      toastSuccess('Message copié.')
    } catch {
      console.warn('MessageVisiteDialog (copier) : best-effort — le presse-papier peut être indisponible (contexte non sécurisé, permission refusée) : aucune action bloquante à proposer.')
    }
  }

  const ouvrirWhatsApp = () => {
    if (!wa) return
    // Le clic humain d'abord (le message est déjà écrit) ; la trace suit, en
    // best-effort : elle ne bloque jamais l'ouverture déjà faite.
    window.open(wa, '_blank', 'noopener')
    if (source === 'serveur' && visiteId) {
      // AVIS12 — journalisé côté serveur APRÈS l'ouverture, best-effort.
      Promise.resolve()
        .then(() => api.post(`/visites/visites/${visiteId}/messages-client/${type}/journaliser/`, { langue }))
        .catch(() => {})
      onOpenChange(false)
      return
    }
    if (typeof crmApi.journaliserMessageVisiteOuvert === 'function') {
      const payload = { cle, langue }
      if (etapeId != null) payload.etape = etapeId
      Promise.resolve()
        .then(() => crmApi.journaliserMessageVisiteOuvert(leadId, payload))
        .catch(() => {
          // best-effort — WhatsApp est déjà ouvert ; une trace manquée ne
          // doit jamais gêner la commerciale (la touche reste à faire).
        })
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{(visiteId && TITRES_TYPE[type]) || TITRES[cle] || TITRE_DEFAUT}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <Spinner />
        ) : erreur ? (
          <p className="text-sm text-muted-foreground">{erreur}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {rendu?.corps_darija && (
              <div className="flex gap-1.5" role="group" aria-label="Langue du message">
                <ChoixSobres.Provider value>
                  {[['fr', 'Français'], ['darija', 'Darija']].map(([code, libelle]) => (
                    <BoutonChoix
                      key={code} type="button" size="sm" choisi={langue === code} aria-pressed={langue === code}
                      onClick={() => setLangue(code)}
                    >
                      {libelle}
                    </BoutonChoix>
                  ))}
                </ChoixSobres.Provider>
              </div>
            )}
            {/* Darija = écriture arabe, de droite à gauche — même garde que
                `ToucheMessageDialog.jsx` (incident du 07/09). */}
            <div
              className={`whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-sm${langue === 'darija' ? ' text-right' : ''}`}
              dir={langue === 'darija' ? 'rtl' : 'auto'}
              lang={langue === 'darija' ? 'ar' : 'fr'}
            >
              {message || '…'}
            </div>
            {rendu && !wa && (
              <p className="text-sm text-destructive">
                Aucun numéro WhatsApp exploitable : le message ne peut pas être ouvert dans WhatsApp.
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fermer</Button>
          <Button variant="outline" onClick={copier} disabled={!message}>
            <Copy className="mr-1 size-4" aria-hidden="true" />
            Copier
          </Button>
          <Button onClick={ouvrirWhatsApp} disabled={!wa}>
            <Send className="mr-1 size-4" aria-hidden="true" />
            {source === 'serveur' ? 'Envoyer sur WhatsApp' : 'Ouvrir WhatsApp'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
