/* ACAL (lot 90, B4) — ce que la révision a changé dans les lignes du devis, tel que le serveur le SERT avec la version créée
   (`revision.lignes_changees`, domain/revision_lignes.py : `{designation, avant, apres, variante}`). `avant` et `apres` sont des QUANTITÉS en
   texte ; `avant` vide : ligne ajoutée ; `apres` vide : ligne retirée ; `variante` : la seule option qui change. Rien n'est comparé ici.
   B37 — et ses avis : ce que la mise à jour n'a pas repris (`non_appliquees` : `{champ, raison}`, seule la phrase `raison` est
   dite, jamais le nom de code `champ`) et la simulation à relancer (`message_simulation`).
   B38 (C11) — `prix_avant` / `prix_apres` : prix unitaire HT remise déduite, « 10.00 / 12.00 » quand il y en a plusieurs ;
   `total` : `{avant, apres}` TTC de l'option recommandée. `avant` égal à `apres` : seul le prix change. */
import { formatMAD } from '../../lib/format'

const OPTIONS = { sans: ' (option sans batterie)', avec: ' (option avec batterie)' }
const dit = (valeur) => valeur != null && valeur !== ''
const enFrancais = (quantite) => String(quantite).replace('.', ',')
const etiquette = (avant, apres) => (!dit(avant) ? 'Ajoutée' : !dit(apres) ? 'Retirée' : 'Changée')

const enMAD = (prix) => (dit(prix) ? String(prix).split(' / ').map((p) => formatMAD(p)).join(' / ') : null)
const passage = (avant, apres) => (avant === apres ? avant : `${avant} → ${apres}`)

/** D-ACAL-387 — `motif` servi (« retirée : faisait double avec « … » ») : dit sous la ligne, sans redire « Retirée » que l'étiquette porte. */
function phraseDuMotif(motif) {
  const raison = String(motif ?? '').replace(/^retirée\s*:\s*/i, '').trim()
  return raison && raison[0].toUpperCase() + raison.slice(1)
}

/** « Quantité : 2 → 1 », « Prix unitaire HT : 10,00 MAD → 12,00 MAD » ; un seul côté quand la ligne n'existe que d'un côté. */
function phrasesDeLaLigne({ avant, apres, prix_avant: prixAvant, prix_apres: prixApres, motif }) {
  const deuxCotes = dit(avant) && dit(apres)
  const quantite = deuxCotes ? passage(enFrancais(avant), enFrancais(apres)) : enFrancais(dit(avant) ? avant : apres)
  const [pa, pb] = [enMAD(prixAvant), enMAD(prixApres)]
  const prix = pa && pb ? passage(pa, pb) : pa ?? pb
  return [phraseDuMotif(motif), `Quantité : ${quantite}`, prix && `Prix unitaire HT : ${prix}`].filter(Boolean)
}

/** Lot 92 (P8) — « <ligne> : gardée, à vérifier : peut faire double avec « … » » (brouillons.py, LIGNE_GARDEE_A_VERIFIER) : la ligne en
    tête, ce qu'on lui reproche dessous. Toute autre phrase du serveur est dite telle quelle. */
function Avis({ phrase }) {
  const [, ligne, doute] = /^(.+) : gardée, à vérifier : (.+)$/.exec(phrase) ?? []
  if (!ligne) return phrase
  return (<><strong>{ligne}</strong>{' : ligne gardée'}<span className="block">{doute[0].toUpperCase() + doute.slice(1)}</span></>)
}

/* L92K-1 — aucune hauteur limitée ici : deux listes à défilement propre cachaient 134 px d'avis et poussaient les boutons hors de
   l'écran. La fenêtre (`longue`, ConfirmProvider) porte le seul défilement. */
export default function ChangementsVersion({ changements, avis = [], total = null }) {
  return (
    <span className="block" data-zone="changements-version">
      {avis.length > 0 && (
        <span className="mb-3 block">
          <strong className="block">À vérifier dans la nouvelle version :</strong>
          {/* pb-1 : « Noto Sans Arabic », en tête de la pile, descend 4 px sous une ligne de 20 px là où elle est installée. */}
          <span role="list" aria-label="À vérifier" className="mt-1 block space-y-1 pb-1">
            {avis.map((phrase) => <span role="listitem" key={phrase} className="block"><Avis phrase={phrase} /></span>)}
          </span>
        </span>
      )}
      {changements.length > 0 && <Lignes changements={changements} />}
      {total && (
        <strong className="mt-3 block" data-zone="total-version">
          {total.avant === total.apres ? `Total TTC inchangé : ${formatMAD(total.apres)}`
            : `Total TTC : ${formatMAD(total.avant)} → ${formatMAD(total.apres)}`}
        </strong>
      )}
    </span>
  )
}

function Lignes({ changements }) {
  return (
    <span className="block">
      <span className="block">
        {changements.length === 1 ? 'Une ligne du devis a changé :' : `${changements.length} lignes du devis ont changé :`}
      </span>
      <span role="list" aria-label="Lignes changées" className="mt-2 block space-y-2">
        {changements.map((ligne, i) => (
          <span role="listitem" key={i /* lignes sans identifiant servi */} className="block">
            <strong>{etiquette(ligne.avant, ligne.apres)}</strong>
            {` : ${ligne.designation || 'ligne sans désignation'}${OPTIONS[ligne.variante] ?? ''}`}
            {phrasesDeLaLigne(ligne).map((phrase) => <span key={phrase} className="block">{phrase}</span>)}
          </span>
        ))}
      </span>
    </span>
  )
}
