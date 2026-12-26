import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { lieu, quantite } from '../../commun/mots'
import Recherche from './Recherche'
import Pannes from '../aujourdhui/Pannes'
import { AU_MAGASIN } from '../aujourdhui/textes'
import { comptageEnCours, lignesDuJour } from './lignes'
import { nombre } from './phrases'

const VISIBLES = 5

function Tuile({ to, icone, titre, children }) {
  return (
    <Link className="st-at-tuile" to={to}>
      <span className="st-at-tuile__icone"><Icone nom={icone} taille={21} trait={2} /></span>
      <span className="st-at-tuile__textes"><strong>{titre}</strong>{children}</span>
    </Link>
  )
}

function Ligne({ ligne }) {
  const contenu = (
    <>
      {ligne.camion
        ? <span className="st-at-ligne__icone"><Icone nom="camion" taille={22} trait={1.8} /></span>
        : <Vignette genre={ligne.genre ?? 'boite'} taille={40} />}
      <span className="st-at-ligne__textes">
        <strong>{ligne.titre}</strong>
        {ligne.alerte ? (
          <span>
            <b className="st-at-alerte">{ligne.sansIcone ? null : <Icone nom="alerte" taille={15} trait={2.2} />}{ligne.alerte}</b>
            {ligne.complement ? ` ${ligne.complement}` : null}
            {ligne.suite ? <><br />{ligne.suite}</> : null}
          </span>
        ) : <span>{ligne.phrase}</span>}
      </span>
      {ligne.to ? <Icone nom="droite" taille={15} trait={2.2} /> : null}
    </>
  )
  return (
    <li>
      {ligne.to
        ? <Link className="st-at-ligne" to={ligne.to}>{contenu}</Link>
        : <div className="st-at-ligne">{contenu}</div>}
    </li>
  )
}

/* Le magasinier : quatre gestes, puis « À faire, par urgence » et un seul bouton doré. */
export default function Magasin({ donnees, relire }) {
  const [tout, setTout] = useState(false)
  const { droits } = donnees
  // Le nom tel que le serveur l'écrit dans `commence_par`.
  const moi = useSelector((s) => [s.auth.user?.first_name, s.auth.user?.last_name].filter(Boolean).join(' ').trim() || s.auth.user?.email)
  const lignes = lignesDuJour(donnees, moi)
  const enPanne = AU_MAGASIN.some((s) => donnees.sections_en_erreur?.includes(s))
  const comptage = comptageEnCours(donnees)
  const or = lignes.find((l) => l.or)
  const cachees = tout ? 0 : Math.max(0, lignes.length - VISIBLES)
  return (
    <>
      <Recherche invite="Article ou numéro de série" />
      <nav className="st-at-tuiles" aria-label="Gestes">
        {droits.charger ? <Tuile to="/stock/charger" icone="camion" titre="Charger"><small>pose ou réserve</small></Tuile> : null}
        {droits.recevoir ? <Tuile to="/stock/recevoir" icone="telecharger" titre="Recevoir"><small>livraison</small></Tuile> : null}
        {droits.charger ? <Tuile to="/stock/rendre" icone="depot" titre="Rendre"><small>bon ou abîmé</small></Tuile> : null}
        {droits.compter ? (
          <Tuile to="/stock/inventaire" icone="liste" titre="Compter">
            {comptage ? (
              <span className="st-at-avance">
                <small>{`${comptage.lieu && lieu(comptage.lieu) !== 'Dépôt' ? `${lieu(comptage.lieu)} : ` : ''}${quantite(comptage.comptes)} sur ${quantite(comptage.total)}`}</small>
                <span className="st-at-barre" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (nombre(comptage.comptes) / nombre(comptage.total)) * 100)}%` }} />
                </span>
              </span>
            ) : <small>un lieu</small>}
          </Tuile>
        ) : null}
      </nav>
      {lignes.length || enPanne ? (
        <section className="st-at-faire" aria-labelledby="st-at-faire">
          <h2 id="st-at-faire">À faire, par urgence</h2>
          <Pannes donnees={donnees} parmi={AU_MAGASIN} relire={relire} />
          {lignes.length ? (
            <div className="st-at-liste">
              <ul>{lignes.slice(0, lignes.length - cachees).map((l) => <Ligne key={l.cle} ligne={l} />)}</ul>
              {cachees ? (
                <button type="button" className="st-at-voir" onClick={() => setTout(true)}>
                  {cachees === 1 ? "Voir l'autre" : `Voir les ${quantite(cachees)} autres`}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : donnees.sections_en_erreur?.length ? null : <p className="st-etat">Rien de prévu aujourd&apos;hui.</p>}
      {or ? <Link className="st-bouton st-bouton--or st-at-or" to={or.to}>{or.or}</Link> : null}
    </>
  )
}
