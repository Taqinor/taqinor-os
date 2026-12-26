/* Le bouton doré du panneau, avec le refus du serveur au-dessus. */
import Icone from '../../dessin/Icone'

export default function Pied({ geste, titre, libelle, envois, pret, onPasse }) {
  const { bloque, phrase } = geste.avant(pret ? envois() : [])
  return (
    <>
      {geste.passage.phrase ? <p className="mv-refus" role="status">{geste.passage.phrase}</p> : null}
      {phrase ? <p className="mv-refus" role="status">{phrase}</p> : null}
      {geste.refus ? (
        <div className="mv-refus" role="alert">
          {geste.refus.phrases.map((p) => <p key={p}>{p}</p>)}
          {geste.refus.montre ? (
            <button type="button" className="mv-lien" disabled={!pret || bloque || geste.enCours}
              onClick={() => geste.lancer(titre, envois(), { accepter: geste.refus.montre, onPasse })}>
              {titre} quand même
            </button>
          ) : null}
        </div>
      ) : null}
      <button type="button" className="mv-or" disabled={!pret || bloque || geste.enCours} onClick={() => geste.lancer(titre, envois(), { onPasse })}>
        <Icone nom="coche" taille={20} trait={2.4} />{libelle}
      </button>
    </>
  )
}
