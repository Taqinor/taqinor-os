import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Vignette from '../../dessin/Vignette'
import { genreArticle } from '../../dessin/genreArticle'
import { heure, libre, quantite, uniteDe } from '../../commun/mots'
import Segments from './Segments'
import { Coche, Note, Stock, Triangle } from './Signes'
import { codeCase, compteurs, ecartDe, motEcart, nomRaison, personnes, sensDe, titreComptage } from './regles'

const COLONNES = [
  ['article', 'Article', (l) => l.designation ?? ''], ['case', 'Emplacement', (l, p) => codeCase(p)], ['attendu', 'Attendu', (l) => (l.compte ? l.quantite_theorique : null)],
  ['compte', 'Compté', (l) => (l.compte ? l.quantite_comptee : null)], ['ecart', 'Écart', ecartDe], ['etat', 'État', (l) => (l.compte ? 1 : 0)],
]

const sans = (objet, cle) => Object.fromEntries(Object.entries(objet).filter(([k]) => k !== String(cle)))

function Etat({ ligne, ecart }) {
  if (!ligne.compte) {
    return <span className="st-inv__ligne-etat"><span className="st-inv__cercle" aria-hidden="true" /><span className="st-inv__attente">Pas encore compté</span></span>
  }
  const quand = ligne.enAttente ? 'Gardé, à envoyer' : [ligne.compte_par, heure(ligne.compte_le)].filter(Boolean).join(', ')
  const mot = ligne.applique_le ? 'Écart appliqué' : !ecart ? 'Compté' : ligne.raison ? 'Écart expliqué' : 'Écart à expliquer'
  return (
    <>
      <span className="st-inv__ligne-etat">
        {!ecart || ligne.applique_le ? <span className="st-inv__rond" aria-hidden="true"><Coche /></span> : <Note />}
        {ecart ? <strong>{mot}</strong> : mot}
      </span>
      {quand && <span className="st-inv__quand">{quand}</span>}
    </>
  )
}

