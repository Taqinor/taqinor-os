import { useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import { compte, heure, jour } from '../../commun/mots'
import useEnvois from '../../commun/useEnvois'

const quand = (fait) => `${jour(fait.le.slice(0, 10), { relatif: false })} à ${heure(fait.le)} par ${fait.par}`
const noms = (articles) => articles.map((a) => a.nom).join(', ')

/* Les imports faits ici. « Annuler cet import » n'existe que tant qu'aucun de ses articles n'a servi. */
export default function CarteImports({ imports, relire }) {
  const { envoyer } = useEnvois()
  const [confirme, setConfirme] = useState(null)
  const [refus, setRefus] = useState(null)
  const [retires, setRetires] = useState(null)
  if (!imports?.length) return null
  const annuler = async (id) => {
    setRefus(null)
    try {
      const { donnees } = await envoyer({ titre: 'Annuler un import', methode: 'post', url: adresses.annulerImport(id), gardable: false })
      setRetires(donnees?.retires ?? null)
      relire()
    } catch (e) {
      const d = e?.response?.data
      setRefus({ id, phrase: [d?.detail || frenchError(e, "L'import n'a pas été annulé."), d?.articles && noms(d.articles)].filter(Boolean).join(' ') })
      relire()
    }
    setConfirme(null)
  }
  return (
    <section className="st-carte dm-imports" aria-label="Imports faits">
      <h2>Imports faits</h2>
      {retires !== null && <p role="status">{compte(retires, 'article retiré', 'articles retirés')}, quantités remises à zéro par un mouvement inverse.</p>}
      <ul>
        {imports.map((i) => (
          <li key={i.id}>
            <div>
              <strong>{i.fichier}</strong>
              <span>{compte(i.ecrits, 'article écrit', 'articles écrits')}{i.fait ? `, ${quand(i.fait)}` : ''}</span>
              {i.annule ? <span>Annulé {quand(i.annule)}.</span> : null}
              {!i.annule && !i.annulable && i.servis.length ? <span>Ne peut plus être annulé : {noms(i.servis)} {i.servis.length > 1 ? 'ont' : 'a'} servi.</span> : null}
              {refus?.id === i.id ? <p role="alert">{refus.phrase}</p> : null}
            </div>
            {i.annulable ? (
              <button type="button" className="st-bouton dm-doux" onClick={() => (confirme === i.id ? annuler(i.id) : setConfirme(i.id))}>
                {confirme === i.id ? "Confirmer l'annulation" : 'Annuler cet import'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
