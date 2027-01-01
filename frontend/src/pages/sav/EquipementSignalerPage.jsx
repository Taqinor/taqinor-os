/**
 * XSAV19 — Page PUBLIQUE « Signaler un problème » via QR équipement (aucun
 * login). Route /e/:token — autonome (pas de layout ERP), destination du QR
 * code imprimé sur l'étiquette de l'équipement (public_token, distinct du
 * jeton interne equipement_token). Même patron que PublicBookingPage
 * (XSAL17) : jeton imprévisible, message honnête si invalide, jamais de
 * fausse réussite.
 *
 * Champ caché `site_web` = honeypot anti-spam (jamais rempli par un humain) —
 * le serveur renvoie un 201 factice sans créer de ticket si rempli.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import api from '../../api/axios'
import { Button, Textarea, Input } from '../../ui'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { LienInvalide } from '../../components/sav/PagePublique'
import { SILENCIEUX, lienInconnu, pannePassagere } from '../../features/sav/pagePublique'

export default function EquipementSignalerPage() {
  const { token } = useParams()
  const [description, setDescription] = useState('')
  const [telephone, setTelephone] = useState('')
  const [photo, setPhoto] = useState(null)
  const [siteWeb, setSiteWeb] = useState('') // honeypot
  const [status, setStatus] = useState('form') // form | submitting | done | error
  const [error, setError] = useState(null)
  const [reference, setReference] = useState(null)
  const [photoError, setPhotoError] = useState(null)
  const [replay, setReplay] = useState(false)
  const [panne, setPanne] = useState(false)

  // XS-F18 — le lien se vérifie à l'ouverture. Seul un 404 retire le
  // formulaire : une vérification en panne n'empêche jamais de signaler.
  const [verification, setVerification] = useState('en_cours') // en_cours | finie | mort
  useEffect(() => {
    let alive = true
    api.get(`/public/sav/equipement/${token}/`, SILENCIEUX)
      .then(() => { if (alive) setVerification('finie') })
      .catch((err) => {
        if (alive) setVerification(lienInconnu(err) ? 'mort' : 'finie')
      })
    return () => { alive = false }
  }, [token])
  // Un signalement déjà enregistré reste annoncé quoi que dise la vérification.
  const invalide = status === 'invalid' || (verification === 'mort' && status !== 'done')
  const saisie = !invalide && status !== 'done'

  // VX169 — garde de navigation IN-APP (clic lien pendant la saisie).
  const dirty = status !== 'done' && Boolean(description || telephone || photo)
  useNavigationGuard(dirty)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!description.trim()) return
    setStatus('submitting')
    setError(null)
    setPhotoError(null)
    setPanne(false)
    try {
      const form = new FormData()
      form.append('description', description)
      if (telephone.trim()) form.append('telephone', telephone)
      if (siteWeb) form.append('site_web', siteWeb)
      if (photo) form.append('photo', photo)
      const res = await api.post(
        `/public/sav/equipement/${token}/signaler/`, form,
        { ...SILENCIEUX, headers: { 'Content-Type': 'multipart/form-data' } })
      setReference(res.data?.reference || null)
      // ASAV29 — le serveur répond 200 (et non 201) à un rejeu déjà accepté.
      setReplay(res.status === 200)
      setStatus('done')
    } catch (err) {
      // ASAV29 — refus de la photo (400 `photo`) : message du serveur sous le
      // champ, formulaire conservé.
      const photoMsg = err?.response?.data?.photo
      if (err?.response?.status === 400 && photoMsg) {
        setPhotoError(Array.isArray(photoMsg) ? photoMsg.join(' ') : String(photoMsg))
        setStatus('error')
        return
      }
      if (lienInconnu(err)) {
        setStatus('invalid')
        return
      }
      setPanne(pannePassagere(err))
      setError(pannePassagere(err)
        ? "Votre signalement n'est pas parti. Vérifiez votre connexion et réessayez dans un instant : rien de ce que vous avez saisi n'est perdu."
        : err.response.data?.detail || "Impossible d'envoyer votre signalement — réessayez.")
      setStatus('error')
    }
  }

  return (
    <div className="ui-root page" style={{ maxWidth: 480, margin: '40px auto' }}>
      <h2>Signaler un problème</h2>

      {invalide && (
        <>
          <LienInvalide />
          {description && (
            <div>
              <p>Ce que vous aviez écrit :</p>
              <p className="whitespace-pre-wrap">{description}</p>
            </div>
          )}
        </>
      )}

      {status === 'done' && replay && (
        <p role="status">
          Signalement déjà enregistré : {reference}
        </p>
      )}

      {status === 'done' && !replay && (
        <p role="status">
          Merci, votre signalement a bien été enregistré
          {reference ? ` (référence ${reference})` : ''}. Notre équipe SAV va
          le traiter et vous recontacter.
        </p>
      )}

      {saisie && (
        <form onSubmit={handleSubmit} noValidate>
          {verification === 'en_cours' && <p role="status">Vérification du lien…</p>}
          <p className="text-sm text-muted-foreground">
            Décrivez le problème rencontré avec cet équipement — notre équipe
            après-vente sera notifiée.
          </p>

          <label className="form-label" htmlFor="es-description">
            Description du problème
          </label>
          <Textarea
            id="es-description"
            className="form-control"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />

          <label className="form-label" htmlFor="es-telephone">
            Téléphone (optionnel)
          </label>
          <Input
            id="es-telephone"
            type="tel"
            className="form-control"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
          />

          <label className="form-label" htmlFor="es-photo">
            Photo (optionnel)
          </label>
          <input
            id="es-photo"
            type="file"
            accept="image/*"
            className="form-control"
            onChange={(e) => setPhoto(e.target.files?.[0] || null)}
          />
          {photoError && <p role="alert" className="page-error">{photoError}</p>}

          {/* Honeypot anti-spam — champ caché, invisible pour un humain. */}
          <input
            type="text"
            name="site_web"
            value={siteWeb}
            onChange={(e) => setSiteWeb(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
            aria-hidden="true"
          />

          {error && <p role="alert" className="page-error">{error}</p>}

          <Button type="submit" disabled={status === 'submitting' || !description.trim()}>
            {status === 'submitting' ? 'Envoi…'
              : panne ? 'Réessayer' : 'Envoyer le signalement'}
          </Button>
        </form>
      )}
    </div>
  )
}
