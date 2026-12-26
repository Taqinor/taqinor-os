import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import { EtatLecture } from '../../commun/Pieces'
import { quantite } from '../../commun/mots'
import useEnvois from '../../commun/useEnvois'
import Icone from '../../dessin/Icone'
import { useConfirmation } from '../../useConfirmation'
import { geste, mouvementInverse } from './donnees'
import { makeOpId } from '../../../../lib/offlineOutbox'

const adresseAnnuler = (cle) => {
  const [genre, id] = String(cle).split('-')
  return genre === 'geste' ? adresses.annulerGeste(id) : adresses.annulerMouvement(id)
}

/* « Historique » de l'article, du plus récent au plus ancien, avec le stock total après chaque geste. */
export default function Historique({ produitId, lecture, peutAnnuler, apresEcriture }) {
  const { donnees, erreur, chargement, relire } = lecture
  const entrees = donnees?.results ?? []
  const { envoyer, gardes, refuses, abandonner } = useEnvois()
  const cles = useRef(new Map())
  const [envoi, setEnvoi] = useState(null)
  const suivies = useRef(new Set())
  const [confirmer, dialogue] = useConfirmation()

  // Une annulation gardée qui quitte la file (partie ou refusée) : l'article se relit.
  useEffect(() => {
    const file = new Set((gardes ?? []).map((x) => x.url))
    const parties = [...suivies.current].filter((url) => !file.has(url))
    parties.forEach((url) => suivies.current.delete(url))
    entrees.map((e) => adresseAnnuler(e.cle)).filter((url) => file.has(url)).forEach((url) => suivies.current.add(url))
    if (parties.length) apresEcriture()
  })

  const annuler = async (cle, accepter = false) => {
    // Clé stable par ligne (second appui, panne, « quand même ») ; neuve seulement après réussite.
    const idempotence = cles.current.get(cle) ?? makeOpId()
    cles.current.set(cle, idempotence)
    refuses?.filter((r) => r.url === adresseAnnuler(cle)).forEach((r) => abandonner(r.cle))
    setEnvoi({ cle, encours: true })
    try {
      const { etat } = await envoyer({
        titre: 'Annuler', url: adresseAnnuler(cle), corps: accepter ? { accepter_depassement: true } : {}, cle: idempotence,
      })
      if (etat === 'garde') {
        setEnvoi(null)
        return
      }
      cles.current.delete(cle)
      setEnvoi({ cle: null, fait: true })
      apresEcriture()
    } catch (e) {
      const corps = e?.response?.data
      const depasse = e?.response?.status === 409 && corps?.code === 'depassement'
      setEnvoi({
        cle,
        refus: depasse ? (corps.lignes ?? []).map((l) => l.message).join(' ') : frenchError(e, "L'annulation n'a pas été enregistrée."),
        forcer: depasse ? () => annuler(cle, true) : null,
      })
    }
  }

  // Le mouvement inverse se montre avant de s'écrire.
  const demander = async (e) => {
    const oui = await confirmer({
      title: 'Annuler ce geste ?', description: mouvementInverse(e) || undefined, confirmLabel: 'Annuler', cancelLabel: 'Garder',
    })
    if (oui) annuler(e.cle)
  }

  return (
    <section className="sfi-carte sfi-histo" aria-label="Historique">
      <header><h2>Historique</h2><span>du plus récent au plus ancien</span></header>
      {envoi?.fait && <p className="sfi-fait" role="status">Annulation enregistrée.</p>}
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire}
        vide={donnees && !entrees.length ? 'Aucun mouvement pour cet article.' : null} />
      {entrees.length > 0 && (
        <ol>
          {entrees.map((e) => {
            const g = geste(e, produitId)
            const ici = envoi?.cle === e.cle ? envoi : null
            const attend = gardes?.some((x) => x.url === adresseAnnuler(e.cle))
            const rejet = refuses?.find((r) => r.url === adresseAnnuler(e.cle))
            return (
              <li key={e.cle} data-genre={e.genre}>
                <span className="sfi-histo__icone" aria-hidden="true"><Icone nom={g.icone} taille={18} /></span>
                <div className="sfi-histo__texte">
                  <p><strong>{g.titre}</strong><time>{g.date}</time></p>
                  {g.lignes.map((l) => <p key={l}>{l}</p>)}
                  {attend && <p role="status">Annulation gardée sur cet appareil, elle partira au retour du réseau.</p>}
                  {!attend && peutAnnuler(e) && e.annulable && !e.annulee_par && (
                    <button type="button" disabled={ici?.encours} onClick={() => demander(e)}>
                      <Icone nom="retour" taille={17} />Annuler
                    </button>
                  )}
                  {!ici && rejet && <p className="sfi-refus" role="alert">{rejet.raison}</p>}
                  {ici?.refus && <p className="sfi-refus" role="alert">{ici.refus}</p>}
                  {ici?.forcer && <button type="button" onClick={ici.forcer}>Annuler quand même</button>}
                </div>
                {g.total !== null && <span className="sfi-histo__total"><b>{quantite(g.total)}</b><small>en stock</small></span>}
              </li>
            )
          })}
        </ol>
      )}
      <Link className="sfi-histo__tout" to={`/stock/mouvements?article=${produitId}`}>
        Tout l&apos;historique<Icone nom="droite" taille={16} />
      </Link>
      {dialogue}
    </section>
  )
}
