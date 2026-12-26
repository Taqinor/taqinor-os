import Icone from '../../dessin/Icone'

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

export default function Etapes({ liste }) {
  return (
    <aside className="st-carte dm-etapes" aria-label="Les quatre étapes">
      <h1>Mettre le stock<br />en route</h1>
      <ol>
        {liste.map((e, i) => (
          <li key={e.titre} aria-current={i === 0 ? 'step' : undefined}>
            <span className="dm-rond">{i + 1}</span>
            <span className="dm-etape">
              <strong>{e.titre}</strong>
              <Etat etat={e.etat} />
              <span className="dm-etape__texte">{e.texte}</span>
            </span>
          </li>
        ))}
      </ol>
      <p>Vous pouvez vous arrêter à tout moment : chaque étape reprend là où vous l&apos;avez laissée.</p>
    </aside>
  )
}
