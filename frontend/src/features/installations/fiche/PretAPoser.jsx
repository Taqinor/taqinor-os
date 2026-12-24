import Carte from '../coque/Carte'
import { formatNumber, toNumber } from '../../../lib/format'
import { dateCourte } from './dates'

/* ACHT1202 — carte « Prêt à poser ? N sur M » (maquette Fiche). Composant de
   présentation pur : rend les points SERVIS par `pret_a_poser` (contrat
   chantier_pret_a_poser.json), dans leur ordre, sans en ajouter ni en retirer.
   Aucun nombre en dur : le compteur est celui du serveur (à défaut, les points
   vrais sur les points servis). L'état ne passe jamais par la couleur seule :
   coche ou rond (forme différente, nommés « fait » / « à faire ») et, pour un
   point à faire sans valeur, le mot « en attente ». `valeur` nulle sur un point
   fait (acompte masqué au technicien) : rien n'est affiché, aucun chiffre inventé.
   ACHT1902 — « Le client a confirmé » : cinquième ligne de la maquette, lue sur
   `confirmation` (contrat chantier_confirmation_date_pose.json) tant que
   `pret_a_poser` ne la sert pas lui-même ; elle compte alors dans « N sur M ».
   Pas des lignes : 27 px (maquette) = interligne explicite de 18 px + écart de 9 px. */

const MONTANT = /^-?\d+(\.\d+)?$/
// Le point d'une abréviation de mois (« 23 déc. ») n'est pas un point de phrase.
const MOIS_ABREGE = /(?<!\p{L})(janv|févr|avr|juil|sept|oct|nov|déc)\.$/iu

function texteValeur(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return null
  if (typeof valeur === 'string' && MONTANT.test(valeur)) {
    const entier = Number.isInteger(toNumber(valeur))
    // Espace insécable pleine chasse (l'espace fine d'Intl colle les milliers).
    return `${formatNumber(valeur, { decimals: entier ? 0 : 2 }).replace(/\u202f/g, '\u00a0')} DH`
  }
  // « 28 déc. · Équipe Hamza » → « 28 déc. · Hamza » (maquette) ; « Équipe 2 » garde son mot.
  const texte = String(valeur).replace(/ · Équipe (?=\p{L})/u, ' · ')
  return MOIS_ABREGE.test(texte) ? texte : texte.replace(/\.$/, '')
}

const coche = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ch-ok)" strokeWidth="2.6"
    strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="fait" style={{ flex: 'none' }}>
    <path d="M20 6L9 17l-5-5" />
  </svg>
)
const rond = (
  <span role="img" aria-label="à faire" style={{ flex: 'none', width: 14, height: 14, margin: '0 2px', boxSizing: 'border-box',
    borderRadius: 7, border: '2px solid var(--ch-or)' }} />
)

const LE_CLIENT_A_CONFIRME = 'Le client a confirmé'

// Rien à confirmer (`sans_objet` : pas de date, pose commencée, annulé) : aucune ligne.
function pointDuClient(c) {
  if (!['a_confirmer', 'confirmee', 'autre_date_proposee'].includes(c?.etat)) return null
  const ok = c.etat === 'confirmee'
  const le = ok ? dateCourte(c.confirmee_le) : dateCourte(c.date_proposee)
  const canal = c.canal === 'telephone' ? 'au téléphone' : 'par son lien'
  let valeur = null
  if (ok) valeur = [canal, le].filter(Boolean).join(' · ')
  else if (c.etat === 'autre_date_proposee') valeur = le ? `propose le ${le}` : 'propose une autre date'
  return { cle: 'confirmation_client', ok, libelle: LE_CLIENT_A_CONFIRME, valeur }
}

// « Non concerné » est aussi la valeur de départ du régime : quand la fiche suggère une
// déclaration (`regime_suggere` servi), personne n'a tranché. Rien n'est coché en vert.
const aTrancher = (p, suggere) => p?.cle === 'dossier_82_21' && p.ok === true
  && /^non concerné\.?$/i.test(String(p.valeur ?? '').trim())
  && Boolean(suggere?.code) && suggere.code !== 'non_concerne'

// T7-5 — point matériel acquis SANS nombre : le serveur n'a compté aucun article
// (`comptes_materiel` : liste vide, faite de prestations ou de lignes libres). Jamais
// « Matériel complet » : rien à livrer si toute la liste est au catalogue, sinon liste à renseigner.
const sansArticle = (p) => p?.cle === 'materiel' && p.ok === true && texteValeur(p.valeur) === null
const direMateriel = (p, bom) => (Array.isArray(bom) && bom.length > 0 && bom.every((l) => l?.produit_id)
  ? { ...p, libelle: 'Aucun matériel à livrer' } : { ...p, ok: false, libelle: 'Liste du matériel', valeur: 'à renseigner' })

export default function PretAPoser({ pretAPoser = null, bom = null, regimeSuggere = null, confirmation = null, onConfirmer, occupe = false, refus = null }) {
  const recus = Array.isArray(pretAPoser?.points) ? pretAPoser.points : []
  const servis = recus.map((p) => (aTrancher(p, regimeSuggere) ? { ...p, ok: false, valeur: 'à renseigner' }
    : sansArticle(p) ? direMateriel(p, bom) : p))
  const decoches = recus.filter((p, i) => p?.ok === true && servis[i].ok === false).length
  const dejaServi = servis.some((p) => p?.libelle === LE_CLIENT_A_CONFIRME)
  const client = pretAPoser && !dejaServi ? pointDuClient(confirmation) : null
  const points = client ? [...servis, client] : servis
  const fait = Number.isInteger(pretAPoser?.nombre_ok) ? pretAPoser.nombre_ok - decoches + (client?.ok ? 1 : 0)
    : points.filter((p) => p?.ok === true).length
  const total = Number.isInteger(pretAPoser?.total) ? pretAPoser.total + (client ? 1 : 0) : points.length
  const peutCocher = Boolean(onConfirmer) && confirmation?.peut_confirmer === true && confirmation.etat !== 'confirmee'
  return (
    <Carte titre="Prêt à poser ?" compteur={pretAPoser ? { fait, total } : null} className="ch-pret">
      {points.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ch-texte-3)' }}>À renseigner</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 9, fontSize: 14, lineHeight: '18px' }}>
          {points.map((point, i) => {
            const ok = point?.ok === true
            const valeur = texteValeur(point?.valeur) ?? (ok ? null : 'en attente')
            return (
              <li key={point?.cle || i} data-cle={point?.cle} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {ok ? coche : rond}
                <span style={{ flex: 1, fontWeight: ok ? undefined : 600 }}>{point?.libelle || 'À renseigner'}</span>
                {valeur ? (
                  <span style={ok ? { color: 'var(--ch-texte-3)', fontSize: 13 }
                    : { color: 'var(--ch-or-texte)', fontSize: 13, fontWeight: 600 }}>{valeur}</span>
                ) : null}
                {peutCocher && point?.libelle === LE_CLIENT_A_CONFIRME ? (
                  <button type="button" className="ch-pret__noter" onClick={onConfirmer} disabled={occupe}
                    aria-label="Noter que le client a confirmé au téléphone">Noter l’appel</button>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {refus ? <p role="alert" className="ch-fiche__refus">{refus}</p> : null}
    </Carte>
  )
}
