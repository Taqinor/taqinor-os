import Vignette from '../../dessin/Vignette'
import { libre, nomCourt, quantite, uniteDe } from '../../commun/mots'
import { phrase } from './donnees'

/** La carte de nuit : ce qui est disponible, puis En stock, Promis, En route. */
export default function Combien({ p }) {
  const unite = uniteDe(p)
  const { disponible } = libre(p.quantite_disponible)
  // Le chiffre et son unité ne se coupent jamais ; l'unité s'écrit en petit.
  const texte = disponible === null ? null : quantite(disponible, unite)
  const chiffre = disponible === null ? null : quantite(disponible)
  const suffixe = texte === chiffre ? '' : texte?.slice(chiffre.length).trim()
  const taille = chiffre === null || chiffre.length <= 3 ? undefined : chiffre.length <= 5 ? 'moyen' : 'petit'
  const colonne = (nom, valeur) => {
    const t = quantite(valeur, unite)
    return <div><dt>{nom}</dt><dd className={t === null ? 'ch-absent' : undefined}>{t ?? 'à renseigner'}</dd></div>
  }
  // Plus rien de libre : la phrase prend la place du nombre.
  const toutPromis = disponible === 0 && !libre(p.quantite_disponible).manque && Number(p.quantite_reservee) > 0
  const dit = toutPromis ? phrase(p).replace('Tout est promis.', '').trim() : phrase(p)
  return (
    <section className="ch-nuit" aria-label="Combien">
      <div className="ch-nuit__haut">
        <Vignette produit={p} taille={108} />
        <div className="ch-nuit__textes">
          <h1>{nomCourt(p)}</h1>
          <span className="ch-ref">{p.sku}</span>
          {toutPromis ? <p><span className="ch-nombre" data-promis><strong data-taille="petit">Tout est promis</strong></span></p>
            : chiffre === null ? <p className="ch-absent">Disponible à renseigner</p> : (
            <p>
              <span className="ch-nombre"><strong data-taille={taille}>{chiffre}</strong>{suffixe ? <small>{suffixe}</small> : null}</span>
              <span className="ch-dispo">disponible</span>
            </p>
          )}
        </div>
      </div>
      <dl>
        {colonne('En stock', p.quantite_stock)}
        {colonne('Promis', p.quantite_reservee)}
        {colonne('En route', p.quantite_en_route ?? p.quantite_en_commande)}
      </dl>
      {dit ? <p className="ch-phrase">{dit}</p> : null}
    </section>
  )
}
