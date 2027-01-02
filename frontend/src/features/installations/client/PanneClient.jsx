import { useState } from 'react'
import { Link } from 'react-router-dom'
import { avecLangue, useT } from '../../lien/langueLien'
import { messageDe as message, photoReduite, refusDe } from '../../lien/envoi'
import { useSuivreFocus } from '../../lien/useSuivreFocus'
import { brouillonEnAttente, useBrouillon } from '../../lien/useBrouillon'
import installationsApi from '../../../api/installationsApi'

/* PT-35 (D-PP-24) — une panne signalée par le client depuis son lien de suivi, avec une
   photo facultative. Elle devient une demande du service après-vente, qu'il suit et où il
   répond sur sa propre page (`/suivi/<jeton>`). Aucun délai n'est promis (D-PP-27). */
/* Un texte et une photo : le même formulaire pour signaler et pour répondre. Un refus du
   serveur est dit sous son champ et rien de ce qui a été écrit n'est perdu (`brouillon` :
   la clé qui le garde quand la page se recharge). */
export function EnvoiAvecPhoto({ question, champ, bouton, brouillon, onEnvoyer, onAnnuler = null }) {
  const t = useT()
  const [{ texte }, changer, vider] = useBrouillon(brouillon, { texte: '' })
  const [photo, setPhoto] = useState(null)
  const [cle, setCle] = useState(0) // vide le champ fichier après un envoi réussi
  const [erreurs, setErreurs] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  // Le message rouge d'un champ disparaît dès qu'on le corrige.
  const corriger = (c) => setErreurs((e) => e && { ...e, [c]: null })

  const envoyer = async (ev) => {
    ev.preventDefault()
    if (envoi) return
    if (!texte.trim()) { setErreurs({ [champ]: 'Écrivez quelques mots.' }); return }
    setEnvoi(true)
    setErreurs(null)
    try {
      const corps = new FormData()
      corps.append(champ, texte.trim())
      if (photo) corps.append('photo', await photoReduite(photo))
      await onEnvoyer(corps)
      vider()
      setPhoto(null)
      setCle((c) => c + 1)
    } catch (e) {
      setErreurs(refusDe(e, [champ, 'photo'], 'Un souci de notre côté, réessayez dans un instant.'))
    } finally {
      setEnvoi(false)
    }
  }
  const lie = (c) => (message(erreurs, c) ? { 'aria-invalid': true, 'aria-describedby': `panne-${c}` } : {})
  const sous = (c) => message(erreurs, c) && (
    <p id={`panne-${c}`} role="alert" className="ch-suivi__reponse-refus">{t(message(erreurs, c))}</p>
  )
  return (
    <form className="ch-suivi__proposer" onSubmit={envoyer} noValidate>
      <label className="ch-suivi__proposer-champ">
        <span>{t(question)}</span>
        <textarea data-suite="" rows={4} maxLength={4000} value={texte} {...lie(champ)}
          onChange={(ev) => { changer({ texte: ev.target.value }); corriger(champ) }} />
      </label>
      {sous(champ)}
      <label className="ch-suivi__proposer-champ">
        <span>{t('Une photo (facultatif)')}</span>
        <input key={cle} type="file" accept="image/*" {...lie('photo')}
          onChange={(ev) => { setPhoto(ev.target.files?.[0] ?? null); corriger('photo') }} />
      </label>
      {sous('photo')}
      {sous('detail')}
      <div className="ch-suivi__gestes">
        <button type="submit" className="ch-suivi__confirmer" disabled={envoi}>{t(envoi ? 'Envoi…' : erreurs?.echec ? 'Réessayer' : bouton)}</button>
        {onAnnuler && (
          <button type="button" className="ch-suivi__autre" disabled={envoi} onClick={() => { vider(); onAnnuler() }}>{t('Annuler')}</button>
        )}
      </div>
    </form>
  )
}

export default function PanneClient({ token, suivi }) {
  const t = useT()
  const brouillon = `panne:${token}`
  const [ouvert, setOuvert] = useState(() => brouillonEnAttente(brouillon))
  const [envoyee, setEnvoyee] = useState(null)
  const zone = useSuivreFocus(envoyee ? 'envoyee' : ouvert ? 'ouvert' : 'ferme')
  const pannes = (Array.isArray(suivi?.pannes) ? suivi.pannes : []).filter((p) => p?.jeton)
  if (suivi?.panne_signalable !== true && pannes.length === 0) return null

  const signaler = async (corps) => {
    const r = await installationsApi.signalerPannePublique(token, corps)
    setEnvoyee(r.data)
    setOuvert(false)
  }
  const lien = (p) => (
    <Link className="ch-suivi__document" to={avecLangue(`/suivi/${encodeURIComponent(p.jeton)}`, t)}>
      <span className="ch-suivi__doc-nom">{p.reference}{p.statut ? ` · ${t(p.statut)}` : ''}</span>
      <span className="ch-suivi__ouvrir">{t('Ouvrir')}</span>
    </Link>
  )
  return (
    <section ref={zone} className="ch-suivi__carte ch-suivi__panne" aria-label={t('Un problème avec votre installation')}>
      <h2 className="ch-suivi__h2">{t('Un problème avec votre installation ?')}</h2>
      {envoyee && (
        <div role="status" data-suite="" tabIndex={-1}>
          <p>{t('Votre demande est enregistrée. Suivez-la et répondez-nous ici :')}</p>
          {lien(envoyee)}
        </div>
      )}
      {pannes.some((p) => p.jeton !== envoyee?.jeton) && (
        <ul className="ch-suivi__documents">
          {pannes.filter((p) => p.jeton !== envoyee?.jeton).map((p) => <li key={p.jeton}>{lien(p)}</li>)}
        </ul>
      )}
      {suivi?.panne_signalable === true && !envoyee && (ouvert ? (
        <EnvoiAvecPhoto champ="description" question="Que se passe-t-il ?" bouton="Envoyer" brouillon={brouillon}
          onEnvoyer={signaler} onAnnuler={() => setOuvert(false)} />
      ) : (
        <button type="button" data-suite="" className="ch-suivi__reessayer" onClick={() => setOuvert(true)}>
          {t('Signaler un problème')}
        </button>
      ))}
    </section>
  )
}