/* La feuille d'un comptage : une ligne par article, l'attendu caché tant que l'article n'est pas compté. */
export default function Feuille({ comptage, premier, ouverte = false }) {
  const { session, lignes, article, saisir, conflit, prendre, garderLAutre, refusLignes, oublierRefus } = comptage
  const [tri, setTri] = useState(null)
  const [saisie, setSaisie] = useState(ouverte)
  const [frappes, setFrappes] = useState({})
  const [recomptes, setRecomptes] = useState({})
  const fermer = (id) => { oublierRefus(id); setRecomptes((r) => sans(r, id)); setFrappes((f) => sans(f, id)) }
  // La question tranchée ferme la case et jette la frappe : sinon sa perte de focus la renverrait sans rien demander.
  const trancher = (choix) => { fermer(conflit.ligne.id); choix() }
  const { total, comptes } = compteurs(lignes)
  const qui = personnes(lignes)
  const pieces = lignes.length > 0 && lignes.every((l) => ['u', 'pce', 'unité'].includes(uniteDe(article(l))))
  const rangees = lignes.some((l) => codeCase(article(l)))
  const colonnes = rangees ? COLONNES : COLONNES.filter(([c]) => c !== 'case')
  // La feuille se suit dans l'ordre des cases quand elles sont servies.
  const triPar = tri ?? (rangees ? 'case' : null)
  const triees = useMemo(() => {
    if (!triPar) return lignes
    const lire = COLONNES.find(([c]) => c === triPar)[2]
    return [...lignes].sort((a, b) => {
      const [x, y] = [lire(a, article(a)), lire(b, article(b))]
      if (x === null || y === null) return (x === null) - (y === null)
      return typeof x === 'string' ? x.localeCompare(y, 'fr') : x - y
    })
  }, [lignes, triPar, article])

  // Les règles de `Compteur` : des chiffres seulement ; « 12,5 » reste affiché, se dit refusé et ne part pas.
  const refusee = (texte) => !/^\d*$/.test((texte ?? '').trim())
  const garder = async (ligne, champ) => {
    const texte = (frappes[ligne.id] ?? '').trim()
    if (refusee(texte)) return
    if (texte === '') return fermer(ligne.id)
    const suivante = champ?.closest('li')?.parentElement
    const rendu = await saisir(ligne, Number(texte))
    if (!rendu) return
    fermer(ligne.id)
    suivante?.querySelector('input')?.focus()
  }
  const recompter = (l) => setRecomptes((r) => ({ ...r, [l.id]: true }))
  const saisissable = (l) => !l.applique_le && session.statut !== 'termine'

  return (
    <section className="st-carte st-inv__feuille" data-cases={rangees || undefined} aria-label={`Comptage : ${titreComptage(session)}`}>
      <div className="st-inv__tete">
        <h1>{titreComptage(session)}</h1>
        {total > 0 && <Segments lignes={lignes} />}
        {total > 0 && <div className="st-inv__avance">
          <strong>{`${comptes} sur ${total} comptés`}</strong>
          {(qui.length > 0 || pieces) && <span>{[qui.length ? `par ${qui.join(' et ')}` : null, pieces ? 'en pièces' : null].filter(Boolean).join(', ')}</span>}
          {premier && <Link className="st-bouton st-bouton--lien" to="/stock/demarrage">Démarrage guidé</Link>}
        </div>}
        {comptes < total && session.statut !== 'termine' && (
          <button type="button" className="st-inv__compter" aria-pressed={saisie} onClick={() => setSaisie((v) => !v)}>
            {saisie ? 'Fermer la saisie' : total - comptes === 1 ? 'Compter le dernier ici' : `Compter les ${total - comptes} restants ici`}
          </button>
        )}
      </div>
      {conflit && (
        <p className="st-inv__conflit" role="alert">
          {`${conflit.ligne.compte_par ?? 'Une autre personne'} a compté ${conflit.ligne.quantite_comptee} à ${heure(conflit.ligne.compte_le) ?? 'l’instant'}, vous avez saisi ${conflit.valeur} (${conflit.ligne.designation}).`}
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => trancher(garderLAutre)}>{`Garder ${conflit.ligne.quantite_comptee}`}</button>
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => trancher(prendre)}>{`Prendre ${conflit.valeur}`}</button>
        </p>
      )}
      {Object.entries(refusLignes).filter(([, r]) => r.sur === 'nombre').map(([id, r]) => (
        <p key={id} className="st-inv__conflit" role="alert">{`Non enregistré : ${r.designation}, vous avez saisi ${r.saisi}. ${r.texte}`}</p>
      ))}
      {total > 0 && <div className="st-inv__colonnes">
        {colonnes.map(([cle, libelle]) => (
          <button key={cle} type="button" data-colonne={cle} aria-label={`Trier par ${libelle}`} aria-pressed={triPar === cle} onClick={() => setTri(cle)}>
            {libelle}
            {triPar === cle && <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1l4 6H1z" fill="currentColor" /></svg>}
          </button>
        ))}
      </div>}
      {lignes.length === 0 ? <p className="st-etat">Aucun article sur cette feuille.</p> : (
        <ul className="st-inv__lignes">
          {triees.map((l) => {
            const ecart = ecartDe(l)
            const p = article(l)
            const raison = ecart ? nomRaison(sensDe(ecart), l.raison) : null
            const unite = uniteDe(p)
            const nonEnregistre = refusLignes[l.id]?.sur === 'nombre' && frappes[l.id] !== undefined
            const enCase = recomptes[l.id] || (!l.compte && saisie) || nonEnregistre
            const refus = refusee(frappes[l.id])
            return (
              <li key={l.id} data-ecart={ecart ? true : undefined} data-vide={!l.compte || undefined}>
                <Link to={`/stock/produits/${l.produit}`} className="st-inv__article">
                  <Vignette produit={p} genre={genreArticle(p ?? { nom: l.designation })} taille={40} />
                  <span>{l.designation}</span>
                </Link>
                {rangees && <span className="st-inv__case">{codeCase(p)}</span>}
                {enCase ? (
                  <span className="st-inv__saisie">
                    <input type="text" inputMode="numeric" aria-label={`Quantité comptée : ${l.designation}`} value={frappes[l.id] ?? ''}
                      autoFocus={recomptes[l.id]} aria-invalid={refus}
                      onChange={(e) => setFrappes((f) => ({ ...f, [l.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') garder(l, e.currentTarget); if (e.key === 'Escape') fermer(l.id) }}
                      onBlur={() => { if (conflit?.ligne.id !== l.id) garder(l) }} />
                    {refus ? <span className="st-inv__motif" role="alert">Un nombre entier seulement</span>
                      : nonEnregistre ? <span className="st-inv__motif">Non enregistré</span> : <span>Entrée pour garder</span>}
                  </span>
                ) : l.compte ? (
                  <>
                    <span className="st-inv__attendu"><Stock {...libre(l.quantite_theorique)} unite={unite} /></span>
                    {saisissable(l) ? (
                      <button type="button" className="st-inv__compte" aria-label={`Recompter : ${l.designation}, ${quantite(l.quantite_comptee, unite)}`} onClick={() => recompter(l)}>
                        {quantite(l.quantite_comptee, unite)}
                      </button>
                    ) : <span className="st-inv__compte">{quantite(l.quantite_comptee, unite)}</span>}
                    <span className="st-inv__ecart">
                      <span className="st-inv__mot">
                        {ecart ? <><Triangle ecart={ecart} /><strong data-sens={sensDe(ecart)}>{motEcart(ecart, unite)}</strong></>
                          : <span className="st-inv__aucun">{ecart === null ? 'à calculer' : 'aucun'}</span>}
                      </span>
                      {raison && <span className="st-inv__raison">{raison}</span>}
                      {ecart === null && <span className="st-inv__raison">au retour du réseau</span>}
                      {ecart === 0 && l.quantite_comptee === 0 && <span className="st-inv__raison">étagère vide</span>}
                    </span>
                  </>
                ) : <span className="st-inv__cache">Attendu montré après le comptage</span>}
                <span className="st-inv__etat"><Etat ligne={l} ecart={ecart} /></span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
