import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { EtatArticle, EtatLecture } from '../../commun/Pieces'
import { libre, lieu as lieuDit, quantite, uniteDe } from '../../commun/mots'
import { TRI_PAR_URGENCE, etatDe, nombre, ou } from './regles'

const COLONNES = [
  { cle: 'article', libelle: 'Article', tri: 'nom' },
  { cle: 'ou', libelle: 'Où' },
  { cle: 'stock', libelle: 'En stock', tri: 'quantite_stock' },
  { cle: 'promis', libelle: 'Promis' },
  { cle: 'dispo', libelle: 'Disponible', tri: 'disponible', lot: true },
  { cle: 'route', libelle: 'En route' },
  // « État » rend le tri par urgence, seulement quand le serveur le sert.
  { cle: 'etat', libelle: 'État', tri: TRI_PAR_URGENCE ? '' : undefined, lot: true },
]

/* En-tête : un bouton seulement quand le serveur sait trier la colonne (`lot` : avec les états servis). */
function EnTete({ colonne, ordre, trier, avecEtats }) {
  const triable = colonne.tri !== undefined && (!colonne.lot || avecEtats)
  const actif = triable && ordre.replace('-', '') === colonne.tri
  return (
    <div role="columnheader" className={`pr-col pr-col--${colonne.cle}`}
      aria-sort={actif ? (ordre.startsWith('-') || !colonne.tri ? 'descending' : 'ascending') : undefined}>
      {triable ? (
        <button type="button" onClick={() => trier(ordre === colonne.tri && colonne.tri ? `-${colonne.tri}` : colonne.tri)}>
          {colonne.libelle}
          {actif ? <span className={ordre && !ordre.startsWith('-') ? 'pr-monte' : ''}><Icone nom="bas" taille={14} /></span> : null}
        </button>
      ) : <span data-lieu={colonne.lieu}>{colonne.libelle}</span>}
    </div>
  )
}

const Chiffre = ({ cle, valeur, unite, children }) => (
  <div role="cell" className={`pr-col pr-col--${cle}`}><span data-zero={nombre(valeur) === 0 || undefined}>{quantite(valeur, nombre(valeur) === 0 ? '' : unite)}</span>{children}</div>
)

/* Un lieu choisi : la colonne dit ce qu'il contient, le total dessous. Le serveur retire les lignes à zéro. */
function Stock({ p, lieuChoisi }) {
  const total = <Chiffre cle="stock" valeur={p.quantite_stock} unite={uniteDe(p)} />
  if (!lieuChoisi || !p.stock_par_emplacement) return total
  const ici = p.stock_par_emplacement.find((e) => e.emplacement_id === lieuChoisi.id)?.quantite ?? 0
  return <Chiffre cle="stock" valeur={ici} unite={uniteDe(p)}><small>total {quantite(p.quantite_stock, uniteDe(p))}</small></Chiffre>
}

const titreLieu = (l) => (l.est_camionnette ? `Dans la ${l.nom[0].toLowerCase()}${l.nom.slice(1)}` : lieuDit(l.nom))

