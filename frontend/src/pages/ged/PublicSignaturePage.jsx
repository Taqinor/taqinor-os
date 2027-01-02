/**
 * XGED1 / XGED2 — Cérémonie de signature électronique PUBLIQUE (sans login).
 *
 * Routes (hors coquille authentifiée) :
 *   /ged/signature/:token   — demande mono-signataire (jeton de la demande).
 *   /ged/signataire/:token  — un destinataire d'un circuit multi-signataires
 *                             (jeton PROPRE au destinataire).
 *
 * Déroulé : consulter le document → consentir (loi 53-05) → signer OU refuser.
 * ADOC67 — l'aperçu du document est servi PAR LE JETON (`apercu_url` du
 * payload : /api/django/ged/signature|signataire/<token>/document/, AllowAny) —
 * jamais par /ged/versions/ (authentifié, 401 en anonyme). Sans jeton valide : message honnête (jamais de faux
 * succès, jamais de fuite d'une autre société). Le mode « signataire » gère en
 * plus le code d'authentification extra (OTP) exigé avant la signature (ZGED2).
 *
 * Ne touche NI contrats.SignatureContrat NI /proposal (règle #4) : c'est la
 * signature GED, un système documentaire distinct.
 */
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { FileText } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button } from '../../ui/Button'
import { errMessage } from '../../features/ged/messageErreur'
import { useLanguePublique, useTextes } from '../../features/ged/public/langue'
import useEstTelephone from '../../hooks/useEstTelephone'
import PagePublique, { Carte, LienMort, PanneReseau } from './PagePublique'
import { etatDePanne, PANNES } from './panneReseau'

const SANS_RESEAU = 'Vérifiez votre connexion internet, puis réessayez. Votre lien marche toujours.'
/** Un geste qui n'a pas abouti : la connexion si c'est elle, sinon la raison du serveur. */
const echec = (err, defaut) => (!err?.response ? SANS_RESEAU : errMessage(err, defaut))

/** Ce que ce destinataire ne peut pas faire, dit AVANT qu'il ne remplisse la
    page : le serveur refuserait sa signature. */
function pourquoiPasSigner(demande) {
  if (demande?.role && demande.role !== 'signataire') {
    return 'Ce document vous est envoyé pour lecture. Vous n’avez rien à signer.'
  }
  if (demande?.role && demande.statut === 'en_attente') {
    return 'Une autre personne doit signer avant vous. Gardez ce lien et revenez un peu plus tard.'
  }
  return null
}

// Types de champ dont la VALEUR doit être saisie par le signataire (XGED3).
const CHAMP_SAISIE = new Set(['texte', 'date', 'case'])

