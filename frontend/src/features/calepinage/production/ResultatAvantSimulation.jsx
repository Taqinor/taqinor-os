import { useState } from 'react'
import { Link } from 'react-router-dom'
import { destinationManque, estOnduleurNonDesigne, lienEtape, lienFicheProduit, sansDoublon } from './lienManque'
import { manqueClair } from './nomsPertes'
import { ongletParCle } from '../atelier/onglets'
import { CeQuiEstSur } from './ResultatIncomplet'
import { BoutonCalculer } from './PanneauProduction'
import { natureSimulation } from './chiffresServis'
import { champsFichePourType } from '../../../pages/stock/pvondFicheTechnique'

/* L'ÉTAT « PAS ENCORE SIMULÉ » (jamais lancé, ou calcul périmé) — même langage visuel que le résultat
   incomplet (ResultatsIncomplet.dc.html) : à gauche la carte sombre et le bouton de calcul (LE bouton
   existant `BoutonCalculer`, même requête, même suivi, mêmes refus), à droite « Pour un résultat complet »
   (lignes de `parcours.manque`, déjà fusionnées par le serveur : `nombre` = lignes identiques), dessous
   « Ce qui est déjà sûr ». Titres en clair (`MANQUES_CLAIRS`) ; la phrase servie se lit en infobulle du titre et
   dans la liste dépliée par « Voir les valeurs » (lot 41 : plus de « ? » par ligne, absent de la maquette).
   Aucune figure n'est écrite ici. */

const RANG = { bloquant: 0, a_regler: 1, info: 2 }
/* Ces deux lignes disent « lancez/relancez le calcul » : la carte sombre, à côté, porte déjà CE bouton — la liste
   ne garde que ce que l'utilisateur doit RENSEIGNER. */
const DOUBLON_DU_BOUTON = ['production_non_simulee', 'simulation_perimee']

/* ACAL1647 — la cause d'un calcul à refaire est CELLE QUE LE SERVEUR NOMME (`motif`, sans son préfixe technique) ;
   sans motif servi, aucune cause n'est écrite. */
function phraseCalculARefaire(motif) {
  const cause = typeof motif === 'string' ? motif.replace(/^simulation périmée\s*:\s*/i, '').trim() : ''
  if (!cause) return 'Le calcul n’est plus à jour : relancez-le pour retrouver la production.'
  return `${cause.charAt(0).toUpperCase()}${cause.slice(1)} : relancez le calcul pour retrouver la production.`
}

/* Lot 41 (maquette ResultatsIncomplet.dc.html : trois lignes, « Renseigner » seul) — au plus VISIBLES lignes ;
   le reste, et la phrase servie de chaque ligne (l'ancien « ? »), derrière UN « Voir les valeurs ». */
const VISIBLES = 3

function destination(calepinageId, m) {
  // ACAL1940 — aucun onduleur désigné : « Désigner » mène à l'étape Électrique, comme sur le résultat incomplet.
  if (estOnduleurNonDesigne(m)) return { to: lienEtape(calepinageId, 'electrique'), libelle: 'Désigner' }
  // R5B-N5 — la destination unique d'une ligne (lienManque.js)
  return { ...destinationManque(calepinageId, m), libelle: manqueClair(m).bouton }
}

const nombreDe = (m) => (Number(m?.nombre) > 1 ? Number(m.nombre) : 1)

/* Lot 41 — ACAL1623 sert une ligne `divers` par phrase différente, et T4-B4-007 leur donne un titre générique : neuf
   lignes « À vérifier : une valeur supposée par le calcul ». Elles deviennent UNE ligne qui dit combien (somme des
   `nombre` servis) ; dépliée, elle liste chaque phrase servie avec sa destination. Aucune phrase n'est retirée.
   R41-24 — même réunion pour les valeurs d'une fiche (`fiche_panneau`, `fiche_onduleur`), dès la première ligne. */
function regrouper(manque, code, minimum = 2) {
  const tous = manque.filter(({ m }) => m.code === code)
  if (tous.length < minimum) return manque
  return manque.flatMap((e) => {
    if (e.m.code !== code) return [e]
    return e === tous[0] ? [{ ...e, membres: tous.map((d) => d.m) }] : []
  })
}

