// TP-46 — en tête d'un écran des Paramètres : qui l'a changé en dernier, quand,
// et son historique. Absente sans trace ou sans le droit de lire le journal.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import parametresApi from '../../api/parametresApi'
import { useHasPermission, useIsAdminOrResponsable } from '../../hooks/useHasPermission'
import { jourParle } from './jourParle'

export default function DerniereModification({ onglet }) {
  const droit = useHasPermission('journal_activite_voir')
  const palier = useIsAdminOrResponsable()
  const permis = droit && palier
  const [onglets, setOnglets] = useState({})

  useEffect(() => {
    if (!permis) return undefined
    let perime = false
    parametresApi.getAuditDernieres()
      .then(r => { if (!perime) setOnglets(r.data?.onglets ?? {}) })
      // Lecture en échec : on ne montre rien plutôt qu'une ligne fausse.
      .catch(e => {
        console.debug('Dernière modification indisponible', e)
        if (!perime) setOnglets({})
      })
    return () => { perime = true }
  }, [permis, onglet])

  const derniere = onglets[onglet]
  if (!permis || !derniere) return null
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
      <span>
        Dernière modification : {derniere.qui ? `${derniere.qui}, ` : ''}
        {jourParle(derniere.timestamp)}
      </span>
      <Link to={`/parametres/journal?onglet=${onglet}`} className="pe-lien-tactile text-primary-text underline">
        Voir l&apos;historique
      </Link>
    </p>
  )
}