export default function PublicSignaturePage({ mode = 'signature' }) {
  const { token } = useParams()
  const signataireMode = mode === 'signataire'

  // loading | panne | valid | invalid | done (« merci » : signé ou refusé, et seulement cela)
  const [status, setStatus] = useState('loading')
  const [demande, setDemande] = useState(null)
  const langue = useLanguePublique(demande?.langue)
  const { t } = langue
  const [error, setError] = useState(null)

  // Consentement + saisies.
  const [consentement, setConsentement] = useState(false)
  const [signatureTexte, setSignatureTexte] = useState(null) // null : le nom connu, tel quel
  const [valeursChamps, setValeursChamps] = useState({})
  const [motif, setMotif] = useState('')
  const [showRefus, setShowRefus] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // ZGED2 — code d'authentification extra (mode signataire uniquement).
  const [code, setCode] = useState('')
  const [codeEnvoye, setCodeEnvoye] = useState(false)

  /** Le lien ne sert plus : son `code` dit pourquoi. Seuls « signe » et « refuse »
      remercient ; tout autre (annulé, échu, clos, inconnu) dit que le lien est mort,
      sans rien garder du document ni du nom. */
  const finDuLien = useCallback((err) => {
    if (err?.response?.status !== 410) return false
    const code = err.response.data?.code
    const traitee = code === 'signe' || code === 'refuse'
    setDemande(traitee ? { statut: code } : null)
    setError(traitee ? null : errMessage(err, "Ce lien de signature n'est plus valable."))
    setStatus(traitee ? 'done' : 'invalid')
    return true
  }, [])

  const consulter = useCallback(async () => {
    const call = signataireMode
      ? gedApi.getSignatairePublique(token)
      : gedApi.getSignaturePublique(token)
    try {
      const res = await call
      setDemande(res.data)
      // Une demande déjà signée/refusée renvoie 200 en mode mono via son statut.
      const statut = res.data?.statut || res.data?.demande_statut
      if (statut === 'signe' || statut === 'refuse') {
        setStatus('done')
      } else {
        setStatus('valid')
      }
    } catch (err) {
      const panne = etatDePanne(err)
      if (panne) { setStatus(panne); return }
      if (finDuLien(err)) return
      setError(errMessage(err, 'Ce lien de signature est introuvable ou a expiré.'))
      setStatus('invalid')
    }
  }, [token, signataireMode, finDuLien])

  useEffect(() => {
    // `consulter` pilote lui-même `status` (valid/done/invalid) ; l'état initial
    // est déjà « loading », inutile de le réappliquer ici.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consultation au montage (D-ENF22)
    consulter()
  }, [consulter])

  const champs = demande?.champs || []
  const attente = pourquoiPasSigner(demande)
  const otpRequis = signataireMode && demande?.otp_requis

  const setValeurChamp = (id, v) =>
    setValeursChamps((prev) => ({ ...prev, [id]: v }))

  const envoyerCode = async () => {
    setError(null)
    try {
      const res = await gedApi.envoyerCodeSignataire(token)
      if (res?.data?.envoye) {
        setCodeEnvoye(true)
      } else {
        // ADOC64 — passerelle absente : le serveur a posé une dégradation
        // EXPLICITE (`otp_degrade`) ; on relit l'état réel de la cérémonie
        // (otp_requis redevenu faux) plutôt que d'afficher un faux champ code.
        if (res?.data?.detail) setError(res.data.detail)
        await consulter()
      }
    } catch (err) {
      if (!finDuLien(err)) setError(echec(err, 'Impossible d’envoyer le code — réessayez.'))
    }
  }

  const validerCode = async () => {
    setError(null)
    setSubmitting(true)
    try {
      const res = await gedApi.validerCodeSignataire(token, code.trim())
      setDemande(res.data)
    } catch (err) {
      if (!finDuLien(err)) setError(echec(err, 'Code invalide — réessayez.'))
    } finally {
      setSubmitting(false)
    }
  }

  const signer = async () => {
    if (!consentement) {
      setError('Vous devez consentir avant de signer.')
      return
    }
    // Les champs requis (XGED3) doivent être remplis.
    const manquant = champs.find(
      (c) => c.requis && CHAMP_SAISIE.has(c.type_champ)
        && !String(valeursChamps[c.id] ?? '').trim(),
    )
    if (manquant) {
      setError('Veuillez remplir tous les champs requis.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const payload = {
        consentement: true,
        signature_texte: signatureTexte?.trim() || (demande?.signataire_nom || demande?.nom || ''),
      }
      if (champs.length) payload.valeurs_champs = valeursChamps
      const call = signataireMode
        ? gedApi.signerSignataire(token, payload)
        : gedApi.signerPublique(token, payload)
      await call
      setStatus('done')
      setDemande((d) => ({ ...(d || {}), statut: 'signe' }))
    } catch (err) {
      if (!finDuLien(err)) setError(echec(err, 'La signature n’a pas pu être enregistrée.'))
    } finally {
      setSubmitting(false)
    }
  }

  const refuser = async () => {
    if (!motif.trim()) {
      setError('Merci d’indiquer un motif de refus.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const call = signataireMode
        ? gedApi.refuserSignataire(token, { motif: motif.trim() })
        : gedApi.refuserPublique(token, { motif: motif.trim() })
      await call
      setStatus('done')
      setDemande((d) => ({ ...(d || {}), statut: 'refuse' }))
    } catch (err) {
      if (!finDuLien(err)) setError(echec(err, 'Le refus n’a pas pu être enregistré.'))
    } finally {
      setSubmitting(false)
    }
  }

  const docNom = demande?.document_nom
  const apercuUrl = demande?.apercu_url
  const signataireNom = demande?.signataire_nom || demande?.nom

  return (
    <PagePublique langue={langue} titre={t('Signature électronique')}
      societe={demande?.societe} telephone={demande?.telephone}>
      {status === 'valid' && (
        <p className="text-sm text-muted-foreground">
          {t('Signature à valeur légale (loi 53-05). Consultez le document avant de signer.')}
        </p>
      )}

      {status === 'loading' && <p role="status">{t('Chargement…')}</p>}

      {PANNES.includes(status) && <PanneReseau etat={status} onReessayer={() => { setStatus('loading'); consulter() }} />}

      {status === 'invalid' && <LienMort raison={error} />}

      {status === 'done' && (
        <div role="status" className="page-card" style={{ marginTop: 16 }}>
          {(demande?.statut || demande?.demande_statut) === 'refuse'
            ? <p>{t('Vous avez refusé de signer ce document. Merci, votre décision a été enregistrée.')}</p>
            : <p>{signataireNom
              ? t('Merci {nom} ! Votre signature a bien été enregistrée.', { nom: signataireNom })
              : t('Merci ! Votre signature a bien été enregistrée.')}</p>}
        </div>
      )}

      {status === 'valid' && (
        <div style={{ marginTop: 16 }}>
          {docNom && (
            <p>
              {t('Document à signer :')} <strong><bdi>{docNom}</bdi></strong>
              {signataireNom ? <><br />{t('Destinataire :')} <strong><bdi>{signataireNom}</bdi></strong></> : null}
            </p>
          )}

          <DocumentApercu url={apercuUrl} mime={demande?.apercu_mime} />

          {error && <p role="alert" className="page-error">{t(error)}</p>}

          {/* ZGED2 — code d'authentification extra avant de débloquer la signature. */}
          {attente ? <Carte><p role="status">{t(attente)}</p></Carte> : otpRequis ? (
            <div className="page-card" style={{ marginTop: 16 }}>
              <p className="text-sm">
                {t('Un code de vérification est requis avant de signer.')}
              </p>
              {!codeEnvoye ? (
                <Button type="button" onClick={envoyerCode}>{t('Recevoir un code')}</Button>
              ) : (
                <div className="flex flex-col gap-2" style={{ marginTop: 8 }}>
                  <label className="form-label" htmlFor="ged-otp">{t('Code reçu')}</label>
                  <input
                    id="ged-otp"
                    className="form-control"
                    dir="ltr"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                  <Button type="button" onClick={validerCode} disabled={submitting || !code.trim()}>
                    {t(submitting ? 'Vérification…' : 'Valider le code')}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); signer() }} noValidate style={{ marginTop: 16 }}>
              {/* XGED3 — champs positionnés à remplir. */}
              {champs.filter((c) => CHAMP_SAISIE.has(c.type_champ)).map((c) => (
                <div key={c.id} style={{ marginBottom: 12 }}>
                  <label className="form-label" htmlFor={`champ-${c.id}`}>
                    {c.type_champ_ref_detail?.libelle || t(libelleChamp(c.type_champ))}
                    {c.requis ? ' *' : ''}
                  </label>
                  {c.type_champ === 'case' ? (
                    <input
                      id={`champ-${c.id}`}
                      type="checkbox"
                      checked={!!valeursChamps[c.id]}
                      onChange={(e) => setValeurChamp(c.id, e.target.checked ? '1' : '')}
                    />
                  ) : (
                    <input
                      id={`champ-${c.id}`}
                      type={c.type_champ === 'date' ? 'date' : 'text'}
                      className="form-control"
                      value={valeursChamps[c.id] ?? ''}
                      onChange={(e) => setValeurChamp(c.id, e.target.value)}
                      placeholder={c.type_champ_ref_detail?.placeholder || ''}
                    />
                  )}
                </div>
              ))}

              <div style={{ marginBottom: 12 }}>
                <label className="form-label" htmlFor="ged-sig-nom">
                  {t('Votre nom (apposé comme signature)')}
                </label>
                <input
                  id="ged-sig-nom"
                  className="form-control"
                  dir="auto"
                  value={signatureTexte ?? signataireNom ?? ''}
                  onChange={(e) => setSignatureTexte(e.target.value)}
                  placeholder={t('Prénom Nom')}
                />
              </div>

              <label className="flex min-h-11 items-center gap-3" style={{ marginBottom: 12 }}>
                <input
                  type="checkbox"
                  className="size-5 shrink-0"
                  checked={consentement}
                  onChange={(e) => setConsentement(e.target.checked)}
                />
                <span className="text-sm">
                  {t('Je consens à signer ce document par voie électronique et reconnais la valeur juridique de cette signature (loi 53-05).')}
                </span>
              </label>

              <div className="flex gap-2">
                <Button type="submit" disabled={submitting || !consentement}>
                  {t(submitting ? 'Signature…' : 'Signer le document')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRefus((v) => !v)}
                >
                  {t('Refuser')}
                </Button>
              </div>

              {showRefus && (
                <div className="page-card" style={{ marginTop: 16 }}>
                  <label className="form-label" htmlFor="ged-refus-motif">
                    {t('Motif du refus')}
                  </label>
                  <textarea
                    id="ged-refus-motif"
                    className="form-control"
                    dir="auto"
                    value={motif}
                    onChange={(e) => setMotif(e.target.value)}
                    rows={3}
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={refuser}
                    disabled={submitting || !motif.trim()}
                    style={{ marginTop: 8 }}
                  >
                    {t(submitting ? 'Envoi…' : 'Confirmer le refus')}
                  </Button>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </PagePublique>
  )
}

function libelleChamp(type) {
  return ({
    texte: 'Texte', date: 'Date', case: 'Case à cocher',
    signature: 'Signature', initiales: 'Initiales',
  })[type] || 'Champ'
}

/**
 * ADOC67 — Aperçu inline du document à signer, servi PAR LE JETON public
 * (URL fournie par le serveur dans le payload). <iframe> (PDF/texte) ou <img>
 * selon le mime ; sans URL, message honnête (jamais un écran cassé).
 */
function DocumentApercu({ url, mime }) {
  const t = useTextes()
  const telephone = useEstTelephone()
  if (!url) {
    return (
      <p className="text-sm text-muted-foreground" style={{ marginTop: 8 }}>
        {t('L’aperçu du document n’est pas disponible ; vous pouvez tout de même signer ci-dessous.')}
      </p>
    )
  }
  const cadre = { border: '1px solid var(--border, #ddd)', borderRadius: 6 }
  const image = String(mime || '').startsWith('image/')
  // Au téléphone, un PDF dans un cadre reste vide ou s'arrête à la page 1 : il s'ouvre en entier.
  const enCadre = !image && !telephone
  return (
    <div className="my-3 grid gap-2">
      {image && <img src={url} alt={t('Aperçu du document à signer')} style={{ maxWidth: '100%', ...cadre }} />}
      {enCadre && <iframe title={t('Aperçu du document')} src={url} style={{ width: '100%', height: 420, ...cadre }} />}
      <Button variant="outline" size="lg" asChild>
        <a href={url} target="_blank" rel="noopener noreferrer">
          <FileText aria-hidden="true" /> {t('Ouvrir le document')}
        </a>
      </Button>
    </div>
  )
}
