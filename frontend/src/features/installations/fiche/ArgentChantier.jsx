import Carte from '../coque/Carte'
import { formatNumber, toNumber } from '../../../lib/format'

/* ACHT1203 — carte « L'argent » (maquette Fiche). Composant de présentation pur :
   rend exactement la réponse `argent` (contrat chantier_argent.json). Aucun
   montant calculé ici (le reste est servi) ; seule la barre lit encaissé / vendu.
   Toute valeur nulle dit « à renseigner », jamais 0. Le bloc `cout` (seule
   exception à « aucun prix d'achat ») n'est rendu que si la clé est servie ;
   aucune marge. Pas de réponse, ou refus (403 : `{detail}`) : rien n'est rendu. */

const A_RENSEIGNER = 'à renseigner'
const PETIT = { fontSize: 12, color: 'var(--ch-texte-3)' }

function nombre(valeur) {
  const n = toNumber(valeur)
  if (n === null) return null
  // Espace insécable pleine chasse : l'espace fine (U+202F) d'Intl colle les milliers à l'écran.
  return formatNumber(n, { decimals: Number.isInteger(n) ? 0 : 2 }).replace(/\u202f/g, '\u00a0')
}
const enDH = (valeur) => (nombre(valeur) ? `${nombre(valeur)} DH` : A_RENSEIGNER)

function Montant({ libelle, valeur }) {
  const texte = nombre(valeur)
  return (
    <div style={{ flex: 1 }} data-montant={libelle}>
      <span style={{ display: 'block', ...PETIT }}>{libelle}</span>
      {texte ? (
        <><span style={{ font: '700 24px/1.2 var(--ch-police-titre)', letterSpacing: '-0.02em' }}>{texte}</span>{' '}
          <span style={PETIT}>DH</span></>
      ) : <span style={{ fontSize: 14, color: 'var(--ch-texte-3)' }}>{A_RENSEIGNER}</span>}
    </div>
  )
}

// « à facturer » est un lien (maquette, bleu) quand l'appelant sait où facturer
// (`facturer` = {href, onClick} : la vente du devis lié) ; sinon le mot reste en gras.
function AFacturer({ facturer }) {
  if (!facturer?.href) return <strong style={{ color: 'var(--ch-texte-1)' }}>à facturer</strong>
  const clic = (e) => {
    if (!facturer.onClick || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    facturer.onClick()
  }
  return <a className="ch-argent__facturer" href={facturer.href} onClick={clic}>à facturer</a>
}

// Libellés de tranche connus du serveur (ventes, TRANCHE_LABELS) dits en phrase
// derrière le pourcentage (maquette « 40 % à la livraison du matériel »).
const SUITE_DU_POURCENTAGE = {
  'Livraison du matériel': 'à la livraison du matériel',
  'Mise en service': 'à la mise en service',
  'Réception définitive': 'à la réception définitive',
  Commande: 'à la commande',
  Acompte: "d'acompte",
  Solde: 'de solde',
}

// ACHT1510 — le pourcentage est servi à part ; il n'est pas redit quand le
// libellé le porte déjà (« 40 % à la livraison du matériel »).
function texteEcheance(echeance) {
  const libelle = echeance?.libelle || null
  const part = Number.isInteger(echeance?.pourcentage) ? `${echeance.pourcentage}\u00a0%` : null
  if (!libelle) return part || A_RENSEIGNER
  if (!part || /\d\s*%/.test(libelle)) return libelle
  return Object.hasOwn(SUITE_DU_POURCENTAGE, libelle)
    ? `${part} ${SUITE_DU_POURCENTAGE[libelle]}` : `${part} · ${libelle}`
}

export default function ArgentChantier({ argent = null, facturer = null }) {
  if (!argent || typeof argent !== 'object' || !('vendu_ttc' in argent)) return null
  const vendu = toNumber(argent.vendu_ttc)
  const encaisse = toNumber(argent.encaisse_ttc)
  const part = vendu > 0 && encaisse !== null ? Math.min(100, Math.max(0, Math.round((encaisse / vendu) * 100))) : null
  const echeance = argent.prochaine_echeance
  const cout = argent.cout
  return (
    <Carte titre="L'argent" className="ch-argent">
      <div style={{ display: 'flex', gap: 18 }}>
        <Montant libelle="Vendu" valeur={argent.vendu_ttc} />
        <Montant libelle="Encaissé" valeur={argent.encaisse_ttc} />
        <Montant libelle="Reste" valeur={argent.reste_ttc} />
      </div>
      {part !== null ? (
        <div role="img" aria-label={`${part} % encaissé`} style={{ marginTop: 12, height: 6, borderRadius: 3,
          background: 'var(--ch-surface-2)', overflow: 'hidden' }}>
          <div style={{ width: `${part}%`, height: '100%', borderRadius: 3, background: 'var(--ch-ok)' }} />
        </div>
      ) : null}
      <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--ch-texte-2)' }}>
        {'Prochaine échéance : '}
        {texteEcheance(echeance)}
        {echeance?.a_facturer === true ? <>, <AFacturer facturer={facturer} /></> : null}
        {echeance?.brouillon_a_mettre_a_jour === true ? ' (brouillon à mettre à jour)' : null}.
      </p>
      {cout && typeof cout === 'object' ? (
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ch-texte-3)' }} data-cout="">
          {`Coût prévu ${enDH(cout.prevu)} · dépensé à ce jour ${enDH(cout.depense)} `}
          <span style={{ whiteSpace: 'nowrap' }}>(vous seul le voyez)</span>
        </p>
      ) : null}
    </Carte>
  )
}