/* R41-24 (rejeu 4) — les valeurs absentes d'une fiche se corrigent sur la fiche du produit, au catalogue : `/stock`
   (stock/module.config.jsx, seule route du catalogue — aucune `/stock/produits/:id`, cf. FichesIncompletes.jsx), où
   ProduitForm porte chaque valeur. UN lien par fiche, qui dit où il mène ; jamais « Paramètres > Données ».
   R42-11 (reste c) — le produit DÉSIGNÉ servi dans la cible (`produit_id`, `produit_nom`, parcours_guide._vers_la_fiche) :
   le lien ouvre SA fiche (`lienFicheProduit`, lu par StockList) et la nomme ; inconnu, le catalogue. */
const FICHES = { fiche_panneau: 'du panneau', fiche_onduleur: 'de l’onduleur' }
const CATALOGUE = '/stock'
/* Les clés de la fiche panneau dans l'ordre du formulaire du catalogue, lues là où il les déclare (même ordre que
   `parcours_guide._ORDRE_FICHE_PANNEAU`). Le serveur ne nomme aucun champ d'une fiche onduleur. */
const ORDRE_FICHE_PANNEAU = Object.keys(champsFichePourType('panneau', {}))
function versLaFiche(membres) {
  const cible = membres.map((x) => x?.cible).find((c) => c?.produit_id != null)
  if (!cible) return { to: CATALOGUE, nom: '' }
  // ACAL700 — plusieurs valeurs sur la même fiche : la première dans l'ordre de la FICHE, pas celui du calcul.
  const manquantes = new Set(membres.filter((x) => x?.cible?.produit_id === cible.produit_id).map((x) => x.cible.champ))
  return {
    to: lienFicheProduit(cible.produit_id, ORDRE_FICHE_PANNEAU.find((cle) => manquantes.has(cle))),
    nom: cible.produit_nom ? ` ${cible.produit_nom}` : '',
  }
}

/* Phrases servies identiques : UNE ligne, la somme des `nombre`. */
function regrouperLesPhrases(membres) {
  const parPhrase = new Map()
  for (const x of membres) {
    const cle = x.message || ''
    const g = parPhrase.get(cle) ?? { message: cle, nombre: 0, cibles: [] }
    g.nombre += nombreDe(x)
    g.cibles.push(x)
    parPhrase.set(cle, g)
  }
  return [...parPhrase.values()]
}

/* R41-24 — la destination EXACTE d'une supposition : jamais l'onglet Production nu (l'écran même, où le lien ne
   mène nulle part de visible) ; `null` sinon. */
function exacte(calepinageId, x) {
  const vers = destination(calepinageId, x)
  if (!vers.to || (x?.cible?.onglet === 'production' && !x?.cible?.champ)) return null
  return vers
}

const lieuDe = (x) => (x?.cible?.onglet === 'reglages' ? 'Réglages de la société' : ongletParCle(x?.cible?.onglet)?.libelle)
  || 'l’écran à compléter'

/* R41-17 / R41-24 — chaque phrase (une fois) sous LE premier écran exact qui la corrige ; UN lien par écran, au texte
   visible qui dit où il mène (« Ouvrir <écran> », numéroté s'il revient) et au nom accessible qui ajoute ses phrases.
   Les phrases sans écran exact viennent en dernier, sans lien. */
function rangerParEcran(calepinageId, membres) {
  const ecrans = new Map()
  const sans = { to: null, phrases: [] }
  for (const g of regrouperLesPhrases(membres)) {
    const x = g.cibles.find((c) => exacte(calepinageId, c))
    if (!x) {
      sans.phrases.push(g)
      continue
    }
    const vers = exacte(calepinageId, x)
    const e = ecrans.get(vers.to) ?? { ...vers, lieu: lieuDe(x), phrases: [] }
    e.phrases.push(g)
    ecrans.set(vers.to, e)
  }
  const vus = new Map()
  const liste = [...ecrans.values()].map((e) => {
    const base = `Ouvrir ${e.lieu}`
    const k = (vus.get(base) ?? 0) + 1
    vus.set(base, k)
    const libelle = k > 1 ? `${base} (${k})` : base
    return { ...e, libelle, nom: `${libelle} : ${e.phrases.map((g) => g.message).join(' ; ')}` }
  })
  return sans.phrases.length ? [...liste, sans] : liste
}

/* R42-11 (rejeu 6) — six « Renseigner » identiques. La maquette (ResultatsIncomplet.dc.html) écrit « Renseigner » seul
   sur ses trois lignes repliées : replié, le texte reste, le nom accessible dit où il mène et quelle ligne. Déplié, le
   texte VISIBLE le dit (« Ouvrir <écran> », comme les liens d'un groupe) ; « Désigner », « Voir les ombres » gardent le leur. */
