import { useState } from 'react'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { compte, pluriel, quantite } from '../../commun/mots'
import { quantiteValide } from './fichier'

/* Les articles prêts à écrire : cinq d'abord, tous sur demande, triables par colonne. */
const COLONNES = [['nom', 'Article'], ['sku', 'Référence'], ['marque', 'Marque'], ['quantite_stock', 'Quantité du tableur']]
const nombre = (t) => Number(String(t).replace(/\s/g, '').replace(',', '.'))
const qte = (t) => (t && quantiteValide(t) ? quantite(nombre(t)) : t)

export default function CartePrets({ lignes, tout, voirTout }) {
  const [tri, setTri] = useState(null)
  const triees = tri ? [...lignes].sort((a, b) => (tri.champ === 'quantite_stock'
    ? nombre(a[tri.champ]) - nombre(b[tri.champ]) : a[tri.champ].localeCompare(b[tri.champ], 'fr')) * tri.sens) : lignes
  return (
    <section className="st-carte dm-prets" aria-label="Articles prêts">
      <header>
        <h2><Icone nom="coche" taille={20} />{compte(lignes.length, 'prêt')}</h2>
        {lignes.length > 5 && (
          <button type="button" className="st-bouton dm-doux" aria-expanded={tout} onClick={() => voirTout(!tout)}>
            {tout ? 'Réduire' : `Voir les ${lignes.length}`}
          </button>
        )}
      </header>
      <div className="dm-grille dm-entete">
        {COLONNES.map(([champ, titre]) => (
          <button key={champ} type="button" aria-label={`Trier par ${titre.toLowerCase()}`}
            onClick={() => setTri({ champ, sens: tri?.champ === champ ? -tri.sens : 1 })}>{titre}</button>
        ))}
      </div>
      <ul aria-label={`${lignes.length} ${pluriel(lignes.length, 'article prêt', 'articles prêts')}`}>
        {(tout ? triees : triees.slice(0, 5)).map((l) => (
          <li key={l.n} className="dm-grille">
            <span className="dm-article"><Vignette produit={l} taille={28} /><strong>{l.nom}</strong></span>
            <span>{l.sku || <em>vide</em>}</span>
            <span>{l.marque || <em>vide</em>}</span>
            <b>{qte(l.quantite_stock) || <em>vide</em>}</b>
          </li>
        ))}
      </ul>
    </section>
  )
}
