import { useCallback, useState } from 'react'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import useEnvois from '../../commun/useEnvois'
import { EtatLecture } from '../../commun/Pieces'
import { quantite } from '../../commun/mots'
import { frenchError } from '../../../../lib/frenchError'
import { Stepper } from './Communs'
import { nomAutre, suivi } from './modele'

/* Stock L5 — « Autre chose est arrivé » : ce qui n'est sur aucune ligne de la commande. Rien n'en entre en stock ;
   après validation on dit « garder » ou « rendre ». */
function Recherche({ choisir, commandes }) {
  const [texte, setTexte] = useState('')
  const q = texte.trim()
  const lire = useCallback(() => lectures.produits({ search: q }), [q])
  const { donnees, erreur, chargement, relire } = useLecture(q ? lire : null)
  const articles = donnees?.results ?? donnees ?? []
  const caches = (donnees?.count ?? articles.length) - articles.length
  return (
    <div className="rec-autre__recherche">
      <input autoFocus type="search" aria-label="Chercher l'article arrivé" placeholder="Nom de l'article" value={texte}
        onChange={(e) => setTexte(e.target.value)} />
      {q && (chargement || erreur) && <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />}
      {q && donnees && !articles.length && <p className="st-etat">{`Rien trouvé pour « ${q} »`}</p>}
      {articles.length > 0 && (
        <ul>
          {articles.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={commandes.has(p.id)} onClick={() => choisir(p)}>
                <Vignette produit={p} taille={40} />
                <span>{nomAutre({ article: p })}{commandes.has(p.id) && <small>Déjà sur la commande</small>}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {caches > 0 && <p className="st-etat">Encore {caches} : précisez le nom.</p>}
    </div>
  )
}

export default function AutreChose({ reception, telephone = false }) {
  const { enPlus, setEnPlus, signalerRefus, bc } = reception
  const commandes = new Set((bc?.lignes ?? []).map((l) => l.produit))
  const [cherche, setCherche] = useState(false)
  const changer = (produit, valeurs) => setEnPlus((liste) => liste.map((a) => (a.produit === produit ? { ...a, ...valeurs } : a)))
  const choisir = (p) => {
    setEnPlus((liste) => (liste.some((a) => a.produit === p.id) ? liste : [...liste, { produit: p.id, article: p, quantite: '', series: '' }]))
    setCherche(false)
  }
  const retirer = (produit) => {
    setEnPlus((liste) => liste.filter((a) => a.produit !== produit))
    signalerRefus(`autre:${produit}`, false)
  }
  return (
    <div className={`rec-autre${telephone ? ' rec-autre--tel' : ''}`}>
      {enPlus.map((a) => (
        <div key={a.produit} className="rec-autre__rang">
          <Vignette produit={a.article} taille={40} />
          <p><strong>{nomAutre(a)}</strong><small>Pas sur la commande : n&apos;entre pas en stock.</small></p>
          <Stepper libelle={`Quantité arrivée, ${nomAutre(a)}`} champ="bon" valeur={a.quantite} className="rec-pas"
            surChange={(n) => changer(a.produit, { quantite: n })} surRefus={(oui) => signalerRefus(`autre:${a.produit}`, oui)} />
          <button type="button" className="rec-autre__retirer" onClick={() => retirer(a.produit)}>Retirer</button>
          {a.article && suivi(a) && (
            <input aria-label={`Numéros de série, ${nomAutre(a)}`} placeholder="Numéros de série (facultatif)" value={a.series}
              onChange={(e) => changer(a.produit, { series: e.target.value })} />
          )}
        </div>
      ))}
      {cherche && <Recherche choisir={choisir} commandes={commandes} />}
      <button type="button" className="rec-autre__ouvrir" aria-expanded={cherche} onClick={() => setCherche(!cherche)}>
        <Icone nom="plus" taille={telephone ? 18 : 16} trait={2.2} />Autre chose est arrivé
      </button>
    </div>
  )
}

const DECIDE = { garder: 'Noté : à garder.', rendre: 'Noté : à rendre.' }
const SERIES = ' Ses numéros de série ne sont pas encore enregistrés au stock.'

/** Après validation : ce qui est arrivé sans être commandé, à garder ou à rendre (a-verifier/<id>/regler/). */
export function TropSansCommande({ trop, annule = false }) {
  const { envoyer } = useEnvois()
  const [etat, setEtat] = useState({ encours: false, dit: null, erreur: null })
  // La phrase sur les numéros de série ne concerne que les articles qui en ont.
  const id = trop.produit_id
  const lire = useCallback(() => lectures.produit(id), [id])
  const { donnees: article } = useLecture(id ? lire : null)
  const dire = (decision) => DECIDE[decision] + (decision === 'garder' && article && suivi({ article }) ? SERIES : '')
  const regler = async (decision) => {
    setEtat({ encours: true, dit: null, erreur: null })
    try {
      const r = await envoyer({ titre: `${trop.nom} : ${decision}`, url: adresses.regler(trop.point_id), corps: { note: '', decision } })
      setEtat({ encours: false, erreur: null, dit: r.etat === 'garde' ? `${dire(decision)} La décision partira au retour du réseau.` : dire(decision) })
    } catch (e) {
      setEtat({ encours: false, dit: null, erreur: e?.response?.data?.detail || frenchError(e, "La décision n'est pas partie.") })
    }
  }
  return (
    <div className="rec-autre__decision">
      <p>{`${trop.nom} : ${quantite(trop.en_trop)}, pas sur la commande, non ajouté au stock.`}</p>
      {!annule && trop.point_id && !etat.dit && (
        <div role="group" aria-label={`Que fait-on de ${trop.nom} ?`}>
          <button type="button" className="st-bouton st-bouton--contour" disabled={etat.encours} onClick={() => regler('garder')}>Garder</button>
          <button type="button" className="st-bouton st-bouton--contour" disabled={etat.encours} onClick={() => regler('rendre')}>Rendre</button>
        </div>
      )}
      {etat.dit && <p role="status">{etat.dit}</p>}
      {etat.erreur && <p role="alert" className="rec-alerte">{etat.erreur}</p>}
    </div>
  )
}