const BOUTON_PAR_DEFAUT = manqueClair(null).bouton
function nommer(vers, m, titre, deplie) {
  if (vers.libelle !== BOUTON_PAR_DEFAUT) return { texte: vers.libelle }
  const ouvrir = `Ouvrir ${lieuDe(m)}`
  return deplie ? { texte: ouvrir, nom: `${ouvrir} : ${titre}` } : { texte: vers.libelle, nom: `${vers.libelle} : ${ouvrir} — ${titre}` }
}

const lienEcran = (e) => (
  <Link key={e.to} to={e.to} state={e.state} className="cal-resinc-bouton" data-testid="cal-avant-renseigner"
    aria-label={e.nom}>
    {e.libelle}
  </Link>
)

/* R41-24 — une fiche : UNE ligne, chaque valeur absente nommée une fois (les lignes du calcul ; à défaut, la phrase du
   contrôle électrique), UN lien vers le catalogue. */
function LigneFiche({ rang, m, membres, deplie }) {
  const de = FICHES[m.code]
  const calcul = membres.filter((x) => x.etape !== 'electrique')
  const valeurs = [...new Set((calcul.length ? calcul : membres).map((x) => x.message).filter(Boolean))]
  const n = calcul.length ? valeurs.length : 0
  const fiche = versLaFiche(membres)
  return (
    <li className="cal-resinc-ligne" data-testid="cal-avant-ligne" data-code={m.code}>
      <span className="cal-resinc-rang" aria-hidden="true">{rang}</span>
      <span className="cal-resinc-texte">
        <span className="cal-resinc-nom" title={valeurs.join(' ; ') || undefined}>{`Fiche ${de} à compléter`}</span>
        <span className="cal-resinc-raison">
          {n > 0 ? `${n} ${n > 1 ? 'valeurs manquent' : 'valeur manque'} sur sa fiche technique : le calcul ${n > 1 ? 'les' : 'la'} suppose ou s’arrête.`
            : 'Des valeurs manquent sur sa fiche technique : le calcul les suppose ou s’arrête.'}
        </span>
        {deplie && valeurs.map((v) => <span key={v} className="cal-resinc-raison" data-testid="cal-avant-servi">{v}</span>)}
      </span>
      <Link to={fiche.to} className="cal-resinc-bouton" data-testid="cal-avant-renseigner">
        {`Compléter la fiche ${de}${fiche.nom} dans le catalogue`}
      </Link>
    </li>
  )
}

function Ligne({ rang, m, membres = null, doublons = [], calepinageId, deplie }) {
  if (membres && FICHES[m.code]) return <LigneFiche rang={rang} m={m} membres={membres} deplie={deplie} />
  const { titre, ligne, technique } = manqueClair(membres
    ? { code: m.code, nombre: membres.reduce((s, x) => s + nombreDe(x), 0) } : m)
  const dites = [...new Set([technique, ...doublons.map((x) => manqueClair(x).technique)].filter(Boolean))]
  const vers = destination(calepinageId, m)
  const nom = nommer(vers, m, titre, deplie)
  const ecrans = membres ? rangerParEcran(calepinageId, membres) : []
  return (
    <li className="cal-resinc-ligne" data-testid="cal-avant-ligne" data-code={m.code}>
      <span className="cal-resinc-rang" aria-hidden="true">{rang}</span>
      <span className="cal-resinc-texte">
        <span className="cal-resinc-nom" title={dites.join(' ; ') || undefined}>{titre}</span>
        {ligne && <span className="cal-resinc-raison">{ligne}</span>}
        {deplie && dites.map((t) => <span key={t} className="cal-resinc-raison" data-testid="cal-avant-servi">{t}</span>)}
        {membres && deplie && ecrans.map((e) => (
          // Les phrases d'un même écran (« × n » quand le serveur en envoie plusieurs identiques), puis SON lien.
          <span key={e.to ?? 'sans-ecran'} className="flex items-center gap-3">
            <span className="cal-resinc-texte">
              {e.phrases.map((g) => (
                <span key={g.message} className="cal-resinc-raison">
                  <span data-testid="cal-avant-servi">{g.message}</span>
                  {g.nombre > 1 && ` × ${g.nombre}`}
                </span>
              ))}
            </span>
            {e.to && lienEcran(e)}
          </span>
        ))}
      </span>
      {!membres && (
        <Link to={vers.to} state={vers.state} className="cal-resinc-bouton" data-testid="cal-avant-renseigner"
          aria-label={nom.nom}>
          {nom.texte}
        </Link>
      )}
      {membres && !deplie && ecrans[0]?.to && lienEcran(ecrans[0])}
    </li>
  )
}

