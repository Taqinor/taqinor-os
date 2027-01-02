// La barre de gestes d'une ligne de relance (boutons et raisons grisées) :
// AFFICHAGE seul, sans état. Chaque geste vient de `RelanceEtapeRow.jsx`, qui
// ne la rend que sur une ligne active dont aucun panneau n'est ouvert.
import {
  Check, SkipForward, Phone, MessageCircle, Clock3,
  Mail, Paperclip,
} from 'lucide-react'
import { Button } from '../../../ui'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'
import { gesteVisible } from './parcours'
import LienFiche from './LienFiche'
import { useNumeroACorriger } from './numeroACorriger'

// Le type d'étape de la table qui porte un bouton de plus à côté de « Fait » :
// « Créer le devis » (devis). Identifiant de `parcours_suivi.json`. « Planifier
// la visite » n'est plus un bouton : les réponses « Oui, la date est calée » et
// « Visite d'abord » l'ouvrent ET clôturent l'étape (le bouton, lui, ne clôturait rien).
const CLE_ETAPE_DEVIS = 'devis'

export default function BarreGestes({
  etape, type, busy, navigate, ancre, carteDoree, toucheEmail, toucheMessage,
  faitVerrouille, sauterVerrouille, gestesSurLigne = [],
  ouvrirPanneauAppel, onOuvrirMessage, setTexteOuvert, setPanel, setParAppel,
}) {
  // VISCAD6-B — l'étape de filet « devis parti » porte une action de plus
  // (« Créer le devis »).
  const estEtapeDevis = type.id === CLE_ETAPE_DEVIS
  // L5S-189 — numéro à corriger : plus d'appel dessus, « Corriger le numéro » à sa place.
  const numeroSignale = useNumeroACorriger(etape)
  // CAD82 — un bouton désactivé DIT pourquoi (règle fondateur du 08/09 : le
  // champ fautif, le message exact). Deux causes, jamais confondues : le
  // numéro est MASQUÉ par les droits du rôle (`lead_pii_masquee`, servi par le
  // serveur) ou il n'y a AUCUN numéro sur la fiche.
  const raisonSansNumero = (geste) => (etape.lead_pii_masquee
    ? `« ${geste} » : numéro masqué — votre rôle n’a pas le droit de voir les coordonnées client (client_pii_voir).`
    : `« ${geste} » : aucun numéro de téléphone sur la fiche du lead.`)
  const sansTelephone = !etape.lead_telephone
  // Garde SYMÉTRIQUE : WhatsApp n'est plus un aller-retour réseau vers une
  // impasse que la ligne connaissait déjà (sauf touche e-mail, dont le bouton
  // ouvre le texte en place — aucun numéro requis).
  const oppose = !toucheEmail && !!etape.lead_ne_plus_contacter
  const sansNumeroWhatsApp = !toucheEmail && !(etape.lead_whatsapp || etape.lead_telephone)

  // L5S-286 — un geste déjà sur la ligne, au-dessus, ne se montre pas une seconde fois ici. Il reste dans la page,
  // caché : la ligne le presse pour ouvrir son panneau.
  const double = (code) => gestesSurLigne.includes(code)

  return (
    <>
      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
        {numeroSignale ? etape.lead && (
          <Button asChild size="sm" variant="outline" hidden={double('corriger')}>
            <LienFiche etape={etape}>Corriger le numéro</LienFiche>
          </Button>
        ) : (
          <Button
            size="sm" variant="outline" disabled={busy || !etape.lead_telephone} hidden={double('appeler')}
            onClick={ouvrirPanneauAppel} data-aide={ancre('noter-appel')}
            title="Ouvre le script et les questions avant de composer le numéro."
          >
            <Phone className="size-3.5" /> Appeler
          </Button>
        )}
        {/* CAD78 — une touche e-mail ne dit plus « WhatsApp » et n'ouvre plus
            la modale WhatsApp : son bouton déplie le texte de l'e-mail. */}
        {toucheEmail ? (
          <Button
            size="sm" variant="outline" disabled={busy} hidden={double('email')}
            onClick={() => setTexteOuvert(true)}
          >
            <Mail className="size-3.5" /> E-mail
          </Button>
        ) : !oppose && (
          <Button
            size="sm" variant="outline" disabled={busy || sansNumeroWhatsApp} hidden={double('whatsapp')}
            onClick={() => onOuvrirMessage(etape)} data-aide={ancre('envoyer-whatsapp')}
          >
            <MessageCircle className="size-3.5" /> WhatsApp
          </Button>
        )}
        <Button
          size="sm" variant="outline" disabled={busy} hidden={double('reporter')}
          onClick={() => setPanel('reporter')} data-aide={ancre('fixer-rappel')} data-geste="reporter"
        >
          <Clock3 className="size-3.5" /> Reporter
        </Button>
        {/* CAD101 — le client a envoyé sa facture / son adresse / sa
            localisation : UN geste, sur toute touche ouverte (même à
            venir — c'est un événement réel, pas une coche anticipée). */}
        {/* « Pièce reçue » : retiré des types listés par le geste `piece_recue`
            de la table (`masque_sur` : suivi après devis, tâches qui ne
            l'attendent pas). */}
        {gesteVisible('piece_recue', type) && (
          <Button
            size="sm" variant="outline" disabled={busy}
            onClick={() => setPanel('piece')} data-geste="piece"
          >
            <Paperclip className="size-3.5" /> Pièce reçue
          </Button>
        )}
        {/* VISCAD6-B (fondateur 24/09/2026) — sur l'étape de filet « devis
            parti » SEULE, « Créer le devis » rend la touche actionnable au
            lieu de la laisser en texte inerte : créer le devis tout de
            suite (même chemin que `LeadWorkspace.jsx` — `navigate` peut
            manquer en mode compact/frise, l'ancre `href` reste un repli
            qui navigue vraiment). La visite se planifie par les réponses
            « Visite d'abord » / « Oui, la date est calée ». */}
        {estEtapeDevis && (
          <Button asChild size="sm" variant="outline">
            <a
              href={`/ventes/devis/nouveau?lead=${encodeURIComponent(etape.lead)}`}
              onClick={(e) => {
                if (!navigate) return
                e.preventDefault()
                navigate(`/ventes/devis/nouveau?lead=${encodeURIComponent(etape.lead)}`)
              }}
            >
              Créer le devis
            </a>
          </Button>
        )}
        {/* CAD44 — sur une touche À VENIR, « Fait » (et « Sauter », qui
            clôt la touche comme lui) restent verrouillés : on ne coche pas
            un geste qui n'a pas eu lieu. SUIVI-BLOCAGE — sauf une TÂCHE
            (devis, planifier, décider) et un message DÉJÀ ouvert depuis
            l'ERP (`faitVerrouille`/`sauterVerrouille`, calculés par la ligne). */}
        {!sauterVerrouille && (
          <Button
            size="sm" variant="outline" disabled={busy}
            onClick={() => setPanel('sauter')} data-geste="sauter"
          >
            <SkipForward className="size-3.5" /> Sauter
          </Button>
        )}
        {!faitVerrouille && (
          <Button size="sm" variant={carteDoree ? 'outline' : 'default'} disabled={busy}
            onClick={() => { setParAppel(false); setPanel('fait') }}>
            <Check className="size-3.5" /> Fait
          </Button>
        )}
      </div>
      {/* CAD82 — sous chaque bouton désactivé, sa raison exacte (numéro
          absent vs droits PII), jamais un bouton mort sans cause. */}
      {sansTelephone && (
        <p className="mt-1 text-right text-xs text-muted-foreground" data-testid="raison-appeler">
          {raisonSansNumero('Appeler')}
        </p>
      )}
      {(oppose || sansNumeroWhatsApp) && (
        <p className="mt-1 text-right text-xs text-muted-foreground" data-testid="raison-whatsapp">
          {oppose ? RAISON_WHATSAPP_OPPOSE : raisonSansNumero('WhatsApp')}
        </p>
      )}
      {faitVerrouille && (
        <p className="mt-1 text-right text-xs text-muted-foreground" data-testid="touche-en-avance">
          Étape à venir : appeler, écrire ou reporter dès maintenant — « Fait » s’ouvrira à son échéance,
          ou dès que le geste est fait{toucheMessage
            ? ' (message ouvert depuis l’ERP).'
            : ' (appel passé : « Appeler », puis « Saisir l’issue de l’appel »).'}
        </p>
      )}
    </>
  )
}
