// AVIS150 — pré-visite à distance (contrat `visite_pre_visite.json`).
// Nouveau fichier car : panneau autonome partagé par l'écran terrain
// (VisiteWizardPage) et la revue du bureau (VisiteBureauEtudesPage).
//
// Le commercial crée un lien PUBLIC (14 jours, révocable) et l'envoie au
// client en un toucher WhatsApp, en français ou en darija (D-VIS-3 : rien ne
// part tout seul). Le client y photographie compteur, tableau et toit et
// répond à 4 questions ; ses photos sont listées ici avec la mention
// « Photo du client » — jamais confondues avec celles du terrain, et elles
// ne remplissent aucun emplacement (le serveur en décide).
import { useCallback, useEffect, useState } from 'react'
import { Camera, Copy, MessageCircle } from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import { Button, Card } from '../../ui'
import { toast } from '../../ui/confirm'
import { formatDateTime } from '../../lib/format'

const DEMANDE_LABEL = {
  compteur: 'Compteur',
  tableau: 'Tableau électrique',
  toiture: 'Toit',
}
const STATUTS_OUVERTS = ['brouillon', 'en_cours', 'a_refaire']

function messageErreur(err, defaut) {
  const erreurs = err?.response?.data?.erreurs
  if (erreurs && typeof erreurs === 'object') {
    const premier = Object.values(erreurs)[0]
    if (premier) return Array.isArray(premier) ? premier.join(' ') : String(premier)
  }
  return defaut
}

async function copier(texte, quoi) {
  try {
    await navigator.clipboard.writeText(texte)
    toast.success(`${quoi} copié.`)
  } catch {
    toast.error('Copie impossible — sélectionnez le texte à la main.')
  }
}

export default function PreVisitePanel({ visiteId, statut, lectureSeule = false }) {
  const [etat, setEtat] = useState(null)
  const [occupe, setOccupe] = useState(false)

  const charger = useCallback(() => {
    // Un état illisible (réseau, droit) masque le panneau : jamais un bouton
    // « Demander des photos » qui échouerait ensuite.
    Promise.resolve()
      .then(() => visitesApi.getPreVisite(visiteId))
      .then((r) => setEtat(r?.data?.photos ? r.data : 'indisponible'))
      .catch(() => setEtat('indisponible'))
  }, [visiteId])

  useEffect(() => { charger() }, [charger])

  const agir = async (appel, succes) => {
    setOccupe(true)
    try {
      const r = await appel()
      setEtat(r.data)
      if (succes) toast.success(succes)
    } catch (err) {
      toast.error(messageErreur(err, 'Action impossible — réessayez.'))
    } finally {
      setOccupe(false)
    }
  }

  if (etat === null || etat === 'indisponible') return null
  const { lien, photos, reponses, message } = etat
  const ouverte = STATUTS_OUVERTS.includes(statut)
  // Revue du bureau : rien à montrer tant que le client n'a rien envoyé.
  if (lectureSeule && photos.length === 0 && reponses.length === 0) return null

  const ouvrirWhatsApp = (langue) => {
    // Journalisé au chatter du lead : « ouvert », jamais « envoyé ».
    visitesApi.journaliserPreVisite(visiteId, langue).catch(() => {})
  }

  return (
    <Card className="mt-3 p-3" data-testid="pre-visite-panel">
      <div className="flex items-start gap-2">
        <Camera className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Pré-visite par le client</p>
          <p className="text-xs text-muted-foreground">
            Le client photographie son compteur, son tableau et son toit, et répond à 4 questions, avant votre passage.
          </p>
        </div>
      </div>

      {!lectureSeule && !lien && ouverte && (
        <Button
          type="button" className="mt-2 min-h-12 w-full sm:w-auto"
          disabled={occupe}
          onClick={() => agir(() => visitesApi.creerPreVisite(visiteId), 'Lien de pré-visite prêt.')}
        >
          Demander des photos au client
        </Button>
      )}

      {!lectureSeule && lien && (
        <div className="mt-2 space-y-2">
          <p className="text-xs" role="status">
            Lien valable jusqu’au {formatDateTime(lien.expires_at)}
            {lien.ouvert_le ? ` · ouvert par le client le ${formatDateTime(lien.ouvert_le)}` : ' · pas encore ouvert'}
            {lien.reponses_le ? ` · réponses reçues le ${formatDateTime(lien.reponses_le)}` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            {message?.wa_url_fr && (
              <Button asChild className="min-h-12">
                <a href={message.wa_url_fr} target="_blank" rel="noreferrer" onClick={() => ouvrirWhatsApp('fr')}>
                  <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp (français)
                </a>
              </Button>
            )}
            {message?.wa_url_darija && (
              <Button asChild variant="outline" className="min-h-12">
                <a href={message.wa_url_darija} target="_blank" rel="noreferrer" onClick={() => ouvrirWhatsApp('darija')}>
                  <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp (darija)
                </a>
              </Button>
            )}
            <Button type="button" variant="outline" className="min-h-12" onClick={() => copier(lien.url, 'Lien')}>
              <Copy className="size-4" aria-hidden="true" /> Copier le lien
            </Button>
            {message?.corps_fr && (
              <Button type="button" variant="outline" className="min-h-12" onClick={() => copier(message.corps_fr, 'Message')}>
                <Copy className="size-4" aria-hidden="true" /> Copier le message
              </Button>
            )}
          </div>
          {!message?.wa_url_fr && (
            <p className="text-xs text-muted-foreground">
              Pas de numéro WhatsApp joignable pour ce client : copiez le message et envoyez-le vous-même.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button" variant="ghost" className="min-h-12" disabled={occupe}
              onClick={() => agir(() => visitesApi.creerPreVisite(visiteId, { regenerer: true }), 'Nouveau lien créé ; l’ancien ne marche plus.')}
            >
              Nouveau lien
            </Button>
            <Button
              type="button" variant="ghost" className="min-h-12" disabled={occupe}
              onClick={() => agir(() => visitesApi.revoquerPreVisite(visiteId), 'Lien coupé : le client ne peut plus l’ouvrir.')}
            >
              Couper le lien
            </Button>
          </div>
        </div>
      )}

      {photos.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium">Photos envoyées par le client ({photos.length})</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {photos.map((p) => (
              <figure key={p.id} className="w-20">
                <a href={p.url} target="_blank" rel="noreferrer">
                  <img
                    src={p.url} alt={`Photo du client — ${DEMANDE_LABEL[p.demande] ?? p.slot_code}`}
                    className="size-20 rounded-md border border-border object-cover"
                  />
                </a>
                <figcaption className="text-[11px] leading-tight">
                  Photo du client · {DEMANDE_LABEL[p.demande] ?? p.slot_code}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      {reponses.length > 0 && (
        <dl className="mt-3 space-y-1 text-xs" data-testid="pre-visite-reponses">
          {reponses.map((r) => (
            <div key={r.code}>
              <dt className="text-muted-foreground">{r.question}</dt>
              <dd className="font-medium">{r.reponse}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}
