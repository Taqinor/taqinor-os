import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Button, Label, Textarea } from '../../../ui'
import { toastSuccess } from '../../../lib/toast'

/* L5S-291 — « Noter » et « Confier », les deux gestes de la ligne qui touchent la FICHE et jamais
   l'étape : une note libre dans l'historique (`noterLead`), ou la fiche passée à un collègue par le
   même chemin que le sélecteur de responsable de la fiche (`updateLead`, champ `owner`). « Confier »
   demande toujours à qui. Un refus du serveur se lit sous le champ, le panneau reste ouvert. */

/** Le nom à afficher d'un collègue : celui que sert la route, sinon son prénom. */
const nomCollegue = (u) => u.nom || u.first_name || u.username

function phraseDuRefus(err, champ) {
  const donnees = err?.response?.data
  const message = [donnees?.[champ] ?? donnees?.erreurs?.[champ] ?? donnees?.detail].flat()[0]
  if (typeof message === 'string' && message) return message
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de faire ce geste sur cette fiche.'
    : 'Enregistrement impossible pour le moment. Rien n’a été modifié.'
}

export default function NoterConfier({ mode, etape, libelle, onFerme, onConfie }) {
  const [texte, setTexte] = useState('')
  const [vers, setVers] = useState('')
  const [collegues, setCollegues] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const confier = mode === 'confier'

  useEffect(() => {
    if (!confier) return undefined
    let actif = true
    crmApi.getAssignableUsers()
      .then((r) => { if (actif) setCollegues(Array.isArray(r.data) ? r.data : []) })
      .catch(() => { if (actif) { setCollegues([]); setRefus('Liste des collègues indisponible pour le moment.') } })
    return () => { actif = false }
  }, [confier])

  const pret = confier ? vers !== '' : texte.trim() !== ''
  const envoyer = async () => {
    setOccupe(true)
    setRefus('')
    try {
      if (confier) {
        await crmApi.updateLead(etape.lead, { owner: Number(vers) })
        const nom = nomCollegue(collegues.find((u) => String(u.id) === vers))
        toastSuccess(`Fiche confiée à ${nom}.`)
        onConfie?.()
      } else {
        await crmApi.noterLead(etape.lead, texte.trim())
        toastSuccess('Note écrite sur la fiche.')
      }
      onFerme()
    } catch (err) {
      setRefus(phraseDuRefus(err, confier ? 'owner' : 'body'))
      setOccupe(false)
    }
  }

  const champ = `${mode}-${etape.id}`
  return (
    <div className="cs-ligne__hors" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid={`panneau-${mode}`}>
      <Label className="text-xs" htmlFor={champ}>{confier ? 'À qui confier cette fiche ?' : 'Note pour la fiche'}</Label>
      {confier ? (
        <select
          id={champ} className="cs-ligne__choix" value={vers} disabled={collegues === null}
          aria-invalid={Boolean(refus)} aria-describedby={refus ? `${champ}-refus` : undefined}
          onChange={(e) => { setVers(e.target.value); setRefus('') }}
        >
          <option value="">{collegues === null ? 'Chargement…' : 'Choisir un collègue'}</option>
          {(collegues ?? []).map((u) => <option key={u.id} value={String(u.id)}>{nomCollegue(u)}</option>)}
        </select>
      ) : (
        <Textarea
          id={champ} rows={2} value={texte} autoFocus
          aria-invalid={Boolean(refus)} aria-describedby={refus ? `${champ}-refus` : undefined}
          onChange={(e) => { setTexte(e.target.value); setRefus('') }}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {confier
          ? 'La fiche passe à ce collègue, avec ses étapes ouvertes.'
          : 'La note va dans l’historique de la fiche. L’étape reste à faire.'}
      </p>
      {refus && <p id={`${champ}-refus`} role="alert" className="text-xs text-danger">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={!pret || occupe} onClick={envoyer}>
          {confier ? 'Confier la fiche' : 'Écrire la note'}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Annuler</Button>
      </div>
    </div>
  )
}
