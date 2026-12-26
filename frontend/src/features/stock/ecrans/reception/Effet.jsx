import Vignette from '../../dessin/Vignette'
import Icone from '../../dessin/Icone'
import { quantite } from '../../commun/mots'
import { effet, enMots, genreDe, nomCourt, nomGenre, saisieDe, sortiDeRoute, totalAbimes } from './modele'

/** Colonne de droite : avant → après, à partir des chiffres servis et de ce qui est tapé. */
export default function Effet({ reception }) {
  const { lignes, recu, saisie, bc, fait, series } = reception
  const abimes = totalAbimes(lignes, saisie)
  const etiquettes = series.filter(([, n]) => n > 0)
  const total = etiquettes.reduce((t, [, n]) => t + n, 0)
  const repartis = lignes.every((l) => !saisieDe(saisie, l).abime || saisieDe(saisie, l).suite === 'refuse')
  return (
    <aside className="st-carte rec-effet">
      <h2>Ce que cela change</h2>
      <p className="rec-effet__note">{"Rien n'entre en stock avant de valider."}</p>
      {recu.map(([l, n]) => {
        const e = effet(l, n, bc.emplacement_destination, sortiDeRoute(l, n, saisie))
        if (!e) return null
        return (
          <div key={l.id} className="rec-bloc">
            <div className="rec-bloc__tete"><Vignette produit={l.article} taille={40} /><strong>{nomCourt(l)}</strong></div>
            {e.rangs.map(([mot, [avant, apres, manque]]) => (
              <div key={mot} className="rec-bloc__rang">
                <span>{manque ? `${mot} · il en manque ${quantite(manque)}` : mot}</span><span>{quantite(avant)}</span><span aria-hidden="true">→</span><strong>{quantite(apres)}</strong>
              </div>
            ))}
            <p>
              {e.principal && <>{`${quantite(e.principal.quantite)} au ${e.principal.nom.toLowerCase()}${e.rangement ? `, ${e.rangement}` : ''}`}<br /></>}
              {e.autres.map((x) => `${quantite(x.quantite)} ${x.nom.toLowerCase().replace(/camionnette (.)/, (m, c) => `camionnette ${c.toUpperCase()}`)}`).join(' · ')}
            </p>
          </div>
        )
      })}
      <span className="rec-espace" />
      {abimes > 0 && (
        <div className="rec-reclamer">
          <Icone nom="message" taille={20} />
          <p><strong>{`${enMots(lignes.map((l) => [l, saisie[l.id]?.abime ?? 0]))} à réclamer à ${bc.fournisseur_nom}.`}</strong><br />
            {repartis ? 'Ils repartent : ni en stock, ni disponibles.' : 'Ils sont à part : ni en stock, ni disponibles.'}<br />Aucun message ne part tout seul.</p>
        </div>
      )}
      {total > 0 && !fait && (
        <p className="rec-etiquettes"><Icone nom="imprimer" taille={16} />
          {total === 1
            ? `1 étiquette à imprimer : l'${genreDe(etiquettes[0][0]) === 'onduleur' ? 'onduleur' : 'article'}`
            : `${total} étiquettes à imprimer : ${etiquettes.map(([l, n]) => `${n} ${nomGenre(l)}${n > 1 ? 's' : ''}`).join(', ')}`}
        </p>
      )}
    </aside>
  )
}
