// Deux sous-composants de la ligne de relance (`RelanceEtapeRow.jsx`) : le
// badge de statut et le texte d'une touche lu sans ouvrir WhatsApp.
import { useEffect, useState } from 'react'
import { Copy, Mail } from 'lucide-react'
import { Badge, Button } from '../../../ui'
import { toastInfo } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import { refusConflit } from '../../../lib/apiError'
import BasculeReplie from './BasculeReplie'
import { libelleFaiteParPlanification } from './visiteGuidance'
import { heureTraite } from './brouillonTouche'
import { mentionRetard } from './libellesSuivi'

// MRY31 — badge de statut de l'écran de suivi (tous statuts confondus,
// jamais juste les étapes à faire du widget/de la frise).
// CKP1/CKP4 (fondateur 2026-09-10, « vérité des sautées ») — SAUTEE reste
// EXCLUSIVEMENT l'action humaine `sauter` (qui/quand affichés en clair) ;
// ANNULEE est un arrêt du MOTEUR (`arreter_cadence`, reprises…) — jamais
// confondue avec un saut humain, jamais d'auteur (traite_par = null côté
// serveur), seulement le motif conservé en note.
export function StatutBadge({ etape }) {
  if (etape.statut === 'fait') {
    const heure = heureTraite(etape.traite_le)
    const qui = etape.traite_par_nom
    return (
      <Badge tone="success">
        Fait{heure ? ` · ${heure}` : ''}{qui ? ` · ${qui}` : ''}
      </Badge>
    )
  }
  if (etape.statut === 'sautee') {
    const heure = heureTraite(etape.traite_le)
    const qui = etape.traite_par_nom
    return (
      <Badge tone="neutral">
        Sautée{qui ? ` · ${qui}` : ''}{heure ? ` · ${heure}` : ''}
      </Badge>
    )
  }
  if (libelleFaiteParPlanification(etape)) return <Badge tone="success">{libelleFaiteParPlanification(etape)}</Badge>
  if (etape.statut === 'annulee') {
    return (
      <Badge tone="outline">
        Annulée automatiquement{etape.note ? ` · ${etape.note}` : ''}
      </Badge>
    )
  }
  if (etape.overdue) return <Badge tone="danger">{mentionRetard(etape)}</Badge>
  return <Badge tone="outline">À faire</Badge>
}

// CAD78 — le TEXTE d'une touche lu SANS ouvrir WhatsApp : le texte d'une
// touche e-mail (CAD152 : le script d'une touche d'APPEL vit désormais dans
// `PanneauScriptAppel`, qui le lit par le même GET et y ajoute les questions).
// Bulle DÉPLIABLE au-dessus des boutons (patron « Proposer la visite »
// qui montre déjà son propre script) : le rendu est le MÊME que celui du
// message (`getRelanceEtapeMessage`, forme `relance_etape_message` — le
// serveur ne filtre pas par canal), lu à la demande, par une LECTURE pure :
// aucun POST `/whatsapp/`, donc aucun faux « WhatsApp ouvert » qui horodaterait
// un premier contact (MRY19). « Copier » pour le coller où il faut.
// CAD176 — `destinataire` (contrat `relance_etape_v2`, `lead_email`) : avant,
// le panneau rendait un texte SANS dire à quelle adresse il s'adresse — le
// bouton « E-mail » ouvrait le texte sans destinataire ni lien `mailto:`.
// Chaîne vide masquée (`client_pii_voir`) ou fiche sans adresse : même
// distinction que le téléphone (CAD82), affichée en clair plutôt qu'omise.
// CIQ507 — la proposition est JOINTE à la main : rien n'est envoyé d'ici.
const JOINDRE_PDF = 'Joignez le PDF de la proposition avant d’envoyer.'

