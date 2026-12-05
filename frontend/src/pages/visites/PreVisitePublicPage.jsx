// AVIS150 — page PUBLIQUE de pré-visite, route /pre-visite/:token (aucun
// login, aucun layout ERP ; contrat `pre_visite_public.json`).
// Nouveau fichier car : page publique autonome.
//
// Le jeton EST l'autorisation ; un jeton inconnu, coupé, expiré ou d'une visite
// close donne un message français (jamais du JSON brut). Le client prend ses
// photos depuis son téléphone (appareil photo arrière proposé d'office) et
// répond à 4 questions ; le serveur contrôle type, taille et nombre. Les
// libellés sont en français, doublés en darija.
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Camera, CheckCircle2 } from 'lucide-react'
import visitesApi from '../../api/visitesApi'

const ENTREE_MAX_OCTETS = 2.5 * 1024 * 1024
const COTE_MAX_PX = 2000

// Allège une grosse photo de téléphone avant l'envoi (JPEG ≤ 2000 px) ; en cas
// d'échec (navigateur ancien, format non décodable) le fichier part tel quel.
async function alleger(fichier) {
  if (fichier.size <= ENTREE_MAX_OCTETS || typeof createImageBitmap !== 'function') return fichier
  try {
    const image = await createImageBitmap(fichier)
    const echelle = Math.min(1, COTE_MAX_PX / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * echelle)
    canvas.height = Math.round(image.height * echelle)
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : fichier
  } catch {
    return fichier
  }
}

function messageErreur(err, defaut) {
  const erreurs = err?.response?.data?.erreurs
  if (erreurs && typeof erreurs === 'object') {
    const premier = Object.values(erreurs)[0]
    if (premier) return String(premier)
  }
  if (err?.response?.status === 429) return 'Trop d’envois d’un coup — patientez une minute puis réessayez.'
  return defaut
}

function dateLongue(iso) {
  if (!iso) return ''
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
}

function Demande({ demande, token, onRecu }) {
  const entree = useRef(null)
  const [etat, setEtat] = useState('repos')
  const [erreur, setErreur] = useState('')

  const envoyer = async (e) => {
    const fichiers = Array.from(e.target.files ?? [])
    e.target.value = ''
    for (const brut of fichiers) {
      setEtat('envoi')
      setErreur('')
      try {
        const r = await visitesApi.envoyerPhotoPreVisite(token, demande.code, await alleger(brut))
        onRecu(r.data)
      } catch (err) {
        setErreur(messageErreur(err, 'La photo n’est pas partie — vérifiez votre connexion et réessayez.'))
        break
      }
    }
    setEtat('repos')
  }

  const complet = demande.recues >= demande.max
  return (
    <section className="rounded-xl border border-border p-4" aria-labelledby={`demande-${demande.code}`}>
      <h3 id={`demande-${demande.code}`} className="text-base font-semibold">{demande.libelle}</h3>
      <p className="text-sm text-muted-foreground" lang="ar" dir="rtl">{demande.libelle_darija}</p>
      <p className="mt-1 text-sm">{demande.aide}</p>
      <p className="mt-2 text-sm" role="status">
        {demande.recues > 0
          ? <><CheckCircle2 className="inline size-4" aria-hidden="true" /> {demande.recues} photo{demande.recues > 1 ? 's' : ''} reçue{demande.recues > 1 ? 's' : ''}</>
          : 'Aucune photo pour l’instant.'}
      </p>
      <input
        ref={entree} type="file" accept="image/*" capture="environment" multiple
        className="sr-only" aria-label={`Photo — ${demande.libelle}`}
        onChange={envoyer} disabled={etat === 'envoi' || complet}
      />
      <button
        type="button"
        className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-medium text-primary-foreground disabled:opacity-60"
        onClick={() => entree.current?.click()}
        disabled={etat === 'envoi' || complet}
      >
        <Camera className="size-5" aria-hidden="true" />
        {etat === 'envoi' ? 'Envoi en cours…'
          : complet ? 'Merci, c’est suffisant'
            : demande.recues > 0 ? 'Ajouter une photo' : 'Prendre une photo'}
      </button>
      {erreur && <p role="alert" className="mt-2 text-sm text-destructive">{erreur}</p>}
    </section>
  )
}

