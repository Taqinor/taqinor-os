import { useRef, useState } from 'react'
import { Check, ChevronLeft, Circle, CloudUpload, FileText } from 'lucide-react'
import installationsApi from '../../../api/installationsApi'
import ApercuWhatsAppDialog from '../../../components/ApercuWhatsAppDialog'
import MicDicteeButton from '../../../components/MicDicteeButton'
import { waHref } from '../../../lib/contactLinks'
import { apiErrorMessage } from '../../../lib/apiError'
import { withOfflineFallback, FIELD_OPS } from '../offline/fieldOutbox'
import { useFieldOutbox } from '../offline/useFieldOutbox'

/* ACHT1361 — téléphone « Fin de journée » (maquette TelPhotos.dc.html, 390 × 844),
   ouverte depuis « Ma journée ». Le compte rendu se remplit seul depuis
   `bilan_du_jour` (contrat ma_tournee_journee) : `null` se lit « à renseigner »,
   la durée sur site est omise sans heures DÉCLARÉES (jamais « 0 h 00 »).
   Rien de neuf côté serveur : la note passe par le geste « noter » du chantier
   (relue dans son fil), le retour au dépôt par l'opération hors ligne existante
   (`intervention.retour`), l'envoi au client par le lien public du compte rendu
   + l'aperçu WhatsApp. Le choix de 3 photos pour le client attend la décision
   ACHT1903 : il n'est pas rendu. Aucun prix. */
const A_RENSEIGNER = 'à renseigner'
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
const heure = (iso) => (iso ? new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : null)

function Chiffre({ valeur, libelle }) {
  return (
    <div className="ch-fin__chiffre">
      {valeur == null ? <span className="ch-fin__vide">{A_RENSEIGNER}</span> : <span className="ch-fin__nombre">{valeur}</span>}
      <span className="ch-fin__libelle">{libelle}</span>
    </div>
  )
}

function Ligne({ fait, children }) {
  const Icone = fait ? Check : Circle
  return (
    <li className="ch-fin__ligne" data-fait={fait || undefined}>
      <Icone className="size-[18px] shrink-0" role="img" aria-label={fait ? 'fait' : 'pas terminé'} />
      <span>{children}</span>
    </li>
  )
}

function EtatEnvoi() {
  const { online, pending, pendingPhotos, failed, flushing } = useFieldOutbox()
  const n = pending + pendingPhotos
  const texte = failed.length > 0 ? `${pluriel(failed.length, 'envoi')} en échec : ils restent sur le téléphone.`
    : flushing ? 'Envoi en cours…'
      : n > 0 && !online ? `${pluriel(n, 'envoi')} partiront dès qu'il y a du réseau.`
        : n > 0 ? `${pluriel(n, 'envoi')} en attente.` : online ? 'Tout est envoyé.' : 'Hors ligne : rien en attente.'
  // fin-tel — « Tout est envoyé » se lit en couleur neutre/ok, jamais en alerte.
  const etat = failed.length > 0 ? 'echec' : n > 0 || flushing ? 'attente' : 'ok'
  const Icone = etat === 'ok' ? Check : CloudUpload
  return (
    <section role="status" className="ch-fin__etat" data-etat={etat} data-echec={failed.length > 0 || undefined}>
      <Icone className="size-[22px] shrink-0" aria-hidden="true" />
      <span><strong>{texte}</strong>{n > 0 && ' Rien n’est perdu.'}</span>
    </section>
  )
}

