import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCanCreateProduit } from '../../../hooks/useHasPermission'
import { useVoitPrixAchat } from '../useVoitPrixAchat'
import { SousTitre, TitreBandeau } from '../coque/Bandeau'
import { lectures } from '../commun/api'
import { compte, heure } from '../commun/mots'
import useLecture from '../commun/useLecture'
import etapes from './demarrage/avancement'
import CarteCorriger from './demarrage/CarteCorriger'
import CarteFichier from './demarrage/CarteFichier'
import CartePrets from './demarrage/CartePrets'
import Etapes from './demarrage/Etapes'
import useImport from './demarrage/useImport'

/* Stock L5 — démarrage guidé, étape 1 : importer le tableur. RIEN ne s'écrit avant le bouton doré. */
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
  const { donnees: auj } = useLecture(lectures.aujourdhui)
  const { donnees: lieux } = useLecture(lectures.lieux)
  const { donnees: compteurs } = useLecture(lectures.compteurs)
  const { incertain, relus, brouillon, lignes, pretes, bloquees, bilan, erreur, occupe, choisir, corriger, ecarter, ecrire } = useImport()
  const liste = etapes({ brouillon, incertain, relus, bilan, comptage: auj?.comptage_initial, lieux, compteurs })

  return (
    <div className="dm">
      <TitreBandeau>Démarrage guidé</TitreBandeau>
      <SousTitre>Étape 1 sur 4 · {dateLongue()}, {heure(new Date())}</SousTitre>
      <Etapes liste={liste} />
      <div className="dm-droite">
        {!peutCreer ? (
          <section className="st-carte dm-bilan">
            <h2>Ajout d&apos;articles réservé</h2>
            <p>Votre compte ne peut pas ajouter d&apos;articles. Demandez au directeur.</p>
            <Link className="st-bouton st-bouton--contour" to="/stock/aujourdhui">Retour à Aujourd&apos;hui</Link>
          </section>
        ) : (
          <>
            <CarteFichier brouillon={brouillon} lues={lignes.length} pretes={pretes.length} aCorriger={bloquees.length}
              occupe={occupe} choisir={choisir} />
            {erreur && <p className="st-carte dm-erreur" role="alert">{erreur}</p>}
            {bilan && <Bilan bilan={bilan} incertain={incertain} />}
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
                  <p>Ces quantités seront « à compter » : le premier comptage dira la vérité.</p>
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
