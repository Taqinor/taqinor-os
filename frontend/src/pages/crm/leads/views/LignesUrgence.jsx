// L5F-255 — les lignes du tableau rangées sous « En retard · 41 »,
// « Aujourd'hui · 12 », « Rien de prévu · 27 » et « Plus tard · 83 ».
import { Fragment, useContext } from 'react'
import { libelleSuite } from './sectionsUrgence'
import { NombresExacts } from '../nombresExacts'

// L5F-256 — `enCartes` (téléphone) : le titre dans un `tbody`, les lignes du
// groupe et son « Voir les N autres » dans un autre, qui fait la carte.
export default function LignesUrgence({
  sections, avecSelection, colonnes, renderRow, onVoirPlus, hoteMention, enCartes = false,
}) {
  const exact = useContext(NombresExacts)
  const Bloc = enCartes ? 'tbody' : Fragment
  const classe = (nom) => (enCartes ? { className: nom } : {})
  return sections.map((s, i) => {
    const [mot, nombre] = s.titre.split(' · ')
    const titre = (
      <tr className="lv-titre">
        {avecSelection && <td className="lv-check-col" />}
        <td colSpan={colonnes}>
          <span className={s.cle === 'autres' ? 'lv-titre-autres' : `lv-etat lv-etat-${s.cle}`}>{mot}</span>
          {exact && ' '}
          {exact && <span className="lv-titre-n">· {nombre}</span>}
          {/* Au téléphone, la page pose ici « N fiches masquées ». */}
          {i === 0 && hoteMention && <span className="lv-titre-mention" ref={hoteMention} />}
        </td>
      </tr>
    )
    const lignes = (
      <>
        {s.rendus.map(renderRow)}
        {s.caches > 0 && (
          <tr className="lv-suivantes">
            {avecSelection && <td className="lv-check-col" />}
            <td colSpan={colonnes}>
              <button type="button" className="lv-suite" onClick={() => onVoirPlus(s.cle)}>
                {exact ? libelleSuite(s.cle, s.caches) : 'Voir les suivantes'}
              </button>
            </td>
          </tr>
        )}
      </>
    )
    return (
      <Fragment key={s.cle}>
        <Bloc {...classe('lv-tete')}>{titre}</Bloc>
        <Bloc {...classe('lv-carte')}>{lignes}</Bloc>
      </Fragment>
    )
  })
}