function Ligne({ p, lieuChoisi, camionnettes, choisie, cochee, choisir, cocher }) {
  const { disponible: dispo, manque } = libre(p.quantite_disponible)
  const seuil = nombre(p.seuil_alerte)
  const etat = etatDe(p)
  const { lignes: places, detail } = ou(p, camionnettes)
  return (
    <div role="row" className="pr-ligne" aria-selected={choisie} onClick={() => choisir(p.id)}>
      <div role="cell" className="pr-coche">
        <label className="pr-case" onClick={(e) => e.stopPropagation()}>
          <input type="checkbox" aria-label={`Cocher ${p.nom}`} checked={cochee} onChange={() => cocher(p)} />
        </label>
      </div>
      <div role="cell" className="pr-col pr-col--vignette"><Vignette produit={p} taille={40} /></div>
      <div role="cell" className="pr-col pr-col--article">
        <Link to={`/stock/produits/${p.id}`} title={p.nom} onClick={(e) => e.stopPropagation()}><span>{p.nom}</span><small>{p.sku}</small></Link>
      </div>
      <div role="cell" className="pr-col pr-col--ou">{places[0] ? <span>{places[0]}</span> : null}{places[1] ? <small title={detail ?? undefined}>{places[1]}</small> : null}</div>
      <Stock p={p} lieuChoisi={lieuChoisi} />
      <Chiffre cle="promis" valeur={p.quantite_reservee} unite={uniteDe(p)} />
      <div role="cell" className="pr-col pr-col--dispo">
        {dispo === null ? null : <strong data-manque={manque > 0 || undefined}>{quantite(dispo, uniteDe(p))}</strong>}
        {manque && !etat?.fort ? <small>il en manque {quantite(manque, uniteDe(p))}</small>
          : seuil ? <small>seuil {quantite(seuil, uniteDe(p))}</small> : null}
      </div>
      <Chiffre cle="route" valeur={p.quantite_en_route} unite={uniteDe(p)} />
      <div role="cell" className="pr-col pr-col--etat" data-fort={etat?.fort || undefined}>
        {etat ? <EtatArticle etat={etat.etat} mot={etat.mot} detail={etat.detail} /> : null}
      </div>
    </div>
  )
}

export default function Tableau({ liste, choisi, choisir, coches, cocher, cocherTout, camionnettes, ordre, trier, serre, filtree, pied, lieuChoisi }) {
  const avecEtats = liste.lignes.some((p) => p.etat_stock)
  const tout = liste.lignes.length > 0 && liste.lignes.every((p) => coches.has(p.id))
  const bas = (e) => { const b = e.currentTarget; if (b.scrollHeight - b.scrollTop - b.clientHeight < 200) liste.suite() }
  return (
    <section role="table" aria-label="Articles en stock" className={`pr-table${serre ? ' pr-table--serre' : ''}`}>
      <div className="pr-defile" onScroll={bas}>
        <div role="row" className="pr-tete">
          <div role="columnheader" className="pr-coche">
            <label className="pr-case"><input type="checkbox" aria-label="Cocher tous les articles" checked={tout} onChange={() => cocherTout(!tout)} /></label>
          </div>
          <div role="columnheader" aria-label="Image" className="pr-col pr-col--vignette" />
          {COLONNES.map((c) => (c.cle === 'stock' && lieuChoisi ? { cle: c.cle, libelle: titreLieu(lieuChoisi), lieu: true } : c)).map((c) => <EnTete key={c.cle} colonne={c} ordre={ordre || (TRI_PAR_URGENCE ? '' : 'nom')} trier={trier} avecEtats={avecEtats} />)}
        </div>
        <EtatLecture chargement={liste.chargement} erreur={liste.lignes.length ? null : liste.erreur} relire={liste.relire}
          vide={liste.lignes.length ? null : filtree ? 'Aucun article pour ce filtre.' : "Aucun article pour l'instant."} />
        {liste.lignes.map((p) => (
          <Ligne key={p.id} p={p} lieuChoisi={lieuChoisi} camionnettes={camionnettes} choisie={p.id === choisi} cochee={coches.has(p.id)} choisir={choisir} cocher={cocher} />
        ))}
      </div>
      {liste.erreur && liste.lignes.length ? (
        <p className="pr-suite" role="alert">
          La suite de la liste n&apos;a pas répondu. <button type="button" className="st-bouton st-bouton--lien" onClick={liste.suite}>Réessayer</button>
        </p>
      ) : null}
      {pied ?? (
        <div className="pr-pied">
          {liste.total === null ? <span /> : (
            <span><strong>{quantite(liste.total)} article{liste.total > 1 ? 's' : ''}</strong>{liste.lignes.length < liste.total ? ', la liste continue en descendant' : ''}</span>
          )}
          {avecEtats && !ordre ? <span className="pr-pied__tri">Triés : {TRI_PAR_URGENCE ? 'le plus urgent en haut' : 'par nom'}</span> : null}
        </div>
      )}
    </section>
  )
}
