/**
 * Page PUBLIQUE d'un acte du dossier contractuel (aucun login, aucun menu).
 *
 * Route /acte/:token — l'adresse du lien que le client reçoit par WhatsApp
 * (« Envoyer par WhatsApp » de l'onglet Contrats). Le client y lit son acte
 * et, si l'acte est émis et signable à distance, le signe : nom tapé,
 * signature tracée au doigt, case « j'ai lu » (décisions du fondateur,
 * 04/12/2026). Forme servie : apps/documents/contract_samples/acte_public.json.
 *
 * La page ne décide rien : `signable`, le titre, les noms et l'empreinte du
 * document lu viennent du serveur ; l'empreinte repart telle quelle avec la
 * signature (un acte refait entre-temps n'est pas signé : la page le dit,
 * recharge le document, et le formulaire ne revient qu'avec lui). Elle
 * s'affiche dans la langue du lien (arabe : de droite à gauche).
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download, PenLine } from 'lucide-react'
import actePublicApi from '../../../api/actePublicApi'
import NoIndex from '../../../components/NoIndex'
import SignaturePad from '../../../features/installations/SignaturePad'
import { Button } from '../../../ui/Button'
import { Input } from '../../../ui/Input'
import { Label } from '../../../ui/Label'
import { downloadBlob } from '../../../utils/downloadBlob'
import { LIEN_MORT, TEXTES, dateEtHeure, messageDuRefus } from './actePublicTextes'

// PDF.js (lourd) ne se charge qu'une fois le document à afficher.
const PdfCanvas = lazy(() => import('../../../features/ventes/PdfCanvas'))

// `pdf` : null tant qu'il charge, false s'il n'a pas pu être chargé, sinon le
// fichier. `apercuKo` : le fichier est là mais ne se dessine pas sur l'appareil.
function Lecture({ etat, pdf, apercuKo, onApercuKo, onTelecharge, t }) {
  const nomFichier = `${etat.reference || 'document'}${etat.langue === 'ar' ? '-ar' : ''}.pdf`
  let apercu
  if (pdf === false) {
    apercu = <p className="acte-public__erreur" role="alert">{t.panne}</p>
  } else if (!pdf) {
    apercu = <p className="acte-public__note">{t.apercuChargement}</p>
  } else if (apercuKo) {
    apercu = <p className="acte-public__erreur" role="alert">{t.apercuIndisponible}</p>
  } else {
    // dir="ltr" : le PDF place lui-même ses lettres (arabe compris). Dessiné
    // dans un cadre « de droite à gauche », son texte sort mal espacé.
    apercu = (
      <div className="acte-public__pdf" dir="ltr">
        <Suspense fallback={<p className="acte-public__note">{t.apercuChargement}</p>}>
          <PdfCanvas blob={pdf} onError={onApercuKo} />
        </Suspense>
      </div>
    )
  }
  return (
    <section className="acte-public__document" aria-label={etat.titre}>
      {apercu}
      {pdf ? (
        <Button
          type="button" variant="outline"
          onClick={() => { downloadBlob(pdf, nomFichier); onTelecharge() }}
        >
          <Download className="size-4" aria-hidden="true" /> {t.telecharger}
        </Button>
      ) : null}
    </section>
  )
}

function Signe({ etat, vientDeSigner, t }) {
  return (
    <section className="acte-public__signe" role="status">
      <p className="acte-public__fort">
        {t.signeLe(dateEtHeure(etat.signe_le, etat.langue), etat.signataire_nom)}
      </p>
      {t.modes[etat.mode_signature] ? <p>{t.modes[etat.mode_signature]}</p> : null}
      {vientDeSigner ? <p>{t.merci}</p> : null}
    </section>
  )
}

function Formulaire({ etat, token, t, onSigne, onPerime }) {
  const [nom, setNom] = useState('')
  const [signature, setSignature] = useState(null)
  const [consentement, setConsentement] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  const signer = async (e) => {
    e.preventDefault()
    const manque = (!nom.trim() && t.manqueNom) || (!signature && t.manqueSignature)
      || (!consentement && t.manqueConsentement)
    if (manque) {
      setErreur(manque)
      return
    }
    setErreur('')
    setEnvoi(true)
    try {
      const res = await actePublicApi.signerActePublic(token, {
        signataire_nom: nom.trim(),
        signature_client: signature,
        consentement: true,
        empreinte: etat.empreinte,
      })
      onSigne(res.data)
    } catch (err) {
      setErreur(messageDuRefus(err, t))
      // Lien mort, acte déjà signé ou refait : la page relit ce que le serveur
      // sert, et ce formulaire part avec le document qu'il accompagnait (nom,
      // tracé et « j'ai lu » se refont sur le document relu).
      if ([404, 409].includes(err?.response?.status)) {
        onPerime(err?.response?.data?.code === 'document_modifie')
      }
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form className="acte-public__signer" onSubmit={signer} noValidate>
      <h2>{t.titreSigner}</h2>
      <p className="acte-public__note">{t.introSigner}</p>
      <div className="acte-public__champ">
        <Label htmlFor="acte-public-nom">{t.nom}</Label>
        <Input
          id="acte-public-nom" value={nom} maxLength={150} autoComplete="name"
          onChange={(e) => setNom(e.target.value)}
        />
      </div>
      <div className="acte-public__champ">
        <span className="acte-public__libelle">{t.signature}</span>
        <span className="acte-public__note">{t.aideSignature}</span>
        <SignaturePad
          onChange={setSignature} height={180}
          libelles={{ zone: t.zoneSignature, effacer: t.effacer, vide: t.signatureVide }}
        />
      </div>
      <label className="acte-public__case">
        <input
          type="checkbox" checked={consentement}
          onChange={(e) => setConsentement(e.target.checked)}
        />
        <span>{t.consentement}</span>
      </label>
      {erreur ? <p className="acte-public__erreur" role="alert">{erreur}</p> : null}
      <Button type="submit" disabled={envoi} className="acte-public__bouton">
        <PenLine className="size-4" aria-hidden="true" /> {envoi ? t.envoi : t.bouton}
      </Button>
    </form>
  )
}

export default function ActePublicPage() {
  const { token } = useParams()
  // chargement | pret | introuvable | trop (429) | panne
  const [phase, setPhase] = useState('chargement')
  const [etat, setEtat] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [apercuKo, setApercuKo] = useState(false)
  // Le client a cliqué « Télécharger le PDF » sur le document à l'écran.
  const [telecharge, setTelecharge] = useState(false)
  const [tour, setTour] = useState(0)
  const [vientDeSigner, setVientDeSigner] = useState(false)
  // Le document a été refait pendant la lecture du client : la page le lui dit.
  const [refait, setRefait] = useState(false)

  useEffect(() => {
    let vivant = true
    actePublicApi.etatActePublic(token)
      .then((res) => {
        if (!vivant) return null
        setEtat(res.data)
        setPhase('pret')
        return actePublicApi.pdfActePublic(token).then(
          (p) => { if (vivant) { setPdf(p.data); setApercuKo(false) } },
          () => { if (vivant) setPdf(false) },
        )
      })
      .catch((err) => {
        const statut = err?.response?.status
        if (vivant) setPhase({ 404: 'introuvable', 429: 'trop' }[statut] || 'panne')
      })
    return () => { vivant = false }
  }, [token, tour])

  // Relire le lien : le document affiché ne vaut plus. Rien ne se signe tant
  // que le nouveau n'est pas à l'écran (sinon l'ancien texte resterait sous
  // les yeux du client avec l'empreinte du nouveau prête à partir).
  const relire = useCallback(() => {
    setPdf(null)
    setApercuKo(false)
    setTelecharge(false)
    setTour((n) => n + 1)
  }, [])
  const onApercuKo = useCallback(() => setApercuKo(true), [])
  const onTelecharge = useCallback(() => setTelecharge(true), [])
  const onSigne = useCallback((nouvelEtat) => {
    setEtat(nouvelEtat)
    setVientDeSigner(true)
    setRefait(false)
    relire() // le même lien sert désormais le PDF signé
  }, [relire])
  const onPerime = useCallback((documentRefait) => {
    setRefait(!!documentRefait)
    relire()
  }, [relire])

  const langue = etat?.langue === 'ar' ? 'ar' : 'fr'
  const t = TEXTES[langue]

  let corps
  if (phase === 'chargement') {
    corps = <p className="acte-public__note">{TEXTES.fr.chargement}</p>
  } else if (phase === 'introuvable') {
    corps = (
      <div className="acte-public__refus" role="alert">
        <p>{LIEN_MORT.fr}</p>
        <p lang="ar" dir="rtl">{LIEN_MORT.ar}</p>
      </div>
    )
  } else if (phase !== 'pret' || !etat) {
    // Le lien n'a pas pu être lu cette fois : les deux langues, comme le lien
    // mort — et la vraie cause (trop de tentatives, ou une panne).
    const cause = phase === 'trop' ? 'tropDeTentatives' : 'panne'
    corps = (
      <div className="acte-public__refus" role="alert">
        <p lang="fr" dir="ltr">{TEXTES.fr[cause]}</p>
        <p lang="ar" dir="rtl">{TEXTES.ar[cause]}</p>
        <Button type="button" variant="outline" onClick={relire}>{TEXTES.fr.recharger}</Button>
        <Button type="button" variant="outline" lang="ar" dir="rtl" onClick={relire}>
          {TEXTES.ar.recharger}
        </Button>
      </div>
    )
  } else {
    corps = (
      <>
        <header className="acte-public__entete">
          {etat.societe ? <p className="acte-public__societe">{etat.societe}</p> : null}
          <h1>{etat.titre}</h1>
          <p className="acte-public__note">
            {[etat.reference && t.reference(etat.reference), etat.client && t.pour(etat.client)]
              .filter(Boolean).join(' · ')}
          </p>
        </header>
        {etat.statut === 'signe' ? <Signe etat={etat} vientDeSigner={vientDeSigner} t={t} /> : null}
        {refait && etat.signable ? (
          <p className="acte-public__erreur" role="alert">{t.modifie}</p>
        ) : null}
        <Lecture
          etat={etat} pdf={pdf} apercuKo={apercuKo} onApercuKo={onApercuKo}
          onTelecharge={onTelecharge} t={t}
        />
        {/* On ne signe que ce qu'on a pu lire : pas de formulaire sans le document,
            ni sans son téléchargement quand l'aperçu ne s'affiche pas (D-ACTR-10). */}
        {etat.signable && pdf && (!apercuKo || telecharge) ? (
          <Formulaire etat={etat} token={token} t={t} onSigne={onSigne} onPerime={onPerime} />
        ) : null}
        {!etat.signable && etat.statut !== 'signe' ? (
          <p className="acte-public__note">{t.remis}</p>
        ) : null}
      </>
    )
  }

  return (
    <main className="acte-public" lang={langue} dir={langue === 'ar' ? 'rtl' : 'ltr'}>
      <NoIndex />
      {corps}
    </main>
  )
}
