import { ChampDecimal } from './CarteMesure'
import { OBSTACLES_MAX, OBSTACLE_VIDE, TYPES_OBSTACLE } from './corpsReleve'

/* Lot 69 — la carte « Obstacles » du relevé (cheminée, lanterneau, antenne, climatiseur, autre) : des cotes tapées à la
   française, les distances mesurées depuis le bord gauche et le bord bas du toit. Seuls le type, la largeur et la
   longueur sont obligatoires. Rien n'est posé sur le dessin ici. */

const COTES = [
  ['largeur_m', 'Largeur'],
  ['longueur_m', 'Longueur'],
  ['hauteur_m', 'Hauteur (facultative)'],
  ['distance_gauche_m', 'Du bord gauche (facultative)'],
  ['distance_bas_m', 'Du bord bas (facultative)'],
]

export default function CarteObstacles({ obstacles = [], onChange, erreurs = {} }) {
  const erreur = (rang, champ) => {
    const texte = erreurs[`obstacles[${rang}].${champ}`]
    return texte
      ? <p role="alert" className="cal-tel-erreur" data-testid={`releve-obstacle-${rang}-${champ}-erreur`}>{texte}</p>
      : null
  }
  const poser = (rang, champ, valeur) => onChange(obstacles.map((o, i) => (i === rang ? { ...o, [champ]: valeur } : o)))
  return (
    <div className="cal-tel-obstacles" data-testid="releve-obstacles">
      <h3 className="cal-tel-libelle">Obstacles</h3>
      {obstacles.map((o, rang) => (
        <fieldset className="cal-tel-obstacle" key={rang}>
          <legend>Obstacle {rang + 1}</legend>
          <div className="cal-tel-champ">
            <label htmlFor={`releve-obstacle-${rang}-type`} className="cal-tel-libelle">Type</label>
            <div className="cal-tel-saisie">
              <select id={`releve-obstacle-${rang}-type`} data-testid={`releve-obstacle-${rang}-type`} value={o.type}
                onChange={(e) => poser(rang, 'type', e.target.value)}>
                <option value="">Choisir…</option>
                {TYPES_OBSTACLE.map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
              </select>
            </div>
            {erreur(rang, 'type')}
          </div>
          <div className="cal-tel-deux">
            {COTES.map(([champ, libelle]) => (
              <div key={champ}>
                <ChampDecimal id={`releve-obstacle-${rang}-${champ}`} testId={`releve-obstacle-${rang}-${champ}`}
                  libelle={libelle} unite="m" valeur={o[champ]} onChange={(v) => poser(rang, champ, v)} />
                {erreur(rang, champ)}
              </div>
            ))}
          </div>
          <div className="cal-tel-champ">
            <label htmlFor={`releve-obstacle-${rang}-note`} className="cal-tel-libelle">Note courte</label>
            <div className="cal-tel-saisie">
              <input id={`releve-obstacle-${rang}-note`} data-testid={`releve-obstacle-${rang}-note`} type="text"
                maxLength={200} value={o.note} onChange={(e) => poser(rang, 'note', e.target.value)} />
            </div>
            {erreur(rang, 'note')}
          </div>
          <button type="button" className="cal-tel-bouton" data-testid={`releve-obstacle-${rang}-retirer`}
            onClick={() => onChange(obstacles.filter((_, i) => i !== rang))}>
            Retirer l’obstacle {rang + 1}
          </button>
        </fieldset>
      ))}
      {erreurs.obstacles && <p role="alert" className="cal-tel-erreur">{erreurs.obstacles}</p>}
      <button type="button" className="cal-tel-bouton" id="releve-obstacle-ajouter" data-testid="releve-obstacle-ajouter"
        disabled={obstacles.length >= OBSTACLES_MAX} onClick={() => onChange([...obstacles, OBSTACLE_VIDE()])}>
        Ajouter un obstacle
      </button>
      {obstacles.length >= OBSTACLES_MAX && <p className="cal-tel-aide">{OBSTACLES_MAX} obstacles au plus par relevé.</p>}
    </div>
  )
}