function Questions({ data, token, onEnvoye }) {
  const [valeurs, setValeurs] = useState(() => {
    const depart = {}
    for (const q of data.questions) depart[q.code] = data.reponses?.[q.code] ?? ''
    return depart
  })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [merci, setMerci] = useState(Boolean(data.reponses_envoyees))

  const soumettre = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    try {
      const propres = {}
      for (const [code, v] of Object.entries(valeurs)) if (v !== '' && v != null) propres[code] = v
      const r = await visitesApi.envoyerReponsesPreVisite(token, propres)
      onEnvoye(r.data)
      setMerci(true)
    } catch (err) {
      setErreur(messageErreur(err, 'Réponses non envoyées — réessayez.'))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form noValidate onSubmit={soumettre} className="space-y-4" aria-label="Questions">
      {data.questions.map((q) => (
        <fieldset key={q.code} className="rounded-xl border border-border p-4">
          <legend className="px-1 text-base font-semibold">{q.libelle}</legend>
          <p className="text-sm text-muted-foreground" lang="ar" dir="rtl">{q.libelle_darija}</p>
          {q.type === 'choix' ? (
            <div className="mt-2 grid gap-2">
              {q.choix.map((c) => (
                <label key={c.code} className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3">
                  <input
                    type="radio" name={q.code} value={c.code}
                    checked={valeurs[q.code] === c.code}
                    onChange={() => setValeurs((v) => ({ ...v, [q.code]: c.code }))}
                    className="size-5"
                  />
                  <span>{c.libelle}</span>
                </label>
              ))}
            </div>
          ) : (
            <input
              type="text" inputMode="decimal" autoComplete="off"
              aria-label={q.libelle}
              className="mt-2 min-h-12 w-full rounded-lg border border-border px-3 text-base"
              value={valeurs[q.code] ?? ''}
              onChange={(e) => setValeurs((v) => ({ ...v, [q.code]: e.target.value }))}
            />
          )}
        </fieldset>
      ))}
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      {merci && !envoi && !erreur && (
        <p role="status" className="text-sm"><CheckCircle2 className="inline size-4" aria-hidden="true" /> Réponses bien reçues. Vous pouvez les corriger et renvoyer.</p>
      )}
      <button
        type="submit" disabled={envoi}
        className="flex min-h-14 w-full items-center justify-center rounded-lg bg-primary px-4 text-base font-medium text-primary-foreground disabled:opacity-60"
      >
        {envoi ? 'Envoi…' : 'Envoyer mes réponses'}
      </button>
    </form>
  )
}

export default function PreVisitePublicPage() {
  const { token } = useParams()
  const [etat, setEtat] = useState('chargement')
  const [data, setData] = useState(null)

  useEffect(() => {
    let vivant = true
    visitesApi.getPreVisitePublique(token)
      .then((r) => { if (vivant) { setData(r.data); setEtat('ok') } })
      .catch(() => { if (vivant) setEtat('invalide') })
    return () => { vivant = false }
  }, [token])

  if (etat === 'chargement') {
    return <div className="ui-root page mx-auto max-w-md p-4"><p>Chargement…</p></div>
  }
  if (etat === 'invalide') {
    return (
      <div className="ui-root page mx-auto max-w-md p-4">
        <h2 className="text-lg font-semibold">Préparer votre visite technique</h2>
        <p role="alert" className="page-error">
          Ce lien est introuvable ou a expiré — demandez-en un nouveau à votre conseiller.
        </p>
      </div>
    )
  }

  const quand = dateLongue(data.date_prevue)
  return (
    <main className="ui-root page mx-auto max-w-md space-y-4 p-4">
      <header>
        <p className="text-sm text-muted-foreground">{data.societe}</p>
        <h1 className="text-xl font-semibold">
          {data.prenom ? `Bonjour ${data.prenom}` : 'Bonjour'}, préparons votre visite technique
        </h1>
        <p className="mt-1 text-sm">
          {quand ? `Visite prévue le ${quand}. ` : ''}
          Quelques photos et 4 questions suffisent : le technicien arrivera avec le bon matériel.
        </p>
        <p className="mt-1 text-sm text-muted-foreground" lang="ar" dir="rtl">
          شي تصاور و4 ديال الأسئلة كافيين باش التقني يجي بالمعدات المناسبة.
        </p>
      </header>

      <h2 className="text-lg font-semibold">1. Vos photos</h2>
      {data.demandes.map((d) => (
        <Demande key={d.code} demande={d} token={token} onRecu={setData} />
      ))}

      <h2 className="text-lg font-semibold">2. Vos réponses</h2>
      <Questions data={data} token={token} onEnvoye={setData} />

      <p className="pb-6 text-xs text-muted-foreground">
        Vos photos servent uniquement à préparer votre installation. Ne prenez aucun risque : ne montez pas sur un toit dangereux et n’ouvrez pas un tableau si vous n’êtes pas à l’aise.
      </p>
    </main>
  )
}