export default function ResultatAvantSimulation({
  calepinageId, data, parcours = null, intervalleMs = 2000, onTermine, enregistrerAvant = null, aDesRetouches = null, chiffreAffiche = false,
}) {
  const [deplie, setDeplie] = useState(false)
  const nature = natureSimulation(data)
  const perime = nature === 'simulation_perimee'
  const nonVerifiee = nature === 'simulation_non_verifiee' // R104-3-P50 : un chiffre ancien, sans empreinte
  const trie = (parcours?.manque ?? [])
    .filter((m) => !DOUBLON_DU_BOUTON.includes(m?.code))
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (RANG[a.m.gravite] ?? 2) - (RANG[b.m.gravite] ?? 2) || a.i - b.i)
  const manque = sansDoublon(Object.keys(FICHES).reduce((liste, code) => regrouper(liste, code, 1), regrouper(trie, 'divers')), (m) => destination(calepinageId, m).to)
  const vues = deplie ? manque : manque.slice(0, VISIBLES)
  const autres = manque.length - VISIBLES
  // « Voir les valeurs » n'existe que s'il cache quelque chose : des lignes, un groupe, ou la phrase servie d'une ligne.
  const aDeplier = autres > 0 || manque.some(({ m, membres }) => membres || manqueClair(m).technique)
  return (
    <div className="cal-resinc" data-testid="cal-avant-simulation" data-etat={perime ? 'perime' : 'jamais'}>
      <div className="cal-resinc-haut">
        <div className="cal-resinc-colonne">
        <section className="cal-res-tuile cal-resinc-plafond">
          <h1 className="cal-res-titre cal-resavant-titre" title={perime ? data?.motif || undefined : undefined}
            data-testid="cal-avant-titre">
            {perime ? 'Calcul à refaire' : nonVerifiee ? 'Simulation non vérifiée : relancez la simulation'
              : chiffreAffiche ? 'Simulation à lancer' : 'Production pas encore calculée'}
          </h1>
          <p className="cal-resinc-phrase" data-testid="cal-avant-phrase">
            {perime
              ? phraseCalculARefaire(data?.motif)
              : 'Le calcul estime ce que vos panneaux produiront chaque année, mois par mois, à partir de leur pose et du soleil du site.'}
          </p>
          <BoutonCalculer calepinageId={calepinageId} data={data} avertissements={[]} manque={[]}
            intervalleMs={intervalleMs} onTermine={onTermine} variante="carte"
            enregistrerAvant={enregistrerAvant} aDesRetouches={aDesRetouches} />
        </section>
        {/* Maquette v2 : « Ce qui est déjà sûr » en 2 × 2 tuiles sous la carte sombre, dans la colonne de 540 px. */}
        <CeQuiEstSur data={data} parcours={parcours} calepinageId={calepinageId} />
        </div>
        <section className="cal-res-carte" data-testid="cal-avant-liste">
          <h2 className="cal-res-titre">Pour un résultat complet</h2>
          {manque.length === 0
            ? <p className="cal-res-sourdine m-0">Rien d’autre à renseigner : vous pouvez lancer la simulation.</p>
            : (
              <ol className="cal-resinc-liste">
                {vues.map(({ m, i, membres, doublons }, k) => (
                  <Ligne key={`${m.code}-${m.cible?.onglet}-${m.cible?.champ}-${i}`} rang={k + 1} m={m} membres={membres}
                    doublons={doublons}
                    calepinageId={calepinageId} deplie={deplie} />
                ))}
                {aDeplier && (
                  <li className="cal-resinc-ligne cal-resinc-autres">
                    <span className="cal-resinc-texte">
                      <span className="cal-resinc-nom">
                        {deplie || autres <= 0 ? 'Ce que le calcul dit de chaque ligne' : `et ${autres} ${autres > 1 ? 'autres' : 'autre'}`}
                      </span>
                    </span>
                    <button type="button" className="cal-resinc-bouton" aria-expanded={deplie}
                      data-testid="cal-avant-aide" onClick={() => setDeplie((d) => !d)}>
                      {deplie ? 'Replier' : 'Voir les valeurs'}
                    </button>
                  </li>
                )}
              </ol>
            )}
        </section>
      </div>
    </div>
  )
}
