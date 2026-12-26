import { useCallback, useState, Fragment } from 'react'
import { useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { adresses } from '../commun/api'
import { EtatEnvoi, EtatLecture, TeteTelephone } from '../commun/Pieces'
import useLecture from '../commun/useLecture'
import { chiffresDe, compte, equipeDite, jour, lieu, pluriel } from '../commun/mots'
import Choisir from './gestestelephone/Choisir'
import Collegue from './gestestelephone/Collegue'
import { suiteManque } from './aujourdhui/textes'
import LigneCharger from './gestestelephone/LigneCharger'
import Suite, { Depassement } from './gestestelephone/Suite'
import { Volet, VoletCherche, VoletQuantite, VoletScanArticle, VoletScanSerie, VoletSerie } from './gestestelephone/Volet'
import { lireChargement, lireReserve, motArticle } from './gestestelephone/donnees'
import { pourquoiChoisir } from './mouvements/lignesGeste'
import useGeste from './gestestelephone/useGeste'
import useListe from './gestestelephone/useListe'

/* Stock L5 — « Charger la camionnette » (téléphone) : une liste par chantier, une seule validation. */
export default function ChargerTelephone() {
  const [params, poser] = useSearchParams()
  const chantier = Number(params.get('chantier')) || null
  const reserve = Number(params.get('reserve')) || null
  if (!chantier && !reserve) return <Choisir sens="charger" />
  return <Chargement key={`${chantier}-${reserve}`} chantier={chantier} reserve={reserve} retour={() => poser({})} />
}

function Chargement({ chantier, reserve, retour }) {
  const compteId = useSelector((s) => s.auth?.user?.id) ?? 0
  const lire = useCallback(() => (chantier ? lireChargement(chantier) : lireReserve()), [chantier])
  const { donnees, erreur, chargement, relire } = useLecture(lire)
  const cle = `stock-l5:charger:${compteId}:${chantier ? `c${chantier}` : `r${reserve}`}`
  const liste = useListe({ cle, chantier, attendues: donnees?.lignes ?? [], relire })
  const [volet, setVolet] = useState(null)
  const [camionChoisi, setCamion] = useState(reserve)
  const [charges, setCharges] = useState({ faits: 0, restent: 0 })

  const { lignes } = liste
  const pretes = lignes.filter((l) => l.pret)
  const restent = lignes.filter((l) => !l.pret)
  const camion = camionChoisi ? donnees?.lieux.find((l) => l.id === camionChoisi) : donnees?.camionnette
  const interdit = donnees && donnees.auj.droits?.charger !== true
  const geste = useGeste({
    url: adresses.charger, titre: 'Charger la camionnette', brouillon: cle, relire,
    vise: (c) => (chantier ? c.installation === chantier : c.installation == null && c.destination === camion?.id),
    apres: (c) => liste.vider(c.lignes.map((l) => l.produit)),
  })
  const deja = (l) => (geste.faits.has(l.id) ? 'Déjà fait' : geste.refusees.has(l.id) ? 'Envoi refusé' : null)
  const aCharger = pretes.filter((l) => !deja(l))
  const bloque = !pretes.length || aCharger.length ? null
    : pretes.some((l) => geste.faits.has(l.id)) ? 'Déjà fait, en attente d’envoi' : 'Envoi refusé : voyez plus haut'

  const trouve = (a) => { liste.ajouter(a); setVolet(null) }
  const donnerSerie = (l, serie) => { liste.donnerSerie(l.id, serie, l.quantite); setVolet(null) }
  const envoyer = () => {
    setCharges({ faits: aCharger.length, restent: restent.length })
    geste.envoyer([{
      destination: camion.id, source: null, installation: chantier, intervention: null,
      remis_a: donnees.equipe ?? camion.equipe?.nom ?? '', note: '', accepter_depassement: false,
      lignes: aCharger.map((l) => ({ produit: l.id, quantite: l.quantite, numeros_serie: l.series.slice(0, l.quantite) })),
    }])
  }

  const fini = ['fait', 'garde', 'annule', 'annulation'].includes(geste.suite?.type)
  const inst = donnees?.installation
  // La commande de ce qui manque, telle que l'accueil la sert pour ce chantier.
  const appro = (id) => donnees.auj.a_charger?.find((c) => c.installation.id === chantier)?.manque?.find((m) => m.produit_id === id)
  const tete = chantier
    ? [inst?.nom && [inst.nom, inst.ville].filter(Boolean).join(', '),
      [equipeDite(donnees?.equipe), inst?.date_pose && `pose ${jour(inst.date_pose, { relatif: false })}`].filter(Boolean).join(' · ')]
    : [camion && lieu(camion.nom), 'Réserve d’une équipe']
  const alerte = geste.suite?.type === 'refus' ? geste.suite.message : liste.alerte

  return (
    <div className="st-geste st-cha">
      <TeteTelephone titre="Charger la camionnette" retour="/stock/aujourdhui">
        {tete[0] && <p className="st-geste__lieu">{tete[0]}</p>}
        {tete[1] && <p className="st-geste__quand">{tete[1]}</p>}
      </TeteTelephone>
      <EtatEnvoi apres={chiffresDe(donnees?.auj.genere_le)} />

      {!donnees ? <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />
        : interdit ? <p className="st-etat">Votre compte ne permet pas de charger une camionnette. Demandez au magasinier.</p>
          : fini ? (
            <Suite geste={geste} titre={`Camionnette chargée · ${compte(charges.faits, 'article')}`} titreGarde={`Chargement gardé · ${compte(charges.faits, 'article')}`} onSuite={retour}>
              {charges.restent > 0 && <p>{charges.restent} {pluriel(charges.restent, 'reste', 'restent')} à charger</p>}
            </Suite>
          ) : (
            <>
              {lignes.length > 0 && <div className="st-cha__avance">
                <span>
                  <strong>{pretes.length} {pluriel(pretes.length, 'prêt')} sur {lignes.length}</strong>
                  <span className="st-cha__barre" aria-hidden="true">{lignes.map((l, i) => <span key={l.id} data-fait={i < pretes.length} />)}</span>
                </span>
                <button type="button" className="st-bouton st-bouton--contour" disabled={!restent.length} onClick={() => restent.forEach((l) => liste.marquer(l.id, true))}><Icone nom="coche" taille={20} trait={2.2} />Tout est prêt</button>
              </div>}
              <div className="st-geste__defile">
                {chantier && !camion && <p className="st-cha__pourquoi">{pourquoiChoisir(donnees.equipe, donnees.raison)}</p>}
                {lignes.length === 0 ? (
                  <>
                    <p className="st-etat">{!chantier ? 'Ajoutez les articles à mettre dans la camionnette.'
                      : donnees.prevus ? 'Tout est déjà chargé pour ce chantier.' : 'Aucun matériel prévu pour ce chantier.'}</p>
                    {chantier && donnees.prevus > 0 && <Collegue chantier={chantier} genre="chargement" auj={donnees.auj} />}
                  </>
                ) : (
                  <ul className="st-cha__liste">
                    {lignes.map((l) => (
                      <Fragment key={l.id}>
                        <LigneCharger ligne={l} deja={deja(l)} dit={geste.dit(l)} onQuantite={() => setVolet({ type: 'quantite', ligne: l })}
                          onPret={() => liste.marquer(l.id, !l.pret)} onScanner={() => setVolet({ type: 'scanserie', ligne: l })}
                          onSans={() => setVolet({ type: 'serie', ligne: l })} />
                        {l.manque > 0 && appro(l.id) && <li className="st-cha__appro">{suiteManque(appro(l.id), inst?.date_pose, jour)}</li>}
                      </Fragment>
                    ))}
                  </ul>
                )}
              </div>
              <div className="st-cha__outils">
                <button type="button" className="st-bouton st-bouton--contour" onClick={() => setVolet({ type: 'scan' })}><Icone nom="scan" taille={20} />Scanner un article</button>
                <button type="button" className="st-bouton st-bouton--contour" onClick={() => setVolet({ type: 'cherche' })}><Icone nom="loupe" taille={20} />Chercher par nom</button>
              </div>
              {(lignes.length > 0 || alerte) && <div className={`st-geste__pied st-cha__pied${alerte ? ' st-cha__pied--alerte' : ''}`}>
                <strong>{bloque ?? (restent.length === 0 ? 'Tout est prêt à partir'
                  : `${restent.length} ${pluriel(restent.length, 'reste', 'restent')} à charger : ${restent.map((l) => motArticle(l, l.quantite)).join(', ')}`)}</strong>
                <span>{alerte ? <b role="alert">{alerte}</b>
                  : !camion ? <button type="button" className="st-bouton st-bouton--lien" onClick={() => setVolet({ type: 'camion' })}>Choisir la camionnette</button>
                    : restent.length ? 'Ils gardent leur place dans cette liste.' : lieu(camion.nom)}</span>
                <button type="button" className="st-bouton st-bouton--or" disabled={!aCharger.length || !camion || geste.occupe || Boolean(bloque)} onClick={envoyer}>
                  <Icone nom="camion" taille={22} />{pretes.length ? `Charger ${compte(aCharger.length || pretes.length, 'article')}` : 'Aucun article prêt'}
                </button>
              </div>}
            </>
          )}

      {volet?.type === 'quantite' && <VoletQuantite titre={volet.ligne.court} valeur={volet.ligne.quantite} unite={volet.ligne.unite}
        onValider={(n) => { liste.corriger(volet.ligne.id, n); setVolet(null) }} onFermer={() => setVolet(null)} />}
      {volet?.type === 'serie' && <VoletSerie valeur={volet.ligne.series.length >= volet.ligne.quantite ? volet.ligne.series.at(-1) : ''} onValider={(s) => donnerSerie(volet.ligne, s)}
        onSans={() => donnerSerie(volet.ligne, '')} onFermer={() => setVolet(null)} />}
      {volet?.type === 'scanserie' && <VoletScanSerie onValider={(s) => donnerSerie(volet.ligne, s)}
        onTaper={() => setVolet({ type: 'serie', ligne: volet.ligne })} onFermer={() => setVolet(null)} />}
      {volet?.type === 'scan' && <VoletScanArticle onArticle={trouve} onChercher={() => setVolet({ type: 'cherche' })} onFermer={() => setVolet(null)} />}
      {volet?.type === 'cherche' && <VoletCherche onChoisir={trouve} onFermer={() => setVolet(null)} />}
      {volet?.type === 'camion' && (
        <Volet titre="Choisir la camionnette" onFermer={() => setVolet(null)}>
          {donnees.lieux.filter((l) => l.est_camionnette).map((l) => (
            <button key={l.id} type="button" className="st-bouton st-bouton--contour" onClick={() => { setCamion(l.id); setVolet(null) }}>{lieu(l.nom)}</button>
          ))}
        </Volet>
      )}
      <Depassement geste={geste} verbe="Charger" />
    </div>
  )
}
