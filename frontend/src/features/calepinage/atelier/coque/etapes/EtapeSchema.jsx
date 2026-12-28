import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import calepinageApi from '../../../../../api/calepinageApi'
import useResource from '../../../../../hooks/useResource'
import { formatNumber } from '../../../../../lib/format'
import { renderTrustedSvg } from '../../../../../lib/trustedSvg'
import { Spinner } from '../../../../../ui'
import { downloadBlob } from '../../../../../utils/downloadBlob'
import { OPTIONS_TELECHARGEMENT, erreurDeTelechargement } from '../../../documents/telechargement'
import { phraseRaccordement } from '../../../electrique/resumeRaccordement'
import { lienManque } from '../../../production/lienManque'
import { MotifsSchema, PlancheSchema, SchemaEnBlocs } from '../../../SchemaUnifilairePanel'
import {
  avecRoles, avecTensionsFroides, lignesCartouche, lignesLegende, motifDuRefusDxf, nomFichierSchema, phraseCoteReseau, planDepuisDocument, planSchemaEnBlocs,
} from '../../../SchemaUnifilairePanel.helpers'
import { PARAM_ONGLET } from '../../onglets'
import { premierOngletEtape } from '../../parcoursGuide'
import { PARAM_CHAMP } from '../../ouvrirChamp'
import { DansPanneau, PiedEtape } from '../emplacements'
import { BoutonOr, Icone } from '../primitives'

/* ============================================================================
   ACAL1301 — LE SOUS-ÉCRAN « SCHÉMA ÉLECTRIQUE » (maquette `Schema.dc.html`, cadre `plein-panneau`).
   ----------------------------------------------------------------------------
   Au centre (F3, tour 2) : le schéma EN BLOCS de la maquette, composé à l'échelle 1 depuis les
   données SERVIES (`planSchemaEnBlocs` : blocs de `schema-unifilaire/`, chaînes et tronçons de
   `resultat/`) ; chaque élément ouvre la section de l'étape Électrique où sa valeur se règle.
   « Schéma détaillé » bascule sur le schéma unifilaire SERVI (le même SVG que l'onglet expert, celui
   que livrent PDF et DXF), entier, avec zoom ± et déplacement. À droite : « Légende » (les signes que CE dessin emploie),
   « Cartouche » (Projet / Date / Version / Auteur servis par le détail ; une ligne sans donnée est
   omise), la note bleue ; au pied (ACAL1508) : « Télécharger (PDF) » = le schéma unifilaire dessiné
   (`sldPdf`, `schema-unifilaire.pdf/`) et « DXF » = le même schéma (`sldDxf`) — jamais le plan de câblage, qui
   reste une pièce à part de l'étape Documents ; mêmes délais, refus du serveur dits tels quels. L'édition
   des libellés et les exports PNG/SVG restent dans l'onglet expert (`?mode=expert&onglet=schema`).
   ========================================================================== */

const TRAITS = { plein: 'csch-trait', chaine: 'csch-trait', batterie: 'csch-trait csch-trait-batterie', pointille: 'csch-trait csch-trait-pointille' }

