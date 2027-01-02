import { useState } from 'react'
import { formatDate } from '../../../lib/format'
import { useT } from '../../lien/langueLien'
import { messageDe as message, refusDe } from '../../lien/envoi'
import { useSuivreFocus } from '../../lien/useSuivreFocus'
import { brouillonEnAttente, useBrouillon } from '../../lien/useBrouillon'
import { Button } from '../../../ui/Button'
import { Textarea } from '../../../ui/Textarea'

/* PT-33 — un devis encore ouvert : le lire, demander une modification, ou le refuser avec
   ses mots. Rien n'est changé sur le devis : notre équipe lit la réponse et décide. */
const MOTIFS = [
  ['prix', 'Le prix'],
  ['delai', 'J’ai besoin de plus de temps'],
  ['concurrent', 'J’ai choisi une autre offre'],
  ['projet_reporte', 'Mon projet est reporté'],
  ['autre', 'Une autre raison'],
]
const DIT = {
  modifier: 'Vous avez demandé une modification',
  refuser: 'Vous avez refusé ce devis',
}

const cleDe = (devis, type) => `devis:${devis.reference}:${type}`

function Reponse({ devis, type, envoyer, onFermer }) {
  const t = useT()
  const [{ motif, texte }, changer, vider] = useBrouillon(cleDe(devis, type), { motif: '', texte: '' })
  const [erreurs, setErreurs] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const refus = type === 'refuser'

  // Le message rouge d'un champ disparaît dès qu'on le corrige.
  const corriger = (...champs) => setErreurs((e) => e && { ...e, ...Object.fromEntries(champs.map((c) => [c, null])) })

  const valider = async (e) => {
    e.preventDefault()
    if (envoi) return
    setEnvoi(true)
    setErreurs(null)
    try {
      await envoyer({ type, motif, texte })
      vider()
    } catch (err) {
      setErreurs(refusDe(err, ['motif', 'texte'], 'Votre réponse n’est pas partie. Réessayez, ou contactez-nous.'))
      setEnvoi(false)
    }
  }
  const sous = (champ) => message(erreurs, champ) && (
    <p id={`devis-${devis.id}-${champ}`} role="alert" className="text-destructive">{t(message(erreurs, champ))}</p>
  )
  const lie = (champ) => (message(erreurs, champ)
    ? { 'aria-invalid': true, 'aria-describedby': `devis-${devis.id}-${champ}` } : {})
  return (
    <form noValidate onSubmit={valider} className="flex flex-col gap-3 text-sm">
      {refus && (
        <fieldset className="flex flex-col" {...lie('motif')}>
          <legend className="mb-1">{t('Pourquoi refusez-vous ce devis ?')}</legend>
          {MOTIFS.map(([cle, libelle]) => (
            <label key={cle} className="flex min-h-11 items-center gap-2">
              <input type="radio" name={`motif-${devis.id}`} value={cle} checked={motif === cle}
                onChange={() => { changer({ motif: cle }); corriger('motif', 'texte') }} />
              {t(libelle)}
            </label>
          ))}
          {sous('motif')}
        </fieldset>
      )}
      <label className="flex flex-col gap-1">
        {t(!refus ? 'Que voulez-vous changer ?' : motif === 'autre' ? 'Dites-nous pourquoi' : 'Un mot de plus (facultatif)')}
        <Textarea rows={3} maxLength={2000} value={texte} onChange={(e) => { changer({ texte: e.target.value }); corriger('texte') }} {...lie('texte')} />
      </label>
      {sous('texte')}
      {sous('detail')}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" className="h-auto min-h-[var(--control-h-sm)] max-w-full whitespace-normal" loading={envoi}>{t(erreurs?.echec ? 'Réessayer' : refus ? 'Refuser ce devis' : 'Envoyer ma demande')}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={envoi} onClick={() => { vider(); onFermer() }}>{t('Annuler')}</Button>
      </div>
    </form>
  )
}

/** La réponse déjà reçue, puis les boutons (`children` : lire, accepter) ou le formulaire.
    `envoyer(corps)` rend la réponse relue ; le même bloc dans « Votre dossier » et l'espace client. */
export default function RepondreDevis({ devis: d, envoyer, avant, children }) {
  const t = useT()
  const [dite, setDite] = useState(null)
  // Accepté depuis : ce qu'il avait répondu avant ne se dit plus.
  const reponse = d.statut === 'accepte' ? null : dite ?? d.reponse
  const [type, setType] = useState(() => (d.repondable
    && ['modifier', 'refuser'].find((ty) => d.reponse?.type !== ty && brouillonEnAttente(cleDe(d, ty)))) || null)
  const zone = useSuivreFocus(type ? `forme-${type}` : reponse?.type ?? 'lecture')
  const partir = async (corps) => {
    setDite(await envoyer(corps))
    setType(null)
  }
  return (
    <div ref={zone} className="flex flex-col gap-3">
      {!reponse && avant}
      {reponse && (
        <p role="status" data-suite={type ? undefined : ''} tabIndex={-1} className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          {t(`${DIT[reponse.type]} le ${formatDate(reponse.le)}. Notre équipe l’a reçu.`)}
        </p>
      )}
      {type
        ? <Reponse key={type} devis={d} type={type} envoyer={partir} onFermer={() => setType(null)} />
        : (
          <div className="flex flex-wrap gap-2">
            {children}
            {d.repondable && reponse?.type !== 'modifier' && (
              <Button size="sm" variant="outline" className="h-auto min-h-[var(--control-h-sm)] max-w-full whitespace-normal" aria-describedby={`devis-${d.id}-ref`}
                onClick={() => setType('modifier')}>{t('Demander une modification')}</Button>
            )}
            {d.repondable && d.statut !== 'expire' && reponse?.type !== 'refuser' && (
              <Button size="sm" variant="ghost" aria-describedby={`devis-${d.id}-ref`} onClick={() => setType('refuser')}>{t('Refuser')}</Button>
            )}
          </div>
        )}
    </div>
  )
}
