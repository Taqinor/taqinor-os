// L5 H1 — la bande « À traiter » de l'accueil : une ligne par famille qui
// attend CE compte, son nombre, et le toucher qui ouvre exactement cette liste.
// Les mots viennent de `cle` ; `precision` est la phrase du serveur, telle quelle.
// Des `div`, pas une liste : les `listitem` de l'accueil sont les applications.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { Button } from '../../ui/Button'

const VISIBLES_AU_TELEPHONE = 4

const plur = (n, un, plusieurs) => (n > 1 ? plusieurs : un)
const enRetard = <span className="home-menu-bande-retard">en retard</span>
const deLEquipe = (l) => (l.equipe ? ' de l’équipe' : '')
const dontRetard = (l) => (l.en_retard > 0
  ? <>{`, dont ${l.en_retard} `}{enRetard}</> : null)

const FAMILLES = {
  approbations: {
    nom: 'Approbations',
    action: 'Décider',
    mots: (l) => <>à approuver{dontRetard(l)}</>,
  },
  relances_retard: {
    nom: 'Relances en retard',
    action: 'Commencer',
    mots: (l) => <>{`${plur(l.n, 'relance', 'relances')}${deLEquipe(l)} `}{enRetard}</>,
  },
  relances_jour: {
    nom: 'Relances du jour',
    action: 'Commencer',
    mots: (l) => `${plur(l.n, 'relance', 'relances')}${deLEquipe(l)} aujourd’hui`,
  },
  visites: {
    nom: 'Visites',
    action: 'Voir ma journée',
    mots: (l) => (l.en_retard > 0
      ? <>{plur(l.n, 'visite', 'visites')}{dontRetard(l)}</>
      : `${plur(l.n, 'visite', 'visites')} aujourd’hui`),
  },
  taches: {
    nom: 'Tâches',
    action: 'Commencer',
    mots: (l) => (l.en_retard > 0
      ? <>{plur(l.n, 'tâche', 'tâches')}{dontRetard(l)}</>
      : `${plur(l.n, 'tâche', 'tâches')} pour aujourd’hui`),
  },
}

function Panne({ titre, detail, enCours, onReessayer }) {
  return (
    <div className="home-menu-bande-ligne">
      <TriangleAlert size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className="home-menu-bande-texte" role="status">
        <span className="home-menu-bande-quoi">{titre}</span>
        {detail && <span className="home-menu-bande-detail">{detail}</span>}
      </span>
      {onReessayer && (
        <Button type="button" variant="outline" className="min-h-11" disabled={enCours} onClick={onReessayer}>
          Réessayer
        </Button>
      )}
    </div>
  )
}

export default function BandeATraiter({
  etat, lignes, nonCharge, tactile, sansBoutonPlein, onReessayer, onMasquer,
}) {
  const [toutVoir, setToutVoir] = useState(false)
  // Rien la première seconde.
  if (etat === 'attente') return null

  const aucune = lignes.length === 0 && nonCharge.length === 0
  const enPanne = aucune && (etat === 'panne' || etat === 'relance')
  const enCours = etat === 'relance'
  const total = lignes.length + nonCharge.length
  const plafond = tactile && !toutVoir ? VISIBLES_AU_TELEPHONE : total

  return (
    <section className="home-menu-bande" data-testid="bande-a-traiter" aria-labelledby="a-traiter">
      <div className="home-menu-bande-tete">
        <h3 id="a-traiter" className="home-menu-bande-titre">À traiter</h3>
        <Button type="button" variant="ghost" className="home-menu-bande-masquer" onClick={onMasquer}>
          Masquer
        </Button>
      </div>

      {etat === 'lente' && (
        <p role="status" className="home-menu-bande-ligne">À traiter : chargement…</p>
      )}
      {enPanne && (
        <Panne titre="À traiter : non chargé" enCours={enCours} onReessayer={onReessayer} />
      )}
      {etat === 'lue' && aucune && (
        <p className="home-menu-bande-ligne">Rien ne vous attend.</p>
      )}

      {lignes.slice(0, plafond).map((l, rang) => {
        const famille = FAMILLES[l.cle]
        const bouton = rang === 0 && !sansBoutonPlein && l.lien
        const contenu = (
          <>
            <span className="home-menu-bande-nombre">{l.n}</span>
            <span className="home-menu-bande-texte">
              <span className="home-menu-bande-quoi">{famille.mots(l)}</span>
              {l.precision && <span className="home-menu-bande-detail">{l.precision}</span>}
            </span>
          </>
        )
        return (
          <div key={l.cle} className="home-menu-bande-ligne" data-cle={l.cle}>
            {l.lien
              ? (
                <Link to={l.lien} className="home-menu-bande-ouvre">
                  {contenu}
                  {!bouton && <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />}
                </Link>
              )
              : <div className="home-menu-bande-ouvre">{contenu}</div>}
            {bouton && (
              <Button asChild className="home-menu-bande-action">
                <Link to={l.lien}>{famille.action}</Link>
              </Button>
            )}
          </div>
        )
      })}

      {nonCharge.slice(0, Math.max(0, plafond - lignes.length)).map((cle, rang) => (
        <Panne
          key={cle}
          titre={`${FAMILLES[cle].nom} : non chargé`}
          detail={lignes.length > 0 ? 'Le reste est à jour' : null}
          enCours={enCours}
          onReessayer={rang === 0 ? onReessayer : null}
        />
      ))}

      {total > plafond && (
        <Button type="button" variant="ghost" className="home-menu-bande-tout" onClick={() => setToutVoir(true)}>
          {`Voir tout (${total})`}
        </Button>
      )}
    </section>
  )
}