export default function FinDeJournee({ stop, date, indiceStatut, onRetour, onTerminee }) {
  const [note, setNote] = useState('')
  // fin-tel — le mot parti reste lu en écho (« Votre mot pour demain : … »).
  const [motGarde, setMotGarde] = useState(null)
  const [busy, setBusy] = useState(false)
  const [refus, setRefus] = useState(null)
  const [enFile, setEnFile] = useState(false)
  const [apercu, setApercu] = useState(null)
  // fix-tel S2 — la journée est terminée (ici ou déjà côté serveur) ; le
  // verrou empêche un second « retour » sur un double appui.
  const [termine, setTermine] = useState(false)
  const verrou = useRef(false)
  const b = stop.bilan_du_jour ?? {}
  const ck = b.checklist
  const duree = b.duree_sur_site_min
  const jour = date ? new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)) : null
  const retourLe = heure(stop.retour_depot_le)
  const fini = termine || !!retourLe

  const terminer = async () => {
    if (verrou.current) return
    verrou.current = true
    setBusy(true); setRefus(null)
    try {
      const texte = note.trim()
      if (texte) {
        const corps = `Un mot pour demain : ${texte}`
        try {
          await (stop.installation ? installationsApi.noter(stop.installation, corps) : installationsApi.noterIntervention(stop.id, corps))
          setMotGarde(texte)
          setNote('')
        } catch (err) {
          setRefus(`Un mot pour demain : note non enregistrée (${apiErrorMessage(err, 'réseau indisponible')}). Le texte reste ici.`)
        }
      }
      const r = await withOfflineFallback(() => installationsApi.retourDepot(stop.id), FIELD_OPS.RETOUR, { intervention: stop.id })
      setEnFile(!!r?.queued)
      setTermine(true)
      onTerminee?.(stop)
    } catch (err) {
      verrou.current = false
      setRefus(`Retour au dépôt non enregistré : ${apiErrorMessage(err, 'réessayez')}.`)
    } finally { setBusy(false) }
  }

  const envoyerCompteRendu = async () => {
    setRefus(null)
    try {
      const r = await installationsApi.getLienRapportIntervention(stop.id)
      const url = r?.data?.url ?? r?.data?.path
      if (!url) {
        setRefus('Le lien du compte rendu n’est pas disponible pour cette intervention : prévenez votre responsable.')
        return
      }
      const message = `Bonjour, voici le compte rendu de notre intervention : ${url}`
      // ACRM50 : le lien WhatsApp vient du serveur, qui refuse (409) un client opposé.
      setApercu({ message, url, wa_url: r?.data?.wa_url ?? '' })
    } catch (err) {
      setRefus(err?.response?.status === 409
        ? apiErrorMessage(err, 'Ce client a demandé à ne plus être contacté.')
        : err?.response?.status === 403
        ? 'Vous n’avez pas le droit d’envoyer ce compte rendu au client : demandez à votre responsable.'
        : `Compte rendu : lien non disponible (${apiErrorMessage(err, 'réseau indisponible')}).`)
    }
  }

  return (
    <div className="chantiers-v2 ch-fin">
      <header className="ch-fin__entete">
        <button type="button" className="ch-fin__retour" aria-label="Retour à Ma journée" onClick={onRetour}>
          <ChevronLeft className="size-[22px]" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="ch-fin__titre">Fin de journée</h1>
          <span className="ch-fin__sous">{stop.client_nom || stop.installation_reference || '—'}</span>
        </div>
        {jour && <span className="ch-fin__jour">{jour}</span>}
      </header>

      <main className="ch-fin__corps">
        <section aria-label="Aujourd'hui" className="ch-fin__carte">
          <div className="ch-fin__tete">
            <h2 className="ch-fin__h2">Aujourd'hui</h2>
            <span className="ch-fin__note">rempli par l'appli</span>
          </div>
          <div className="ch-fin__chiffres">
            <Chiffre valeur={b.panneaux_poses} libelle="panneaux posés" />
            <Chiffre valeur={b.photos} libelle="photos" />
            {duree != null && (
              <div className="ch-fin__chiffre">
                <span className="ch-fin__nombre"><span>{Math.floor(duree / 60)}</span><span className="ch-fin__h"> h </span><span>{String(duree % 60).padStart(2, '0')}</span></span>
                <span className="ch-fin__libelle">sur site</span>
              </div>)}
          </div>
          <ul className="ch-fin__lignes">
            <Ligne fait={ck != null && ck.faits === ck.total}>
              Check-list du chantier : <strong>{ck ? `${ck.faits} sur ${ck.total}` : A_RENSEIGNER}</strong>
            </Ligne>
            <Ligne fait={b.series_jour > 0}>Numéros de série relevés aujourd'hui : <strong>{b.series_jour ?? A_RENSEIGNER}</strong></Ligne>
            <Ligne fait={false}>
              <strong>{b.series_total ?? A_RENSEIGNER}</strong> numéros relevés · total <strong>{stop.series?.total ?? A_RENSEIGNER}</strong>
            </Ligne>
          </ul>
        </section>

        <section aria-label="Un mot pour demain" className="ch-fin__carte ch-fin__mot">
          <h2 className="ch-fin__h2">Un mot pour demain</h2>
          {motGarde ? (
            <p className="ch-fin__echo">Votre mot pour demain&nbsp;: «&nbsp;{motGarde}&nbsp;»</p>
          ) : (
            <div className="ch-fin__saisie">
              <textarea aria-label="Note pour l'équipe de demain" rows={2} value={note}
                placeholder="Ce qui reste à faire, ce qu'il faut prévoir…" onChange={(e) => setNote(e.target.value)} />
              {/* fin-tel — « Dicter » a un libellé visible sous le micro. Le micro se
                  masque seul sans dictée ; le libellé le suit en CSS (:has), sans
                  dupliquer la détection (surface TERRAIN, cf. EZ15). */}
              <span className="ch-fin__dictee">
                <MicDicteeButton className="ch-fin__dicter" onTexte={(t) => setNote((n) => (n ? `${n} ${t}` : t))} />
                <span className="ch-fin__dictee-libelle" aria-hidden="true">Dicter</span>
              </span>
            </div>)}
        </section>

        {refus && <p role="alert" className="ch-fin__refus">{refus}</p>}
        {/* fix-tel S2 — écran plein : le statut non appliqué automatiquement
            (EZ6, no-op silencieux) reste dit ici, jamais en toast rouge. */}
        {indiceStatut && <p role="status" className="ch-fin__indice">{indiceStatut}</p>}
        <EtatEnvoi />
      </main>

      <footer className="ch-fin__pied">
        <button type="button" className="ch-fin__or" disabled={busy || fini} onClick={terminer}>
          <Check className="size-5" aria-hidden="true" /> {fini ? 'Journée terminée' : 'Terminer la journée'}
        </button>
        {/* fix-tel S2 — confirmation visible après l'appui (envoyée ou en file). */}
        {termine ? (
          <p role="status" className="ch-fin__confirme" data-en-file={enFile || undefined}>
            {/* fin-tel — un constat, pas un bouton : icône + texte, sans cadre. */}
            {enFile ? <CloudUpload className="size-5 shrink-0" aria-hidden="true" />
              : <Check className="size-5 shrink-0" aria-hidden="true" />}
            {enFile ? 'Journée terminée, en attente d’envoi : elle part dès qu’il y a du réseau.'
              : 'Journée terminée, envoyée.'}
          </p>
        ) : (
          <p className="ch-fin__aide">
            {retourLe ? `Retour au dépôt enregistré à ${retourLe}.`
              : 'Enregistre votre retour au dépôt et le mot pour demain.'}
          </p>)}
        {/* Action SECONDAIRE, une fois la journée terminée (2 gestes : lien + WhatsApp). */}
        {fini && (
          <button type="button" className="ch-fin__secondaire" onClick={envoyerCompteRendu}>
            <FileText className="size-5" aria-hidden="true" /> Envoyer le compte rendu au client
          </button>)}
      </footer>

      <ApercuWhatsAppDialog apercu={apercu} titre="Envoyer le compte rendu"
        description={waHref(stop.contact_site_telephone) ? 'Au contact sur site, par WhatsApp. Rien ne part sans vous.' : 'Choisissez le contact dans WhatsApp. Rien ne part sans vous.'}
        onFermer={() => setApercu(null)}
        onOuvrir={() => { window.open(apercu.wa_url, '_blank', 'noopener'); setApercu(null) }} />
    </div>
  )
}
