import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Vignette from '../../dessin/Vignette'
import { genreArticle } from '../../dessin/genreArticle'
import { useIsAdmin } from '../../../../hooks/useHasPermission'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { compte, enClair, heure, libre, majuscule, quantite, uniteDe } from '../../commun/mots'
import { Coche, Stock, Triangle } from './Signes'
import { aAppliquer, codeCase, ecartDe, enPhrase, nomDit, jourCourt, motEcart, personnes, RAISONS, sensDe, signe, stockDit } from './regles'

const GENRES = { sortie: 'Sortie', entree: 'Entrée', reception: 'Entrée', chargement: 'Chargement', retour: 'Retour', ajustement: 'Correction', transfert: 'Déplacement' }

/* Les trois derniers gestes sur l'article (journal) ; « reste » = le solde du lieu compté, s'il est servi. */
function Mouvements({ produit, lieuId }) {
  const lire = useCallback(() => lectures.journal({ produit }), [produit])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  if (chargement && !donnees) return null
  if (erreur) return <button type="button" className="st-bouton st-bouton--lien" onClick={relire}>Mouvements non lus. Réessayer</button>
  const tous = donnees?.results ?? []
  const gardes = tous.filter((g) => !g.annulee_par && !g.annule_ligne).slice(0, 3)
  if (!gardes.length) return null
  const lignes = gardes.map((g) => {
    const a = g.articles?.find((x) => x.produit_id === produit) ?? {}
    const solde = a.soldes?.find((s) => s.emplacement_id === lieuId)?.quantite
    // Le lieu est à 0 mais le stock total servi est négatif : le manque se dit, sinon deux sorties « restent » 0.
    const { disponible, manque } = libre(solde)
    return { g, a, solde, reste: disponible, manque: manque || (disponible === 0 ? libre(a.en_tout).manque : 0) }
  })
  const avecReste = lignes.some((l) => l.solde !== undefined)
  return (
    <>
      <p className="st-inv__titre-mvt">
        <strong>{`${gardes.length > 1 ? `Ses ${compte(gardes.length, 'dernier', 'derniers')} mouvements` : 'Son dernier mouvement'}${tous.some((g) => g.annulee_par || g.annule_ligne) ? ', hors annulés' : ''}`}</strong>
        {avecReste && <span>reste</span>}
      </p>
      <table className="st-inv__mvt" data-manque={lignes.some((l) => l.manque) || undefined}>
        <colgroup><col className="st-inv__mvt-quand" /><col /><col className="st-inv__mvt-qte" /><col className="st-inv__mvt-reste" /></colgroup>
        <tbody>
          {lignes.map(({ g, a, reste, manque }) => (
            <tr key={g.cle}>
              <td>{[jourCourt(g.date), heure(g.date)].filter(Boolean).join(', ')}</td>
              <td>{[GENRES[g.genre] ?? majuscule(g.genre), g.installation?.nom || enClair(g.note)].filter(Boolean).join(', ')}</td>
              <td>{g.deplace || a.quantite === undefined ? a.quantite : signe(a.quantite)}</td>
              <td><Stock disponible={reste} manque={manque} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function Ecart({ ligne, article, lieuId, onRaison, refus }) {
  const ecart = ecartDe(ligne)
  const sens = sensDe(ecart)
  const unite = uniteDe(article)
  const choix = RAISONS[sens]
  const rangees = sens === 'manque' ? [choix.slice(0, 3), choix.slice(3)] : [choix.slice(0, 2), choix.slice(2)]
  const enManque = libre(ligne.quantite_theorique).manque > 0
  return (
    <article className="st-inv__carte">
      <div className="st-inv__carte-tete" data-manque={enManque || undefined}>
        <Vignette produit={article} genre={genreArticle(article ?? { nom: ligne.designation })} taille={36} />
        <div>
          <strong>{ligne.designation}</strong>
          <span>{majuscule([codeCase(article), `attendu ${stockDit(ligne.quantite_theorique, unite)}`, `compté ${quantite(ligne.quantite_comptee, unite)}`].filter(Boolean).join(', '))}</span>
        </div>
        <span className="st-inv__mot"><Triangle ecart={ecart} /><strong data-sens={sens}>{motEcart(ecart, unite)}</strong></span>
      </div>
      <div className="st-inv__raisons" role="radiogroup" aria-label={`Raison de l'écart : ${ligne.designation}`}>
        {rangees.map((r, i) => (
          <div key={r[0][0]} data-large={(sens === 'manque' && i === 0) || undefined}>
            {r.map(([code, mot]) => (
              <button key={code} type="button" role="radio" aria-checked={ligne.raison === code} onClick={() => onRaison(ligne, code)}>
                {ligne.raison === code && <Coche taille={14} trait={3.2} />}{mot}
              </button>
            ))}
          </div>
        ))}
      </div>
      {refus && <p className="st-inv__refus" role="alert">{refus}</p>}
      <Mouvements produit={ligne.produit} lieuId={lieuId} />
    </article>
  )
}

/* La colonne des écarts : une raison par écart, puis « Appliquer » pour qui en a le droit. */
export default function Ecarts({ comptage }) {
  const { session, lignes, article, choisirRaison, appliquer, terminer, refusLignes, refusGeste, relire, droitDAppliquer } = comptage
  const admin = useIsAdmin()
  const peutAppliquer = droitDAppliquer ?? admin
  const [envoi, setEnvoi] = useState(false)
  const [fait, setFait] = useState(null)
  const [confirme, setConfirme] = useState(false)
  const [echec, setEchec] = useState(false)
  // Les manques d'abord : c'est ce qui coûte.
  const ecarts = aAppliquer(lignes).sort((a, b) => ecartDe(a) - ecartDe(b))
  const corrigees = lignes.filter((l) => ecartDe(l) && l.applique_le).length
  const sansRaison = ecarts.filter((l) => !l.raison).length
  const expliques = ecarts.length - sansRaison
  const inconnus = lignes.filter((l) => l.compte && ecartDe(l) === null).length
  const restants = lignes.filter((l) => !l.compte).length
  const qui = personnes(lignes.filter((l) => l.compte))

  const valider = async () => {
    setEnvoi(true)
    const reussi = await appliquer(ecarts.map((l) => l.id))
    if (reussi) setFait(ecarts.length)
    setEchec(!reussi)
    setEnvoi(false)
  }

  /* Terminer ferme la feuille, et le serveur corrige alors tout écart pas encore appliqué : jamais sans le
     nommer d'abord. Rien n'est proposé tant qu'un article n'est pas compté ou qu'un nombre attend le réseau. */
  const fini = session.statut === 'termine'
  const enAttente = lignes.some((l) => l.enAttente)
  const pret = !fini && lignes.length > 0 && restants === 0 && inconnus === 0 && !enAttente && sansRaison === 0
  let manque = null
  if (peutAppliquer && !fini && lignes.length) {
    if (restants > 0) manque = ecarts.length ? null : `Pour terminer le comptage, comptez ${restants === 1 ? "l'article restant" : `les ${restants} articles restants`}.`
    else if (inconnus > 0 || enAttente) manque = 'Pour terminer le comptage, attendez que les nombres soient envoyés.'
    else if (sansRaison > 0) manque = `Pour terminer le comptage, choisissez ${sansRaison === 1 ? 'la raison qui manque' : `les ${sansRaison} raisons qui manquent`}.`
  }
  const nommes = ecarts.map((l, i) => `${enPhrase(nomDit(article(l), l), i)} ${signe(ecartDe(l), uniteDe(article(l)))}`).join(', ')
  const corriges = ecarts.length === 1 ? '1 écart sera corrigé' : `${ecarts.length} écarts seront corrigés`
  const clore = async () => {
    setEnvoi(true)
    await terminer()
    setConfirme(false)
    setEnvoi(false)
  }

  let titre = inconnus ? 'Écarts au retour du réseau' : corrigees ? compte(corrigees, 'écart corrigé', 'écarts corrigés')
    : lignes.length && !restants ? 'Tout tombe juste' : 'Aucun écart'
  if (ecarts.length) {
    titre = sansRaison ? `${compte(ecarts.length, 'écart')} à expliquer`
      : `${compte(ecarts.length, 'écart')}, ${compte(expliques, 'raison choisie', 'raisons choisies')}`
  }
  const sousTitre = [qui.length ? `Compté par ${qui.join(' et ')}` : null, peutAppliquer && ecarts.length ? 'à valider par vous' : null].filter(Boolean).join(', ')

  // Pendant la confirmation, elle seule reste : un bouton doré, la liste des écarts une fois.
  const confirmant = pret && peutAppliquer && confirme && ecarts.length > 0

  // Plus rien à appliquer parce que c'est fait (ailleurs, ou avant) : le serveur sert l'heure, pas la personne.
  const applique = lignes.map((l) => l.applique_le).filter(Boolean).sort().at(-1)
  const dejaApplique = !fini && !fait && !ecarts.length && corrigees > 0 && peutAppliquer
    ? ['Déjà appliqué', applique.slice(0, 10) === todayLocalIso() ? null : `le ${jourCourt(applique)}`, `à ${heure(applique)}`].filter(Boolean).join(' ')
    : null

  // Une feuille sans article n'a pas d'écart à dire.
  if (!lignes.length) return null

  return (
    <aside className="st-carte st-inv__ecarts" aria-label="Les écarts">
      <div className="st-inv__ecarts-tete">
        <h2>{titre}</h2>
        {sousTitre && <span>{sousTitre}</span>}
      </div>
      {ecarts.map((l) => (
        <Ecart key={l.id} ligne={l} article={article(l)} lieuId={session.emplacement} onRaison={choisirRaison}
          refus={refusLignes[l.id]?.sur === 'raison' ? refusLignes[l.id].texte : null} />
      ))}
      {fait && !ecarts.length && (
        <>
          <p className="st-inv__fait" role="status">{`Enregistré, ${compte(fait, 'article corrigé', 'articles corrigés')}`}</p>
          <Link className="st-bouton st-bouton--lien" to="/stock/mouvements">Voir les mouvements</Link>
        </>
      )}
      {dejaApplique && (pret ? <p className="st-inv__fait" role="status">{dejaApplique}</p>
        : <button type="button" className="st-bouton st-bouton--or st-inv__appliquer" disabled>{dejaApplique}</button>)}
      {/* Prêt à terminer, les deux boutons restent collés en bas de la colonne : aucun ne se coupe. */}
      <div className={(pret || echec) && peutAppliquer && !confirme && ecarts.length ? 'st-inv__colle' : 'st-inv__suite'}>
      {refusGeste && <p className="st-inv__refus" role="alert">{refusGeste}</p>}
      {ecarts.length > 0 && peutAppliquer && !confirmant && (
        <button type="button" className="st-bouton st-bouton--or st-inv__appliquer" disabled={sansRaison > 0 || envoi} onClick={valider}>
          {sansRaison ? `Il manque ${compte(sansRaison, 'raison')}` : echec ? 'Réessayer' : ecarts.length === 1 ? "Appliquer l'écart" : `Appliquer les ${ecarts.length} écarts`}
        </button>
      )}
      {ecarts.length > 0 && !peutAppliquer && droitDAppliquer !== false && <p className="st-inv__legende">Un administrateur applique les écarts.</p>}
      {fini && <p className="st-inv__fait" role="status">Comptage terminé.</p>}
      {droitDAppliquer === false && !fini && lignes.length > 0 && restants === 0
        && <p className="st-inv__fait" role="status">Comptage fini : le gérant valide les écarts.</p>}
      {inconnus > 0 && <p className="st-inv__legende">{`${compte(inconnus, 'écart à calculer', 'écarts à calculer')} au retour du réseau.`}</p>}
      {!fini && !confirmant && (ecarts.length > 0 || restants > 0) && (
        <p className="st-inv__legende">
          {ecarts.length > 0 && <>{`${nommes}.`}<br /></>}
          {restants === 1 ? "L'article pas encore compté ne change pas." : restants > 1 ? `Les ${restants} articles pas encore comptés ne changent pas.` : null}
        </p>
      )}
      {manque && <p className="st-inv__legende">{manque}</p>}
      {pret && peutAppliquer && !confirme && (
        <button type="button" className={`st-bouton ${ecarts.length ? 'st-bouton--contour' : 'st-bouton--or'} st-inv__appliquer`} disabled={envoi}
          onClick={() => { if (!ecarts.length) return clore(); setConfirme(true); relire() }}>
          {ecarts.length ? `Terminer : ${corriges}` : 'Terminer le comptage'}
        </button>
      )}
      </div>
      {confirmant && (
        <div className="st-inv__confirme" role="group" aria-label="Confirmer la fin du comptage">
          <p>{`En terminant, ${corriges} dans le stock : ${nommes}.`}</p>
          <button type="button" className="st-bouton st-bouton--or st-inv__appliquer" disabled={envoi} onClick={clore}>Corriger et terminer</button>
          <button type="button" className="st-bouton st-bouton--lien" disabled={envoi} onClick={() => setConfirme(false)}>Annuler</button>
        </div>
      )}
    </aside>
  )
}