function Legende({ lignes }) {
  return (
    <section className="cel-section" data-testid="cal-schema-legende">
      <h2>Légende</h2>
      <ul className="csch-legende">
        {lignes.map((l) => (
          <li key={l.cle}>
            {l.trait === 'mm2'
              ? <span className="csch-mm2" aria-hidden="true">mm²</span>
              /* La couleur d'une chaîne est SERVIE (`couleur_chaine`) : la même que la carte de l'étape Électrique. */
              : <span className={TRAITS[l.trait]} aria-hidden="true" style={l.couleur ? { background: l.couleur } : undefined} />}
            <span>{l.libelle}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ACAL1831 — sections et longueurs de câble (mm² · m), lues sur `schema_electrique.liaisons` (par côté :
   `core/electrique/schema_electrique.py::_liaison`, section commune à tous les tronçons du côté, longueur
   seulement s'il n'y en a qu'un). Servies : écrites telles quelles ; absentes (aucun cheminement tracé,
   `services/troncons.py::_omission_aucun_cheminement`) : dit en clair, avec l'onglet où l'on trace les
   liaisons. Aucune valeur inventée. */
const COTES_CABLES = [
  { cote: 'dc', libelle: 'Côté panneaux (courant continu)' },
  { cote: 'ac', libelle: 'Côté réseau (courant alternatif)' },
]
const servie = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
const nombreFr = (v) => formatNumber(v, { maxDecimals: 2 })

function Cables({ liaisons, normeAbsente, calepinageId, onTracer }) {
  const lignes = COTES_CABLES.map(({ cote, libelle }) => ({
    cote, libelle, section: servie(liaisons?.[cote]?.section_mm2), longueur: servie(liaisons?.[cote]?.longueur_m),
  }))
  const aucune = lignes.every((l) => l.section === null && l.longueur === null)
  return (
    <section className="cel-section" data-testid="csch-cables">
      <h2>Câbles</h2>
      {normeAbsente ? (
        /* Sans norme choisie le serveur masque les calibres (`calibres_masques`) quoi qu'on trace : cette cause passe avant
           « aucun cheminement », que tracer ne réglerait pas. Le champ est celui des réglages (`lienManque`, ancre `norme`). */
        <p className="csch-cables-vide">
          Sections et longueurs de câble : non calculées : norme électrique non choisie.{' '}
          <Link className="csch-lien" to={lienManque(calepinageId, { onglet: 'reglages', champ: 'norme' })}>Choisir la norme électrique</Link>
        </p>
      ) : aucune ? (
        <p className="csch-cables-vide">
          Sections et longueurs de câble : non calculées. Elles se déduisent des liaisons tracées dans
          « Cheminement & câbles » (étape Électrique).{' '}
          <button type="button" className="csch-lien" onClick={onTracer}>Tracer les liaisons</button>
        </p>
      ) : (
        <ul className="csch-legende">
          {lignes.map((l) => (
            <li key={l.cote}>
              <span>{l.libelle}</span>
              <strong className="csch-cables-valeur">
                {[l.section === null ? 'section non calculée' : `${nombreFr(l.section)} mm²`,
                  l.longueur === null ? 'longueur non calculée' : `${nombreFr(l.longueur)} m`].join(' · ')}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Cartouche({ lignes }) {
  return (
    <section className="cel-section" data-testid="cal-schema-cartouche">
      <h2>Cartouche</h2>
      <dl className="csch-cartouche">
        {lignes.map((l) => (
          <div key={l.libelle}>
            <dt>{l.libelle}</dt>
            <dd>{l.valeur}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Les deux téléchargements du pied : le schéma unifilaire dessiné, en PDF A3 et en DXF (ACAL1508).
    Montés seulement quand le serveur a dessiné un schéma (ACAL1028 : absents, jamais grisés, sans `svg`). */
function Telechargements({ id, reference }) {
  const [enCours, setEnCours] = useState(null)
  const [erreurs, setErreurs] = useState(null)
  const telecharger = (cle, extension, appel, motifDuRefus) => {
    setErreurs(null)
    setEnCours(cle)
    appel(id, OPTIONS_TELECHARGEMENT)
      .then((reponse) => downloadBlob(reponse.data, nomFichierSchema(reference, extension)))
      .catch(async (err) => setErreurs(await motifDuRefus(err)))
      .finally(() => setEnCours(null))
  }
  const motifPdf = async (err) => (await erreurDeTelechargement(err, { delai: true })).map((d) => d.message)
  const motifDxf = async (err) => [await motifDuRefusDxf(err)]
  return (
    <div className="csch-pied">
      {erreurs && (
        <div role="alert" className="csch-pied-messages">
          {erreurs.map((m) => <p key={m}>{m}</p>)}
        </div>
      )}
      <div className="csch-pied-boutons">
        <BoutonOr plein disabled={enCours !== null}
          onClick={() => telecharger('pdf', 'pdf', calepinageApi.calepinages.sldPdf, motifPdf)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          {enCours === 'pdf' ? 'Préparation…' : 'Télécharger (PDF)'}
        </BoutonOr>
        <button type="button" className="csch-dxf" disabled={enCours !== null}
          onClick={() => telecharger('dxf', 'dxf', calepinageApi.calepinages.sldDxf, motifDxf)}>
          {enCours === 'dxf' ? '…' : 'DXF'}
        </button>
      </div>
    </div>
  )
}

export default function EtapeSchema({ calepinageId: id }) {
  const [parametres, setParametres] = useSearchParams()
  const { data: schema, loading, error } = useResource((p) => calepinageApi.calepinages.schemaUnifilaire(p), id,
    { select: (r) => r?.data ?? null, errorMessage: 'Schéma unifilaire indisponible.' })
  const { data: detail } = useResource((p) => calepinageApi.calepinages.get(p), id, { select: (r) => r?.data ?? null })
  const { data: resultat } = useResource((p) => calepinageApi.calepinages.resultat(p), id, { select: (r) => r?.data ?? null })
  // ACAL1831 — les tensions par chaîne du calepinage enregistré (lecture : rien n'est écrit) ; échec : pas de tension, sans toast.
  const { data: evaluation } = useResource((p) => calepinageApi.calepinages.evaluerElectrique(p, {}, { suppressErrorToast: true }), id, { select: (r) => r?.data ?? null })

  const [detaille, setDetaille] = useState(false)
  const balisage = renderTrustedSvg(schema?.svg)
  // F3 — le schéma EN BLOCS (maquette) à partir des données servies ; le SVG détaillé du serveur
  // reste consultable (« Schéma détaillé ») et c'est lui que livrent PDF et DXF.
  // LOT 6 — le document structuré `schema_electrique` (chaînes, batterie, côté réseau) quand le serveur le
  // sert ; sinon (serveur plus ancien) le plan composé des deux réponses, comme avant.
  const doc = schema?.schema_electrique ?? null
  const planDoc = planDepuisDocument(doc, schema?.edition?.libelles)
  const plan = avecTensionsFroides(avecRoles(planDoc ?? (balisage ? planSchemaEnBlocs(schema, resultat) : null)),
    evaluation?.chaines, planDoc ? 'chaine_affichee' : 'chaine')
  const motifCoteReseau = doc?.cote_reseau?.etat === 'a_calculer' ? doc.cote_reseau.motif : null
  const enBlocs = Boolean(plan) && !detaille
  const legende = enBlocs ? plan.legende : (balisage ? lignesLegende(schema.svg) : [])
  const cartouche = lignesCartouche(detail)
  const ouvrirOnglet = (onglet) => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, onglet)
    suivants.delete(PARAM_CHAMP)
    setParametres(suivants)
  }
  // Lot 22 (reprise 5ba094734) — « aucun panneau posé » : le lien ouvre l'étape Panneaux comme le rail
  // (`CoqueAtelier.choisirEtape` : son premier onglet, marqué « étape choisie » pour ne pas ouvrir la feuille « Avancé »).
  const allerAuxPanneaux = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, premierOngletEtape('panneaux'))
    suivants.delete(PARAM_CHAMP)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }

  return (
    <div className="csch-ecran" data-testid="csch-ecran">
      <PlancheSchema balisage={balisage} largeurDessin={enBlocs ? plan.largeur : null} hauteurDessin={enBlocs ? plan.hauteur : null} note={balisage ? phraseRaccordement(resultat) : null}
        dessin={enBlocs ? <SchemaEnBlocs plan={plan} onOuvrir={ouvrirOnglet}
          coteReseau={{ texte: motifCoteReseau ?? phraseCoteReseau(resultat), onOuvrir: resultat?.simule === true ? null : () => ouvrirOnglet('production') }} /> : null}
        actions={(
          <>
            {plan && (
              <button type="button" className="csch-retour" aria-pressed={detaille} data-testid="csch-detaille"
                onClick={() => setDetaille((d) => !d)}>
                {detaille ? 'Schéma en blocs' : 'Schéma détaillé'}
              </button>
            )}
            {/* l'onglet qui ouvre l'étape Électrique */}
            <button type="button" className="csch-retour" onClick={() => ouvrirOnglet('verdict-electrique')}>
              <Icone nom="retour" taille={18} epaisseur={2} />
              Raccordement
            </button>
          </>
        )}>
        {loading && <Spinner />}
        {!loading && error && <p role="alert" className="cel-refus">{error}</p>}
        {!loading && !error && <MotifsSchema donnees={schema} onPoserPanneaux={allerAuxPanneaux} />}
      </PlancheSchema>
      <DansPanneau>
        {/* Lot 40 (fidélité Schéma, point 7) — les sections du panneau espacées de 18 px (`Schema.dc.html`) : le portail
            n'est qu'UN enfant du corps du panneau, son écart ne les séparait pas. */}
        <div className="csch-panneau" data-testid="csch-panneau">
        {legende.length > 0 && <Legende lignes={legende} />}
        {doc && <Cables liaisons={doc.liaisons} normeAbsente={doc.calibres_masques === true} calepinageId={id} onTracer={() => ouvrirOnglet('cheminement-cables')} />}
        {cartouche.length > 0 && <Cartouche lignes={cartouche} />}
        <section className="csch-info">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></svg>
          <span>
            {enBlocs
              ? 'Le schéma se redessine quand le raccordement change. Cliquez sur un élément pour voir d’où vient sa valeur.'
              : 'Le schéma se redessine quand le raccordement change.'}
          </span>
        </section>
        </div>
      </DansPanneau>
      <PiedEtape>
        {balisage && <Telechargements id={id} reference={schema?.calepinage} />}
      </PiedEtape>
    </div>
  )
}
