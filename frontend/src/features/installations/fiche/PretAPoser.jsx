import Carte from '../coque/Carte'
import { formatNumber, toNumber } from '../../../lib/format'

/* ACHT1202 — carte « Prêt à poser ? N sur M » (maquette Fiche). Composant de
   présentation pur : rend les points SERVIS par `pret_a_poser` (contrat
   chantier_pret_a_poser.json), dans leur ordre, sans en ajouter ni en retirer.
   Aucun nombre en dur : le compteur est celui du serveur (à défaut, les points
   vrais sur les points servis). L'état ne passe jamais par la couleur seule :
   coche ou rond (forme différente, nommés « fait » / « à faire ») et, pour un
   point à faire sans valeur, le mot « en attente ». `valeur` nulle sur un point
   fait (acompte masqué au technicien) : rien n'est affiché, aucun chiffre inventé.
   Pas des lignes : 27 px (maquette) = interligne explicite de 18 px + écart de 9 px. */

const MONTANT = /^-?\d+(\.\d+)?$/

function texteValeur(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return null
  if (typeof valeur === 'string' && MONTANT.test(valeur)) {
    const entier = Number.isInteger(toNumber(valeur))
    // Espace insécable pleine chasse (l'espace fine d'Intl colle les milliers).
    return `${formatNumber(valeur, { decimals: entier ? 0 : 2 }).replace(/\u202f/g, '\u00a0')} DH`
  }
  return String(valeur)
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

export default function PretAPoser({ pretAPoser = null }) {
  const points = Array.isArray(pretAPoser?.points) ? pretAPoser.points : []
  const fait = Number.isInteger(pretAPoser?.nombre_ok) ? pretAPoser.nombre_ok : points.filter((p) => p?.ok === true).length
  const total = Number.isInteger(pretAPoser?.total) ? pretAPoser.total : points.length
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
              </li>
            )
          })}
        </ul>
      )}
    </Carte>
  )
}
