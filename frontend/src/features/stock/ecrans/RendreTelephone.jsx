import { useCallback, useState, Fragment } from 'react'
import { useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { adresses } from '../commun/api'
import { EtatEnvoi, EtatLecture, TeteTelephone } from '../commun/Pieces'
import useLecture from '../commun/useLecture'
import { chiffresDe, compte, equipeDite, jour, lieu, pluriel, quantite } from '../commun/mots'
import Collegue from './gestestelephone/Collegue'
import CarteRendre from './gestestelephone/CarteRendre'
import Choisir from './gestestelephone/Choisir'
import Suite, { ChoixChantier, Depassement } from './gestestelephone/Suite'
import { VoletCherche, VoletQuantite } from './gestestelephone/Volet'
import { enMots, liste, lireReserve, lireRetour, trier } from './gestestelephone/donnees'
import useGeste from './gestestelephone/useGeste'

/* Stock L5 — « Rendre du matériel » (téléphone) : ce qui revient d'un chantier, ou d'une réserve d'équipe. */
export default function RendreTelephone() {
  const [params, poser] = useSearchParams()
  const chantier = Number(params.get('chantier')) || null
  const reserve = Number(params.get('reserve')) || null
  if (!chantier && !reserve) return <Choisir sens="rendre" />
  return <Retour key={`${chantier}-${reserve}`} chantier={chantier} reserve={reserve} retour={() => poser({})} />
}

function Retour({ chantier, reserve, retour }) {
  const lire = useCallback(() => (chantier ? lireRetour(chantier) : lireReserve()), [chantier])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const [ajoutes, setAjoutes] = useState([])
  const [valeurs, setValeurs] = useState({})
  const [parts, setParts] = useState({})
  const [etats, setEtats] = useState({})
  const [volet, setVolet] = useState(null)
  const [rendus, setRendus] = useState({ n: 0, phrase: '' })
  const compteId = useSelector((s) => s.auth?.user?.id) ?? 0
  const geste = useGeste({
    url: adresses.rendre, titre: 'Rendre du matériel', brouillon: `stock-l5:rendre:${compteId}:${chantier ? `c${chantier}` : `r${reserve}`}`, relire,
    vise: (c) => (chantier ? c.installation === chantier : c.installation == null && c.source === reserve),
  })

  const attendues = donnees?.lignes ?? []
  const reserveLieu = donnees?.lieux.find((l) => l.id === reserve) ?? null
  const origine = reserveLieu ?? attendues.find((l) => l.emplacement)?.emplacement ?? null
  const cartes = trier([...attendues.filter((l) => l.aRendre > 0), ...ajoutes])
  const valeur = (l) => valeurs[l.id] ?? (l.aRendre || 1)
  const casses = (l) => Math.min(parts[l.id] ?? valeur(l), valeur(l))
  const deja = (l) => (geste.faits.has(l.id) ? 'Déjà fait' : geste.refusees.has(l.id) ? 'Envoi refusé' : null)
  const dites = cartes.filter((l) => etats[l.id] && valeur(l) > 0)
  const choisies = dites.filter((l) => !deja(l))
  const bloque = choisies.length || !dites.length ? null
    : dites.some((l) => geste.faits.has(l.id)) ? 'Déjà fait, en attente d’envoi' : 'Envoi refusé : voyez plus haut'
  const muettes = cartes.filter((l) => !etats[l.id] && !deja(l))
  const interdit = donnees && donnees.auj.droits?.charger !== true
  const fini = ['fait', 'garde', 'annule', 'annulation'].includes(geste.suite?.type)
  const phrase = choisies.length
    ? `${liste(choisies.map((l) => enMots(l, valeur(l))))} ${choisies.length === 1 && valeur(choisies[0]) < 2 ? 'revient' : 'reviennent'} au dépôt.`
    : 'Rien n’est encore choisi.'

  const envoyer = () => {
    const parLieu = new Map()
    for (const l of choisies) {
      const source = (l.emplacement ?? origine)?.id
      // « Combien sur les 6 ? » : la part abîmée part à côté, le reste revient bon.
      const n = valeur(l)
      const abimes = etats[l.id] === 'abime' ? casses(l) : 0
      const parts = [['abime', abimes], ['bon', n - abimes]].filter(([, q]) => q > 0)
      parLieu.set(source, [...(parLieu.get(source) ?? []), ...parts.map(([etat, quantite]) => ({ produit: l.id, quantite, etat, note: '', numeros_serie: [] }))])
    }
    setRendus({
      n: choisies.length, phrase,
      ranger: choisies.filter((l) => l.rangement && etats[l.id] === 'bon').map((l) => `${enMots(l, valeur(l))} en ${l.rangement}`).join(', '),
      tout: chantier && attendues.every((l) => l.aRendre <= 0 || choisies.some((c) => c.id === l.id && valeur(c) >= l.aRendre)),
    })
    geste.envoyer([...parLieu].map(([source, lignes]) => ({
      source, destination: null, installation: chantier, note: '', accepter_depassement: false, lignes,
    })))
  }
  const ajouter = (a) => {
    if (!cartes.some((l) => l.id === a.id)) setAjoutes((x) => [...x, { ...a, aRendre: 0 }])
    setVolet(null)
  }

  const inst = donnees?.installation
  const equipe = donnees?.lieux.find((l) => l.id === origine?.id)?.equipe?.nom
  const tete = chantier
    ? [inst?.nom, [equipeDite(equipe), inst?.date_pose && `${donnees.poseDite ? 'posé' : 'pose'} ${jour(inst.date_pose, { relatif: false })}`].filter(Boolean).join(' · ')]
    : [reserveLieu && lieu(reserveLieu.nom), 'Réserve d’une équipe']

  return (
    <div className="st-geste st-ren">
      <TeteTelephone titre="Rendre du matériel" retour="/stock/aujourdhui">
        {tete[0] && <p className="st-geste__lieu">{tete[0]}</p>}
        {tete[1] && <p className="st-geste__quand">{tete[1]}</p>}
      </TeteTelephone>
      <EtatEnvoi apres={chiffresDe(donnees?.auj.genere_le)} />

      {!donnees ? <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />
        : interdit ? <p className="st-etat">Votre compte ne permet pas de rendre du matériel. Demandez au magasinier.</p>
          : fini ? (
            <Suite geste={geste} titre={`${compte(rendus.n, 'article')} ${pluriel(rendus.n, 'rendu')}`} titreGarde={`Retour gardé · ${compte(rendus.n, 'article')}`} onSuite={retour}>
              <p>{rendus.phrase}</p>
              {rendus.ranger && <p>À ranger : {rendus.ranger}</p>}
              {rendus.tout && geste.suite.type === 'fait' && <p>{donnees.installation.nom} : rien à rendre</p>}
              {geste.suite.gestes?.some((g) => g.a_verifier > 0) && <p>Le magasinier vérifiera ce retour et le rangera.</p>}
            </Suite>
          ) : (
            <>
              <div className="st-geste__defile">
                {attendues.length > 0 && (
                  <table className="st-ren__bilan">
                    <thead><tr><th scope="col"><span className="sr-only">Article</span></th><th scope="col">Chargé</th><th scope="col">Posé</th><th scope="col">À rendre</th></tr></thead>
                    <tbody>
                      {attendues.map((l) => (
                        <tr key={l.id}>
                          <th scope="row">{l.court}</th>
                          <td>{quantite(l.charge, l.unite)}</td>
                          <td>{donnees.poseDite ? quantite(l.pose, l.unite) : 'pas encore dit'}</td>
                          <td data-reste={l.aRendre > 0}>{quantite(l.aRendre, l.aRendre > 0 ? l.unite : '')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {chantier && !cartes.length && <p className="st-etat">{attendues.length ? 'Tout ce qui a été chargé est posé ou déjà rendu.' : 'Rien n’a été chargé pour ce chantier.'}</p>}
                {chantier && !cartes.length && attendues.length > 0 && <Collegue chantier={chantier} genre="retour" auj={donnees.auj} />}
                {muettes.length > 1 && (
                  <button type="button" className="st-bouton st-bouton--contour st-ren__autre" onClick={() => setEtats((x) => ({ ...x, ...Object.fromEntries(muettes.map((l) => [l.id, 'bon'])) }))}>
                    <Icone nom="coche" taille={20} />Tout revient en bon état
                  </button>
                )}
                {cartes.map((l) => (
                  <Fragment key={l.id}>
                    <CarteRendre ligne={l} deja={deja(l)} valeur={valeur(l)} etat={etats[l.id]}
                      onValeur={(n) => setValeurs((v) => ({ ...v, [l.id]: n }))} onSaisir={() => setVolet({ type: 'quantite', ligne: l })}
                      onEtat={(e) => setEtats((x) => ({ ...x, [l.id]: x[l.id] === e ? null : e }))} />
                    {etats[l.id] === 'abime' && valeur(l) > 1 && (
                      <button type="button" className="st-bouton st-bouton--contour st-ren__casses" onClick={() => setVolet({ type: 'casses', ligne: l })}>
                        Combien sur les {quantite(valeur(l))} ? <strong>{quantite(casses(l))}</strong>
                      </button>
                    )}
                  </Fragment>
                ))}
                <button type="button" className="st-bouton st-bouton--contour st-ren__autre" onClick={() => setVolet({ type: 'cherche' })}><Icone nom="plus" taille={20} />Un autre article revient</button>
              </div>
              <div className="st-geste__pied st-ren__pied">
                <strong>{geste.suite?.type === 'refus' ? <span role="alert">{geste.suite.message}</span> : bloque ?? phrase}</strong>
                <button type="button" className="st-bouton st-bouton--or" disabled={!choisies.length || !origine || geste.occupe} onClick={envoyer}>
                  <Icone nom="coche" taille={22} trait={2.4} />{dites.length ? `Rendre ${compte(choisies.length || dites.length, 'article')}` : 'Dites l’état de chaque article'}
                </button>
              </div>
            </>
          )}

      {volet?.type === 'quantite' && <VoletQuantite titre={volet.ligne.court} valeur={valeur(volet.ligne)} unite={volet.ligne.unite} max={volet.ligne.aRendre}
        onValider={(n) => { setValeurs((v) => ({ ...v, [volet.ligne.id]: n })); setVolet(null) }} onFermer={() => setVolet(null)} />}
      {volet?.type === 'casses' && <VoletQuantite titre={`Abîmés : ${volet.ligne.court}`} valeur={casses(volet.ligne)} unite={volet.ligne.unite} max={valeur(volet.ligne)}
        onValider={(n) => { setParts((v) => ({ ...v, [volet.ligne.id]: n })); setVolet(null) }} onFermer={() => setVolet(null)} />}
      {volet?.type === 'cherche' && <VoletCherche titre="Un autre article revient" onChoisir={ajouter} onFermer={() => setVolet(null)} />}
      <Depassement geste={geste} verbe="Rendre" />
      <ChoixChantier geste={geste} />
    </div>
  )
}
