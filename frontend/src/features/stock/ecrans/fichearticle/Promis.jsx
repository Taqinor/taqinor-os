import { useRef, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { useConfirmation } from '../../useConfirmation'
import { adresses } from '../../commun/api'
import { EtatLecture } from '../../commun/Pieces'
import { compte, jour, majuscule, nombreDe, quantite, uniteDe } from '../../commun/mots'
import useEnvois from '../../commun/useEnvois'
import { dateCourte, finSerie, jourCourt, motArticle } from './donnees'

const FEMININS = ['batterie', 'pompe']

/* « Rendre cet onduleur au stock ? Villa Idrissi, le mardi 29, ne l'aura plus. » : mot de métier inconnu, le nombre servi. */
function question(l, produit, mot) {
  const n = Number(l.quantite)
  const f = FEMININS.includes(mot)
  const connu = mot !== 'unité'
  const ce = f ? 'cette' : /^[aeiouéè]/.test(mot) ? 'cet' : 'ce'
  const quoi = !connu ? nombreDe(l.quantite, produit) : n === 1 ? `${ce} ${mot}` : `ces ${compte(n, mot, mot === 'panneau' ? 'panneaux' : undefined)}`
  const jourDit = jour(l.date_pose, { relatif: false })
  const suite = n > 1 ? (f ? 'elles seront promises' : 'ils seront promis') : f ? 'elle sera promise' : 'il sera promis'
  return {
    title: `Rendre ${quoi} au stock ?`,
    description: `${l.nom}${jourDit ? `, le ${jourDit},` : ''} ne ${n > 1 ? 'les' : "l'"}${n > 1 ? ' ' : ''}aura plus. Si le chantier est préparé de nouveau, ${suite} à nouveau.`,
  }
}

/* « Promis à » : les chantiers qui attendent l'article, dans l'ordre servi. */
export default function Promis({ produit, lecture, peutLiberer, apresEcriture }) {
  const { donnees, erreur, chargement, relire } = lecture
  const lignes = donnees?.lignes ?? []
  const mot = motArticle(produit)
  // Une unité de mesure s'écrit (« 360 m ») ; une pièce se compte sous le nom de l'article.
  const unite = uniteDe(produit)
  const dire = (n) => (quantite(n, unite) === quantite(n) ? compte(n, mot) : quantite(n, unite))
  const { envoyer } = useEnvois()
  const [confirmer, dialogue] = useConfirmation()
  const [suite, setSuite] = useState(null)
  const [encours, setEncours] = useState(false)
  const cles = useRef(new Map())

  // Une clé par geste, gardée jusqu'à la réussite : un second appui ne le compte pas deux fois.
  const partir = async (nom, url, corps, titre) => {
    const cle = cles.current.get(nom) ?? makeOpId()
    cles.current.set(nom, cle)
    setEncours(true)
    setSuite((s) => (s?.libere ? { libere: s.libere } : null))
    try {
      await envoyer({ titre, url, corps, cle, gardable: false })
      cles.current.delete(nom)
      apresEcriture()
      return true
    } catch (e) {
      // La ligne « Libéré · Annuler » reste : la promesse est toujours levée.
      setSuite((s) => ({ libere: s?.libere, refus: frenchError(e, "Le geste n'a pas été enregistré.") }))
      return false
    } finally {
      setEncours(false)
    }
  }
  const liberer = async (l) => {
    const oui = await confirmer({ ...question(l, produit, mot), confirmLabel: 'Libérer', cancelLabel: 'Garder' })
    const corps = { produit: produit.id, motif: '' }
    if (oui && await partir(`liberer-${l.installation_id}`, adresses.liberer(l.installation_id), corps, `Libérer ${l.nom}`)) {
      setSuite({ libere: l })
    }
  }
  const annuler = async ({ installation_id: chantier, nom }) => {
    if (await partir(`promettre-${chantier}`, adresses.promettre(chantier), { produit: produit.id }, `Promettre à ${nom}`)) setSuite(null)
  }
  return (
    <section className="sfi-carte sfi-promis" aria-label="Promis à">
      <header>
        <h2>Promis à</h2>
        {donnees && lignes.length > 0 && <span>{dire(donnees.total)}, {compte(lignes.length, 'chantier')}</span>}
      </header>
      {suite?.libere && (
        <p className="sfi-fait" role="status">
          Libéré : {suite.libere.nom}.
          <button type="button" disabled={encours} onClick={() => annuler(suite.libere)}>Annuler</button>
        </p>
      )}
      {suite?.refus && <p className="sfi-refus" role="alert">{suite.refus}</p>}
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire}
        vide={donnees && !lignes.length ? "Aucun chantier n'attend cet article." : null} />
      {!erreur && lignes.length > 0 && (
        <ul>
          {lignes.map((l, i) => {
            const date = dateCourte(l.date_pose)
            const series = l.numeros_serie ?? []
            const detail = [
              jourCourt(l.date_pose),
              l.equipe ? `Équipe ${l.equipe}` : null,
              series.length ? `numéro ${series.map(finSerie).join(', ')}` : null,
              produit.suivi_serie && series.length < Number(l.quantite) ? 'numéro à choisir' : null,
            ].filter(Boolean).join(' · ')
            return (
              <li key={l.installation_id ?? `autre-${i}`}>
                {date
                  ? <span className="sfi-date"><b>{date.jour}</b><small>{date.mois}</small></span>
                  : <span className="sfi-date sfi-date--sans"><small>sans</small><small>date</small></span>}
                <span className="sfi-promis__qui"><strong>{l.installation_id ? l.nom : majuscule(l.nom)}</strong><span>{detail}</span></span>
                <b className="sfi-promis__qte" aria-label={dire(l.quantite)}>{quantite(l.quantite, unite)}</b>
                {peutLiberer && (
                  <button type="button" className="sfi-liberer" disabled={encours} onClick={() => liberer(l)}
                    aria-label={`Libérer ${l.nom}`}>Libérer</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {dialogue}
    </section>
  )
}
