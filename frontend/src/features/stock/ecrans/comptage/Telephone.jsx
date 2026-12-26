import { useState } from 'react'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { genreArticle } from '../../dessin/genreArticle'
import { Compteur, EtatEnvoi, EtatLecture } from '../../commun/Pieces'
import { chiffresDe, compte, heure, quantite, uniteDe } from '../../commun/mots'
import Segments from './Segments'
import { Triangle } from './Signes'
import { codeCase, compteurs, ecartDe, nomDit, motEcart, sensDe, titreComptage } from './regles'

const dessin = (article, ligne, taille) => <Vignette produit={article} genre={genreArticle(article ?? { nom: ligne.designation })} taille={taille} />

/* Un article à la fois : le nombre vu, puis l'attendu. Ce qui n'est pas gardé ne change pas. */
export default function Telephone({ comptage, ligne: demandee, aller, avis, onFinir, onScanner }) {
  const { session, lignes, article, saisir, conflit, garderLAutre, refus } = comptage
  const courante = lignes.find((l) => l.id === demandee) ?? lignes.find((l) => !l.compte) ?? null
  const [valeur, setValeur] = useState('')
  const [recompte, setRecompte] = useState(false)
  const [tous, setTous] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const idCourant = courante?.id
  const enregistre = courante?.compte ? courante.quantite_comptee : ''
  // La case se remplit à l'ouverture d'un article, pas à chaque relecture.
  const [pour, setPour] = useState(null)
  if (idCourant !== undefined && pour !== idCourant) { setPour(idCourant); setValeur(enregistre); setRecompte(false) }

  if (!session) {
    return (
      <div className="st-tc">
        <EtatLecture chargement={comptage.chargement} erreur={comptage.erreur} relire={comptage.relire} />
      </div>
    )
  }

  const { total, comptes, ecarts } = compteurs(lignes)
  const rang = lignes.findIndex((l) => l.id === idCourant)
  const apres = [...lignes.slice(rang + 1), ...lignes.slice(0, rang + 1)].filter((l) => l.id !== idCourant)
  const ensuite = tous ? lignes : apres.filter((l) => !l.compte)
  const suivante = apres.find((l) => !l.compte)?.id ?? null
  const attendu = courante?.compte ? courante.quantite_theorique : null
  const ecart = attendu === null || attendu === undefined || valeur === '' ? null : valeur - attendu
  const inchange = courante?.compte && valeur === courante.quantite_comptee
  const p = courante ? article(courante) : null
  const unite = p ? quantite(2, uniteDe(p)) === '2' ? 'pièces' : uniteDe(p) : null

  const garder = async (n, options) => {
    setEnvoi(true)
    const rendu = await saisir(courante, n, options)
    setEnvoi(false)
    if (!rendu) return
    // Un premier compte avec un écart reste à l'écran : l'attendu vient d'être montré.
    if (!courante.compte && ecartDe(rendu)) aller(rendu.id)
    else aller(suivante)
  }
  const recompter = () => { setValeur(''); setRecompte(true) }

  return (
    <div className="st-tc">
      <header className="st-tc__tete">
        <div>
          <h1>{titreComptage(session)}</h1>
          <EtatEnvoi apres={chiffresDe(comptage.lueA)} />
        </div>
        <button type="button" className="st-tc__finir" onClick={onFinir}>Finir plus tard</button>
      </header>
      <button type="button" className="st-tc__avance" aria-expanded={tous} onClick={() => setTous((v) => !v)}>
        <Segments lignes={lignes} courant={idCourant} />
        <span>{`${comptes} sur ${total} comptés${ecarts ? `, ${compte(ecarts, 'écart')}` : ''}`}</span>
      </button>
      {courante ? (
        <section className="st-carte st-tc__carte" aria-label={`Article en cours : ${courante.designation}`}>
          <div className="st-tc__article">
            {dessin(p, courante, 80)}
            <div>
              {(codeCase(p) || courante.compte) && (
                <span className="st-tc__recompte">
                  {codeCase(p) && <b>{codeCase(p)}</b>}
                  {courante.compte && (recompte ? 'vous recomptez' : 'déjà compté')}
                </span>
              )}
              <h2>{nomDit(p, courante)}</h2>
            </div>
          </div>
          <p className="st-tc__question">Combien en voyez-vous ?</p>
          <Compteur className="st-tc__compteur" libelle="Quantité comptée" valeur={valeur} onChange={setValeur} />
          {unite && <p className="st-tc__unite">{unite}</p>}
          {conflit ? (
            <div className="st-tc__bande" role="alert">
              <div><span>{`${conflit.ligne.compte_par ?? 'Une autre personne'} a compté ${conflit.ligne.quantite_comptee} à ${heure(conflit.ligne.compte_le) ?? 'l’instant'}, vous avez saisi ${conflit.valeur}.`}</span></div>
              <button type="button" onClick={garderLAutre}>{`Garder ${conflit.ligne.quantite_comptee}`}</button>
              <button type="button" onClick={() => garder(conflit.valeur, { forcer: true })}>{`Prendre ${conflit.valeur}`}</button>
            </div>
          ) : ecart !== null && (
            <div className="st-tc__bande" data-juste={!ecart || undefined}>
              <div>
                <strong data-sens={ecart ? sensDe(ecart) : 'juste'}>
                  {ecart ? <><Triangle ecart={ecart} taille={13} />{motEcart(ecart).replace(/^il/, 'Il')}</> : 'Le nombre tombe juste'}
                </strong>
                <span>{`Le système en attendait ${attendu}${codeCase(p) ? ` sur ${codeCase(p)}` : ''}.`}</span>
                {recompte && inchange && courante.compte_le && <span>{`Même nombre qu'à ${heure(courante.compte_le)}.`}</span>}
              </div>
              <button type="button" onClick={recompter}>Recompter</button>
            </div>
          )}
          {refus && <p className="st-tc__refus" role="alert">{refus}</p>}
        </section>
      ) : (
        <section className="st-carte st-tc__carte st-tc__carte--fin">
          <p className="st-etat">{total ? 'Tout est compté. Les écarts se valident au bureau.' : 'Aucun article sur cette feuille.'}</p>
        </section>
      )}
      {courante && (
        <>
          <div className="st-tc__autres">
            <button type="button" disabled={envoi} onClick={() => garder(0)}>Étagère vide : 0</button>
            <button type="button" disabled={!suivante} onClick={() => aller(suivante)}>Passer, pas compté</button>
          </div>
          <p className="st-tc__legende">{"Ce qui n'est pas compté ne change pas."}</p>
        </>
      )}
      {avis && <p className="st-tc__refus" role="status">{avis}</p>}
      {ensuite.length > 0 && (
        <>
          <h2 className="st-tc__ensuite">{tous ? 'Tous les articles' : 'Ensuite'}</h2>
          <nav className="st-tc__liste" aria-label="Ensuite">
            {ensuite.map((l) => (
              <button key={l.id} type="button" onClick={() => { setTous(false); aller(l.id) }}>
                {codeCase(article(l)) && <b>{codeCase(article(l))}</b>}
                {dessin(article(l), l, 32)}
                <span>{nomDit(article(l), l)}</span>
                {l.compte && <small>{quantite(l.quantite_comptee)}</small>}
              </button>
            ))}
          </nav>
        </>
      )}
      <div className="st-tc__bas">
        <button type="button" className="st-tc__scanner" onClick={onScanner}><Icone nom="scan" taille={20} />Scanner</button>
        <button type="button" className="st-bouton st-bouton--or st-tc__garder" disabled={!courante || valeur === '' || envoi}
          onClick={() => (courante.compte && inchange && !recompte ? aller(suivante) : garder(valeur))}>
          {!courante || valeur === '' ? 'Entrez un nombre' : courante.compte && inchange && !recompte ? 'Continuer' : `Garder ${valeur} et continuer`}
        </button>
      </div>
    </div>
  )
}
