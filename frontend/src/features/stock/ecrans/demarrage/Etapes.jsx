import Icone from '../../dessin/Icone'
import { heure, jour } from '../../commun/mots'

/* Les quatre étapes. L'état de chacune vient de ce que le serveur dit ; ce qu'il ne dit pas n'est pas écrit. */
function Etat({ etat }) {
  if (!etat) return null
  const [sorte, mot] = etat
  return (
    <span className={`dm-etat dm-etat--${sorte}`}>
      {sorte === 'encours' && <Icone nom="horloge" taille={14} />}
      {sorte === 'fait' && <Icone nom="coche" taille={14} />}
      {sorte === 'non' && <span className="dm-anneau" aria-hidden="true" />}
      {mot}
    </span>
  )
}

const commence = ({ par, le }) => `Commencé par ${par}, ${jour(le.slice(0, 10), { relatif: false })} à ${heure(le)}`

export default function Etapes({ liste, courante, choisir }) {
  return (
    <aside className="st-carte dm-etapes" aria-label="Les quatre étapes">
      <h1>Mettre le stock<br />en route</h1>
      <ol>
        {liste.map((e, i) => (
          <li key={e.titre} aria-current={e.cle === courante ? 'step' : undefined}>
            <button type="button" onClick={() => choisir(e.cle)}>
              <span className="dm-rond">{i + 1}</span>
              <span className="dm-etape">
                <strong>{e.titre}</strong>
                <Etat etat={e.etat} />
                <span className="dm-etape__texte">{e.texte}</span>
                {e.etat?.[0] === 'encours' && e.servi?.commence?.par && <span className="dm-etape__texte">{commence(e.servi.commence)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p>Vous pouvez vous arrêter à tout moment : chaque étape reprend là où vous l&apos;avez laissée.</p>
    </aside>
  )
}
