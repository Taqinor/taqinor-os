import { useState } from 'react'
import { Link } from 'react-router-dom'
import { destinationManque, estOnduleurNonDesigne, lienEtape } from './lienManque'
import { manqueClair } from './nomsPertes'
import { ongletParCle } from '../atelier/onglets'
import { CeQuiEstSur } from './ResultatIncomplet'
import { BoutonCalculer } from './PanneauProduction'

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
   `nombre` servis) ; dépliée, elle liste chaque phrase servie avec sa destination. Aucune phrase n'est retirée. */
function regrouperLesSupposees(manque) {
  const divers = manque.filter(({ m }) => m.code === 'divers')
  if (divers.length < 2) return manque
  return manque.flatMap((e) => {
    if (e.m.code !== 'divers') return [e]
    return e === divers[0] ? [{ ...e, membres: divers.map((d) => d.m) }] : []
  })
}

/* R41-17 — le nom accessible d'un lien dit où il mène : l'écran cible (table des onglets, ou « Réglages de la société »)
   puis la phrase servie de CETTE valeur ; jamais le nom d'un champ technique. Le texte visible reste le mot du bouton. */
function nomDuLien(libelle, m) {
  const onglet = m?.cible?.onglet
  const ou = onglet === 'reglages' ? 'Réglages de la société' : ongletParCle(onglet)?.libelle
  return [libelle, ou, m?.message].filter(Boolean).join(' : ')
}

/* Phrases servies identiques : UNE ligne, la somme des `nombre` ; chaque cible garde son lien. */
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

function Ligne({ rang, m, membres = null, calepinageId, deplie }) {
  const { titre, ligne, technique } = manqueClair(membres
    ? { code: m.code, nombre: membres.reduce((s, x) => s + nombreDe(x), 0) } : m)
  const vers = destination(calepinageId, m)
  const lien = (cible) => (
    <Link to={cible.to} state={cible.state} className="cal-resinc-bouton" data-testid="cal-avant-renseigner">
      {cible.libelle}
    </Link>
  )
  return (
    <li className="cal-resinc-ligne" data-testid="cal-avant-ligne" data-code={m.code}>
      <span className="cal-resinc-rang" aria-hidden="true">{rang}</span>
      <span className="cal-resinc-texte">
        <span className="cal-resinc-nom" title={technique || undefined}>{titre}</span>
        {ligne && <span className="cal-resinc-raison">{ligne}</span>}
        {technique && deplie && <span className="cal-resinc-raison" data-testid="cal-avant-servi">{technique}</span>}
        {membres && deplie && regrouperLesPhrases(membres).map((g) => (
          // Une phrase servie, UNE ligne (« × n » quand le serveur en envoie plusieurs identiques) ; un lien par cible.
          <span key={g.message} className="flex items-center gap-3">
            <span className="cal-resinc-texte">
              <span className="cal-resinc-raison">
                <span data-testid="cal-avant-servi">{g.message}</span>
                {g.nombre > 1 && ` × ${g.nombre}`}
              </span>
            </span>
            {g.cibles.map((x, j) => {
              const cible = destination(calepinageId, x)
              if (!cible.to) return null
              return (
                <Link key={`${x.cible?.onglet}-${x.cible?.champ}-${j}`} to={cible.to} state={cible.state}
                  className="cal-resinc-bouton" data-testid="cal-avant-renseigner" aria-label={nomDuLien(cible.libelle, x)}>
                  {cible.libelle}
                </Link>
              )
            })}
          </span>
        ))}
      </span>
      {!(membres && deplie) && lien(vers)}
    </li>
  )
}

export default function ResultatAvantSimulation({
  calepinageId, data, parcours = null, intervalleMs = 2000, onTermine, enregistrerAvant = null, aDesRetouches = null,
}) {
  const [deplie, setDeplie] = useState(false)
  const perime = data?.simulation_perimee === true
  const manque = regrouperLesSupposees((parcours?.manque ?? [])
    .filter((m) => !DOUBLON_DU_BOUTON.includes(m?.code))
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (RANG[a.m.gravite] ?? 2) - (RANG[b.m.gravite] ?? 2) || a.i - b.i))
  const vues = deplie ? manque : manque.slice(0, VISIBLES)
  const autres = manque.length - VISIBLES
  // « Voir les valeurs » n'existe que s'il cache quelque chose : des lignes, un groupe, ou la phrase servie d'une ligne.
  const aDeplier = autres > 0 || manque.some(({ m, membres }) => membres || manqueClair(m).technique)
  return (
    <div className="cal-resinc" data-testid="cal-avant-simulation" data-etat={perime ? 'perime' : 'jamais'}>
      <div className="cal-resinc-haut">
        <section className="cal-res-tuile cal-resinc-plafond">
          <h1 className="cal-res-titre cal-resavant-titre" title={perime ? data?.motif || undefined : undefined}
            data-testid="cal-avant-titre">
            {perime ? 'Calcul à refaire' : 'Production pas encore calculée'}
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
        <section className="cal-res-carte" data-testid="cal-avant-liste">
          <h2 className="cal-res-titre">Pour un résultat complet</h2>
          {manque.length === 0
            ? <p className="cal-res-sourdine m-0">Rien d’autre à renseigner : vous pouvez lancer la simulation.</p>
            : (
              <ol className="cal-resinc-liste">
                {vues.map(({ m, i, membres }, k) => (
                  <Ligne key={`${m.code}-${m.cible?.onglet}-${m.cible?.champ}-${i}`} rang={k + 1} m={m} membres={membres}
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
      <CeQuiEstSur data={data} parcours={parcours} calepinageId={calepinageId} />
    </div>
  )
}