export function TexteDeTouche({ etape, titre, ouvert, onBasculer, destinataire }) {
  const [etat, setEtat] = useState({ chargement: false, rendu: null, erreur: false })

  // Lu à CHAQUE ouverture (un GET bon marché, toujours le texte du moment) —
  // même patron `queueMicrotask` que `ToucheMessageDialog` (règle react-hooks
  // v7 : aucun setState synchrone dans le corps de l'effet).
  useEffect(() => {
    let active = true
    if (!ouvert) return () => { active = false }
    if (typeof crmApi.getRelanceEtapeMessage !== 'function') {
      queueMicrotask(() => { if (active) setEtat({ chargement: false, rendu: null, erreur: true }) })
      return () => { active = false }
    }
    queueMicrotask(() => { if (active) setEtat((e) => ({ ...e, chargement: true, erreur: false })) })
    crmApi.getRelanceEtapeMessage(etape.id)
      .then((r) => { if (active) setEtat({ chargement: false, rendu: r?.data ?? null, erreur: false }) })
      .catch((err) => { if (active) setEtat({ chargement: false, rendu: null, erreur: refusConflit(err, 'Texte indisponible pour le moment.') }) })
    return () => { active = false }
  }, [ouvert, etape.id])

  // CIQ507 — « Copier » copie l'objet ET le corps d'un e-mail (l'objet n'existe
  // que sur une touche e-mail : `objet` vide hors e-mail).
  const copier = async () => {
    const corps = etat.rendu?.message
    if (!corps) return
    const objet = etat.rendu?.objet
    const texte = objet ? `Objet : ${objet}\n\n${corps}` : corps
    try {
      await navigator.clipboard.writeText(texte)
      toastInfo('Texte copié.')
    } catch {
      console.warn('RelanceEtapeRow (copier) : best-effort — presse-papier indisponible : le texte reste lisible.')
    }
  }

  const rendu = etat.rendu
  // Écriture de droite à gauche seulement quand le texte EST en darija/arabe
  // (jamais pour une version française partie en repli — CAD64).
  const rtl = Boolean(rendu) && !rendu.repli_langue && ['darija', 'ar'].includes(rendu.langue)

  return (
    <div className="mt-1.5 rounded-md border border-dashed border-border p-2" data-testid="texte-touche">
      <BasculeReplie ouvert={ouvert} onBasculer={onBasculer}>
        <span>{titre}</span>
      </BasculeReplie>
      {ouvert && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {destinataire !== undefined && (
            <p className="text-xs text-muted-foreground" data-testid="texte-touche-destinataire">
              Destinataire : {destinataire || 'aucune adresse e-mail sur la fiche'}
            </p>
          )}
          {etat.chargement && <p className="text-xs text-muted-foreground">Chargement du texte…</p>}
          {etat.erreur && (
            <p className="text-xs text-muted-foreground">
              {etat.erreur === true ? 'Texte indisponible pour le moment.' : etat.erreur}
            </p>
          )}
          {/* CIQ507 — l'OBJET de l'e-mail, construit par le serveur (CIQ506). */}
          {rendu?.objet && (
            <p className="text-xs text-foreground" data-testid="texte-touche-objet">
              Objet : <span className="font-medium">{rendu.objet}</span>
            </p>
          )}
          {rendu && (
            <>
              <p
                className={`whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-sm${rtl ? ' text-right' : ''}`}
                dir={rtl ? 'rtl' : 'auto'} lang={rtl ? 'ar' : 'fr'}
                data-testid="texte-touche-contenu"
              >
                {rendu.message || '—'}
              </p>
              {/* CIQ507 — touche e-mail : rappel de joindre le PDF, puis « Ouvrir
                  dans la messagerie » (`mailto_url` servi ; absent quand il vaut
                  `null` : fiche sans adresse ou rôle sans `client_pii_voir`).
                  Un lien, jamais un POST : rien n'est envoyé d'ici, la touche
                  reste à faire jusqu'à « Fait ». */}
              <p className="text-xs text-muted-foreground" data-testid="texte-touche-pdf">
                {JOINDRE_PDF}
              </p>
              <div className="flex flex-wrap justify-end gap-1.5">
                {rendu.mailto_url && (
                  <a
                    href={rendu.mailto_url} data-testid="ouvrir-messagerie"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
                  >
                    <Mail className="size-3.5" aria-hidden="true" /> Ouvrir dans la messagerie
                  </a>
                )}
                <Button type="button" size="sm" variant="outline" onClick={copier} disabled={!rendu.message}>
                  <Copy className="size-3.5" /> Copier
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
