import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useCanCreateProduit } from '../../../hooks/useHasPermission'
import { useVoitPrixAchat } from '../useVoitPrixAchat'
import { SousTitre, TitreBandeau } from '../coque/Bandeau'
import { lectures } from '../commun/api'
import { compte, heure } from '../commun/mots'
import { EtatLecture } from '../commun/Pieces'
import useLecture from '../commun/useLecture'
import etapes, { CLES } from './demarrage/avancement'
import CarteEtape from './demarrage/CarteEtape'
import CarteImports from './demarrage/CarteImports'
import CarteSeuils from './demarrage/CarteSeuils'
import CarteCorriger from './demarrage/CarteCorriger'
import CarteFichier from './demarrage/CarteFichier'
import CartePrets from './demarrage/CartePrets'
import Etapes from './demarrage/Etapes'
import useImport from './demarrage/useImport'

/* Stock L5 — démarrage guidé en quatre étapes, avancement gardé par société. RIEN ne s'écrit avant le bouton doré. */
const dateLongue = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' })

function Bilan({ bilan, incertain }) {
  const deja = compte(bilan.deja, 'article déjà au catalogue', 'articles déjà au catalogue')
  const seulementDeja = !bilan.ecrits && bilan.deja > 0
  return (
    <section className="st-carte dm-bilan" role="status">
      <h2>{seulementDeja ? deja : compte(bilan.ecrits, 'article écrit', 'articles écrits')}</h2>
      {bilan.deja > 0 && (incertain
        ? <p>{seulementDeja ? 'Ces articles sont au catalogue' : `${deja} : ils sont au catalogue`}. L&apos;envoi précédent a pu les écrire.</p>
        : <p>{seulementDeja ? 'Rien de nouveau à écrire' : deja} : la quantité du tableur n&apos;a pas été ajoutée.</p>)}
      {bilan.memes > 0 && <p>{compte(bilan.memes, 'ligne écartée', 'lignes écartées')} comme même article{incertain ? '' : ' : quantité non ajoutée'}.</p>}
      {bilan.restees > 0 && <p>{compte(bilan.restees, 'ligne gardée', 'lignes gardées')} pour plus tard : pas au catalogue.</p>}
      {bilan.refusees.length > 0 && (
        <ul>{bilan.refusees.map((r) => <li key={r.ligne}>Ligne {r.ligne} : {r.raison}</li>)}</ul>
      )}
      <Link className="st-bouton st-bouton--contour" to="/stock/inventaire">Faire le premier comptage</Link>
    </section>
  )
}

export default function Demarrage() {
  const peutCreer = useCanCreateProduit()
  const voitPrix = useVoitPrixAchat()
  const aller = useNavigate()
  const [tout, voirTout] = useState(false)
  const lectureAuj = useLecture(lectures.aujourdhui)
  const lectureLieux = useLecture(lectures.lieux)
  const lectureCompteurs = useLecture(lectures.compteurs)
  const lectureGuide = useLecture(lectures.demarrage)
  const [auj, lieux, compteurs, guide] = [lectureAuj, lectureLieux, lectureCompteurs, lectureGuide].map((l) => l.donnees)
  const { relire } = lectureGuide
  const enPanne = [lectureAuj, lectureLieux, lectureCompteurs, lectureGuide].filter((l) => l.erreur)
  const { incertain, relus, brouillon, lignes, pretes, bloquees, bilan, erreur, occupe, choisir, corriger, ecarter, ecrire } = useImport(relire)
  const liste = etapes({ guide, brouillon, incertain, relus, bilan, comptage: auj?.comptage_initial, lieux, compteurs })
  const [adresse, setAdresse] = useSearchParams()
  const courante = CLES.includes(adresse.get('etape')) ? adresse.get('etape') : 'articles'
  const rang = CLES.indexOf(courante)
  const enRoute = auj?.comptage_initial?.fini && liste.every((e) => e.etat?.[0] === 'fait')

  return (
    <div className="dm">
      <TitreBandeau>Démarrage guidé</TitreBandeau>
      <SousTitre>Étape {rang + 1} sur 4 · {dateLongue()}, {heure(new Date())}</SousTitre>
      <Etapes liste={liste} courante={courante} choisir={(cle) => setAdresse({ etape: cle })} />
      <div className="dm-droite">
        {enPanne.length > 0 && !(courante === 'articles' && brouillon) && (
          <div data-testid="dm-panne">
            <EtatLecture erreur={enPanne[0].erreur} relire={() => enPanne.forEach((l) => l.relire())} />
          </div>
        )}
        {enRoute && <p className="st-carte dm-bilan" role="status">Le stock est en route. {compte(auj.comptage_initial.comptes, 'article compté', 'articles comptés')}.</p>}
        {!peutCreer ? (
          <section className="st-carte dm-bilan">
            <h2>Ajout d&apos;articles réservé</h2>
            <p>Votre compte ne peut pas ajouter d&apos;articles. Demandez au directeur.</p>
            <Link className="st-bouton st-bouton--contour" to="/stock/aujourdhui">Retour à Aujourd&apos;hui</Link>
          </section>
        ) : courante === 'seuils' ? <CarteSeuils etape={liste[rang]} permis={guide?.avancer} relire={relire} />
        : courante !== 'articles' ? <CarteEtape etape={liste[rang]} lieux={lieux} guide={guide} relire={relire} />
        : (
          <>
            <CarteFichier brouillon={brouillon} lues={lignes.length} pretes={pretes.length} aCorriger={bloquees.length}
              existants={lignes.filter((l) => l.blocage?.sorte === 'catalogue').length}
              aZero={lignes.filter((l) => /^0+([.,]0*)?$/.test(l.quantite_stock)).length}
              occupe={occupe} choisir={choisir} />
            {erreur && <p className="st-carte dm-erreur" role="alert">{erreur}</p>}
            {bilan && <Bilan bilan={bilan} incertain={incertain} />}
            {!brouillon && <CarteImports imports={guide?.imports} relire={relire} />}
            {brouillon && (
              <>
                {brouillon.achatRetire && voitPrix && (
                  <p className="st-carte dm-erreur">
                    Les prix d&apos;achat ne sont pas gardés sur cet appareil. Rechoisissez le fichier avant d&apos;écrire pour les reprendre.
                  </p>
                )}
                {!tout && <CarteCorriger lignes={bloquees} corriger={corriger} ecarter={ecarter} incertain={incertain} />}
                <CartePrets lignes={pretes} tout={tout} voirTout={voirTout} />
                <section className="st-carte dm-valider" aria-label="Valider">
                  <p>Ces quantités seront « à compter » : le premier comptage dira la vérité.<br />Vous pourrez annuler tout l&apos;import tant qu&apos;aucun de ses articles n&apos;a servi.</p>
                  <button type="button" className="st-bouton dm-doux" onClick={() => aller('/stock/aujourdhui')}>Continuer plus tard</button>
                  <button type="button" className="st-bouton st-bouton--or" disabled={occupe || !pretes.length} onClick={ecrire}>
                    {pretes.length > 1 ? `Écrire les ${pretes.length} articles prêts` : `Écrire ${compte(pretes.length, 'article prêt', 'articles prêts')}`}
                  </button>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
