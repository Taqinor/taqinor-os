import { useImperativeHandle, useState } from 'react'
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
export default function Telephone({ comptage, ligne: demandee, aller, avis, poignee, onContinuer, onFinir, onScanner }) {
  const { session, lignes, article, saisir, conflit, prendre, garderLAutre, refus, droitDAppliquer } = comptage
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

  // Un autre article est lu : le nombre entré part d'abord ; sans nombre, rien ne s'écrit. `false` : on reste ici.
  useImperativeHandle(poignee, () => ({
    quitter: async (vers) => {
      if (!courante || courante.id === vers) return null
      if (valeur === '') return courante.compte ? null : { texte: `${nomDit(article(courante), courante)} : pas compté` }
      if (courante.compte && !recompte && valeur === courante.quantite_comptee) return null
      setEnvoi(true)
      aller(courante.id)
      const rendu = await saisir(courante, valeur)
      setEnvoi(false)
      if (!rendu) return false
      return { texte: `Article précédent : ${valeur}, ${rendu.enAttente ? 'gardé sur le téléphone' : 'enregistré'}`, revenir: courante.id }
    },
  }))

  if (!session) {
    return (
      <div className="st-tc">
        {comptage.erreur && <EtatEnvoi />}
        <EtatLecture chargement={comptage.chargement} erreur={comptage.erreur} relire={comptage.relire} />
      </div>
    )
  }

  const { total, comptes, ecarts } = compteurs(lignes)
  const fini = total > 0 && comptes === total
  // Qui compte sans appliquer n'a rien à « terminer » : le gérant valide, il ne reste qu'à sortir.
  const auGerant = droitDAppliquer === false
  const rang = lignes.findIndex((l) => l.id === idCourant)
  const apres = [...lignes.slice(rang + 1), ...lignes.slice(0, rang + 1)].filter((l) => l.id !== idCourant)
  const ensuite = tous ? lignes : apres.filter((l) => !l.compte)
  const suivante = apres.find((l) => !l.compte)?.id ?? null
  const attendu = courante?.compte ? courante.quantite_theorique : null
  const ecart = attendu === null || attendu === undefined || valeur === '' ? null : valeur - attendu
  const inchange = courante?.compte && valeur === courante.quantite_comptee
  const p = courante ? article(courante) : null
  const code = p ? uniteDe(p) : ''
  const unite = p ? quantite(2, code) === '2' ? 'pièces' : code : null

  const enregistrer = async (envoyer, compteIci) => {
    setEnvoi(true)
    aller(courante.id) // l'article reste à l'écran tant que la réponse n'est pas là
    const rendu = await envoyer()
    setEnvoi(false)
    if (!rendu) return
    // Un premier compte avec un écart reste à l'écran : l'attendu vient d'être montré.
    if (compteIci && ecartDe(rendu)) aller(rendu.id)
    else aller(suivante)
  }
  const garder = (n) => enregistrer(() => saisir(courante, n), !courante.compte)
  // « Garder N » : la case prend le nombre gardé, l'écart se recalcule.
  const garderLeSien = () => {
    if (conflit.ligne.id === idCourant) { setValeur(conflit.ligne.quantite_comptee); setRecompte(false) }
    garderLAutre()
  }
  // Le bouton doré et la touche « Suivant » du clavier font le même geste.
  const continuer = () => (courante.compte && inchange && !recompte ? aller(suivante) : garder(valeur))
  const recompter = () => { setValeur(''); setRecompte(true) }

  // La question se pose même quand tout est compté et qu'aucun article n'est à l'écran (refus reçu après coup).
  const question = conflit && (
    <div className="st-tc__bande" role="alert">
      <div><span>{`${conflit.ligne.compte_par ?? 'Une autre personne'} a compté ${quantite(conflit.ligne.quantite_comptee, code)} à ${heure(conflit.ligne.compte_le) ?? 'l’instant'}, vous avez saisi ${conflit.valeur}${conflit.ligne.id === idCourant ? '' : ` (${conflit.ligne.designation})`}.`}</span></div>
      <button type="button" onClick={garderLeSien}>{`Garder ${conflit.ligne.quantite_comptee}`}</button>
      <button type="button" onClick={() => (conflit.ligne.id === idCourant ? enregistrer(prendre, false) : prendre())}>{`Prendre ${conflit.valeur}`}</button>
    </div>
  )

  return (
    <div className="st-tc">
      <header className="st-tc__tete">
        <div>
          <h1>{titreComptage(session)}</h1>
          <EtatEnvoi apres={chiffresDe(comptage.lueA)} />
        </div>
        {fini && auGerant ? null : <button type="button" className="st-tc__finir" onClick={onFinir}>{fini ? 'Terminé' : 'Finir plus tard'}</button>}
      </header>
      {total > 0 && (
        <button type="button" className="st-tc__avance" aria-expanded={tous} onClick={() => setTous((v) => !v)}>
          <Segments lignes={lignes} courant={idCourant} />
          <span>{`${comptes} sur ${total} comptés${ecarts ? `, ${compte(ecarts, 'écart')}` : ''}`}</span>
        </button>
      )}
      {avis && (
        <div className="st-tc__avis" role="status">
          <span>{avis.texte}</span>
          {avis.revenir && <button type="button" className="st-bouton st-bouton--contour" onClick={() => aller(avis.revenir)}>Revenir</button>}
          {avis.chercher && (
            <>
              <button type="button" className="st-bouton st-bouton--contour" onClick={() => setTous(true)}>Chercher par le nom</button>
              <button type="button" className="st-bouton st-bouton--contour" onClick={onContinuer}>Continuer</button>
            </>
          )}
        </div>
      )}
      {courante ? (
        <section className="st-carte st-tc__carte" aria-label={`Article en cours : ${courante.designation}`}>
          <div className="st-tc__article">
            {dessin(p, courante, 80)}
            <div>
              {(codeCase(p) || courante.compte) && (
                <span className="st-tc__recompte">
                  {codeCase(p) && <b>{codeCase(p)}</b>}
                  {courante.compte && (recompte ? 'vous recomptez' : courante.enAttente ? 'gardé, à envoyer' : 'déjà compté')}
                </span>
              )}
              <h2>{nomDit(p, courante)}</h2>
            </div>
          </div>
          <p className="st-tc__question">Combien en voyez-vous ?</p>
          <Compteur className="st-tc__compteur" libelle="Quantité comptée" valeur={valeur} onChange={setValeur}
            onEntree={() => { if (valeur !== '' && !envoi) continuer() }} />
          {unite && <p className="st-tc__unite">{unite}</p>}
          {question || (ecart !== null && (
            <div className="st-tc__bande" data-juste={!ecart || undefined}>
              <div>
                <strong data-sens={ecart ? sensDe(ecart) : 'juste'}>
                  {ecart ? <><Triangle ecart={ecart} taille={13} />{motEcart(ecart, code).replace(/^il/, 'Il')}</> : "C'est le bon compte"}
                </strong>
                <span>{`Le système en attendait ${quantite(Math.max(0, attendu), code)}${codeCase(p) ? ` sur ${codeCase(p)}` : ''}${attendu < 0 ? `, il en manquait ${quantite(-attendu, code)}` : ''}.`}</span>
                {recompte && inchange && courante.compte_le && <span>{`Même nombre qu'à ${heure(courante.compte_le)}.`}</span>}
              </div>
              <button type="button" onClick={recompter}>Recompter</button>
            </div>
          ))}
          {refus && <p className="st-tc__refus" role="alert">{refus}</p>}
        </section>
      ) : (
        <section className="st-carte st-tc__carte st-tc__carte--fin">
          <p className="st-etat">{!total ? 'Aucun article sur cette feuille.' : auGerant && fini ? 'Comptage fini : le gérant valide les écarts.' : 'Tout est compté. Les écarts se valident au bureau.'}</p>
          {auGerant && fini ? <button type="button" className="st-bouton st-bouton--contour" onClick={onFinir}>Revenir à Aujourd&apos;hui</button> : null}
          {question}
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
      {ensuite.length > 0 && (
        <>
          <h2 className="st-tc__ensuite">{tous ? 'Tous les articles' : 'Ensuite'}</h2>
          <nav className="st-tc__liste" aria-label="Ensuite">
            {ensuite.map((l) => (
              <button key={l.id} type="button" onClick={() => { setTous(false); aller(l.id) }}>
                {codeCase(article(l)) && <b>{codeCase(article(l))}</b>}
                {dessin(article(l), l, 32)}
                <span>{nomDit(article(l), l)}</span>
                {l.compte && <small>{quantite(l.quantite_comptee, uniteDe(article(l)))}</small>}
              </button>
            ))}
          </nav>
        </>
      )}
      <div className="st-tc__bas">
        <button type="button" className="st-tc__scanner" onClick={onScanner}><Icone nom="scan" taille={20} />Scanner</button>
        {courante && (
          <button type="button" className="st-bouton st-bouton--or st-tc__garder" disabled={valeur === '' || envoi}
            onClick={continuer}>
            {valeur === '' ? 'Entrez un nombre' : courante.compte && inchange && !recompte ? 'Continuer' : `Garder ${quantite(valeur, code)} et continuer`}
          </button>
        )}
      </div>
    </div>
  )
}
