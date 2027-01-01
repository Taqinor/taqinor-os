import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { lectures } from '../../commun/api'
import { Compteur, EtatLecture } from '../../commun/Pieces'
import useLecture from '../../commun/useLecture'
import { compte, jour, libre, majuscule, quantite, uniteDe } from '../../commun/mots'
import { arrivee, explication, nombre, ou } from './regles'
import Bureau from './Bureau'

const MONTRES = 4

function Disponible({ p }) {
  const [stock, promis] = [p.quantite_stock, p.quantite_reservee].map(nombre)
  const { disponible: dispo, manque } = libre(p.quantite_disponible)
  if (dispo === null) return null
  const q = (n) => quantite(n, uniteDe(p))
  const deCote = nombre(p.quantite_mise_de_cote)
  return (
    <div className="pr-nuit">
      <p><strong>{q(dispo)}</strong><span>disponible</span></p>
      {stock === null || promis === null ? null : (
        <small>{q(stock)} en stock − {q(promis)} promis{deCote > 0 ? ` − ${q(deCote)} mis de côté` : ''}{manque ? ` : il en manque ${q(manque)}` : ` = ${q(dispo)} disponible`}</small>
      )}
    </div>
  )
}

function EnRoute({ p }) {
  const route = nombre(p.quantite_en_route)
  if (route === null) return null
  const date = arrivee(p)
  return (
    <p className="pr-route">
      <Icone nom="boite" taille={16} />
      En route : {route ? `${quantite(route, uniteDe(p))}${date ? `, prévu ${jour(date)}` : ''}` : 'aucune arrivée prévue'}
    </p>
  )
}

function Promis({ id }) {
  const lire = useCallback(() => lectures.promis(id), [id])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const lignes = donnees?.lignes ?? []
  if (donnees && !donnees.lignes) return null
  return (
    <div className="pr-promis">
      <div><h3>Promis à</h3>{donnees ? <span>{compte(lignes.length, 'chantier')}</span> : null}</div>
      <EtatLecture chargement={chargement} erreur={erreur} relire={relire} vide={donnees && !lignes.length ? "Aucun chantier pour l'instant." : null} />
      {lignes.length ? (
        <ul>
          {lignes.slice(0, MONTRES).map((l, i) => (
            <li key={l.installation_id ?? `autre-${i}`}><strong>{l.installation_id ? l.nom : majuscule(l.nom)}</strong><span>{l.date_pose ? jour(l.date_pose, { relatif: false }) : 'pas de date'}</span></li>
          ))}
          {lignes.length > MONTRES ? <li><Link to={`/stock/produits/${id}`}>et {compte(lignes.length - MONTRES, 'autre')}</Link></li> : null}
        </ul>
      ) : null}
    </div>
  )
}

/* La quantité proposée se corrige avant de partir vers Achats ; rien n'est commandé d'ici. */
function Commander({ p }) {
  const [saisie, setSaisie] = useState(null)
  const valeur = saisie ?? nombre(p.quantite_suggeree)
  const note = explication(p)
  return (
    <div className="pr-commander">
      {note ? <p className="pr-note">{note.texte}<strong>{note.calcul}</strong>.</p> : null}
      <div>
        <Compteur valeur={valeur} onChange={setSaisie} libelle="Quantité à commander" min={1} />
        {Number(valeur) > 0
          ? <Link className="st-bouton st-bouton--or" to={`/stock/achats?article=${p.id}&quantite=${valeur}`}>Commander {quantite(valeur, uniteDe(p))}</Link>
          : <button type="button" className="st-bouton st-bouton--or" disabled>Indiquez la quantité</button>}
      </div>
      <small>Rien ne part avant votre relecture.</small>
    </div>
  )
}

export default function Panneau({ p, camionnettes, droits, or }) {
  const gestes = [
    droits.recevoir && { cle: 'recevoir', libelle: 'Recevoir', icone: 'telecharger', to: `/stock/recevoir${p.bcf_sources_en_commande?.[0] ? `?commande=${p.bcf_sources_en_commande[0].bon_commande_id}` : ''}` },
    droits.mouvement && { cle: 'charger', libelle: 'Charger', icone: 'camion', to: `/stock/mouvements?geste=charger&article=${p.id}` },
    droits.mouvement && { cle: 'sortir', libelle: 'Sortir', icone: 'haut', to: `/stock/mouvements?geste=sortir&article=${p.id}` },
  ].filter(Boolean)
  const place = ou(p, camionnettes).panneau
  return (
    <aside className="pr-panneau" aria-label={`Article choisi : ${p.nom}`}>
      <div className="pr-panneau__tete">
        <Vignette produit={p} taille={96} />
        <div><h2>{p.nom}</h2><span>{[p.sku, place].filter(Boolean).join(' · ')}</span></div>
      </div>
      <Disponible p={p} />
      <EnRoute p={p} />
      <Promis key={`promis-${p.id}`} id={p.id} />
      {gestes.length ? (
        <div className="pr-gestes">
          {gestes.map((g) => <Link key={g.cle} to={g.to} data-geste={g.cle}><Icone nom={g.icone} taille={18} />{g.libelle}</Link>)}
        </div>
      ) : null}
      {droits.commander && or && nombre(p.quantite_suggeree) > 0 ? <Commander key={`commander-${p.id}`} p={p} /> : null}
      {droits.commander ? null : <Bureau key={`bureau-${p.id}`} produit={p} />}
      <Link className="pr-fiche" to={`/stock/produits/${p.id}`}>Ouvrir la fiche<Icone nom="droite" taille={16} /></Link>
    </aside>
  )
}
