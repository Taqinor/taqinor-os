// L5S-170 — les retards d'une personne, et « Confier » les fiches cochées à un collègue. Une fiche part avec toutes
// ses étapes ouvertes : elle se coche une fois, même quand deux de ses étapes sont en retard. Écrit par l'action en
// masse de la liste des leads (`leads/bulk/`, `reassign`) ; aucun message ne part au client.
import { useEffect, useId, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { Button, Label } from '../../../../ui'
import { useIsAdminOrResponsable } from '../../../../hooks/useHasPermission'
import { toastSuccess } from '../../../../lib/toast'
import { nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import useDroitMetier from '../../../sav/useDroitMetier'
import { phraseSansRefus } from '../brouillonTouche'
import ListeControle from '../controle/ListeControle'

const fiches = (n) => `${nombre(n)} ${pl(n, 'fiche', 'fiches')}`

function phraseRefus(err) {
  const { detail } = err?.response?.data ?? {}
  if (typeof detail === 'string' && detail) return detail
  return err?.response?.status === 403
    ? 'Vous n’avez pas le droit de confier ces fiches.'
    : phraseSansRefus(err)
}

function ConfierChoisies({ choisies, de, collegues, onConfie }) {
  const [vers, setVers] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const id = useId()
  const autres = collegues.filter((u) => u.id !== de)
  const confier = async () => {
    setOccupe(true)
    setRefus('')
    try {
      const { data } = await crmApi.bulkLeads(
        { ids: choisies, action: 'reassign', owner: Number(vers) }, { suppressErrorToast: true },
      )
      const sautees = data?.skipped ?? []
      if (data?.updated > 0) {
        toastSuccess(`${fiches(data.updated)} ${pl(data.updated, 'confiée', 'confiées')} à ${autres.find((u) => String(u.id) === vers)?.nom}.`)
      }
      if (sautees.length > 0) {
        setRefus(`${fiches(sautees.length)} ${pl(sautees.length, 'n’a pas été confiée', 'n’ont pas été confiées')} : ${[...new Set(sautees.map((s) => s.reason))].join(' ')}`)
      }
      onConfie(sautees.map((s) => s.id))
    } catch (err) { setRefus(phraseRefus(err)) }
    setOccupe(false)
  }
  return (
    <div className="cs-confier" role="group" aria-label="Confier des fiches choisies">
      <p>{choisies.length > 0 ? `${fiches(choisies.length)} ${pl(choisies.length, 'choisie', 'choisies')}` : 'Cochez des fiches pour les confier.'}</p>
      <Label htmlFor={id}>Confier à</Label>
      <select
        id={id} className="cs-ligne__choix" value={vers} aria-invalid={Boolean(refus)}
        aria-describedby={refus ? `${id}-refus` : undefined} onChange={(e) => { setVers(e.target.value); setRefus('') }}
      >
        <option value="">Choisir un collègue</option>
        {autres.map((u) => <option key={u.id} value={String(u.id)}>{u.nom}</option>)}
      </select>
      <Button type="button" size="sm" variant="secondary" disabled={occupe || !vers || choisies.length === 0} onClick={confier}>Confier</Button>
      {refus && <p id={`${id}-refus`} role="alert" className="text-danger">{refus}</p>}
    </div>
  )
}

export default function RetardsDePersonne({ personne, jours, version, collegues, navigate, onEcrit, onFermer }) {
  const [choisies, setChoisies] = useState([])
  const droit = useDroitMetier('crm_reassign')
  const peutConfier = useIsAdminOrResponsable() && droit
  const titre = useId()
  // La liste s'ouvre sous le tableau : le clavier la suit.
  useEffect(() => { document.getElementById(titre)?.focus() }, [titre])
  const basculer = (lead) => setChoisies((c) => (c.includes(lead) ? c.filter((l) => l !== lead) : [...c, lead]))
  return (
    <>
      <header className="cs-carte__tete">
        <h2 id={titre} tabIndex={-1} className="cs-carte__titre">Retards de <bdi>{personne.nom}</bdi></h2>
        <button type="button" className="cs-carte__lien focus-ring" onClick={onFermer}>Fermer</button>
      </header>
      {peutConfier && (
        <ConfierChoisies
          choisies={choisies} de={personne.id} collegues={collegues}
          onConfie={(restees) => { setChoisies(restees); onEcrit() }}
        />
      )}
      <ListeControle
        cle="en_retard" nom={`Retards de ${personne.nom}`} filtres={{ jours, owner: personne.id }}
        version={version} navigate={navigate} onEcrit={onEcrit}
        choix={peutConfier ? { choisies, basculer } : null}
      />
    </>
  )
}
