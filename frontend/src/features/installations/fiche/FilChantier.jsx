import { useState } from 'react'

/* ACHT1201 — « Le fil du chantier » (maquette Fiche). Présentation pure : rend
   le fil servi (contrat chantier_fil.json), du plus récent au plus ancien ;
   aucune entrée n'est fabriquée ici. Un compteur absent (`materiel: null`)
   n'affiche aucun nombre (jamais 0 / 0). Une date à minuit local (paiement,
   commande) s'affiche sans heure. Couleurs par jetons --ch-* seulement. */

const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
// Filtre → genres gardés ; `null` = le filtre ne trie pas le fil (l'appelant
// mène à l'onglet concerné : documents, plan de pose, tout le détail).
const GENRES_DU_FILTRE = { materiel: ['materiel'], photos: ['photo'] }

// Jour et heure LUS dans la chaîne servie (heure locale du chantier), jamais
// recalculés dans le fuseau du navigateur.
function dateDuFil(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''))
  if (!m) return { jour: 'Date à renseigner', heure: null }
  const [, a, mo, j, h, mi] = m
  const semaine = JOURS[new Date(Date.UTC(+a, +mo - 1, +j)).getUTCDay()]
  const jour = `${semaine} ${+j === 1 ? '1er' : +j}`
  return { jour, heure: h === '00' && mi === '00' ? null : `${h}:${mi}` }
}

const instant = (e) => {
  const t = Date.parse(e.date_heure)
  return Number.isNaN(t) ? -Infinity : t
}

const styles = {
  tete: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  titre: { margin: 0, font: '600 18px/1.2 var(--ch-police-titre)', letterSpacing: '-0.01em', marginRight: 'auto' },
  puce: (actif) => ({
    minHeight: 'var(--ch-cible)', display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 17,
    border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600,
    background: actif ? 'var(--ch-navy)' : 'var(--ch-fond)', color: actif ? 'var(--ch-navy-texte)' : 'var(--ch-texte-1)',
  }),
  note: {
    marginTop: 14, minHeight: 52, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10,
    padding: '0 4px 0 14px', borderRadius: 13, background: 'var(--ch-fond)', color: 'var(--ch-texte-3)',
  },
  champ: { flex: 1, minWidth: 0, minHeight: 'var(--ch-cible)', border: 0, outline: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 14, color: 'var(--ch-texte-1)' },
  noter: { minHeight: 'var(--ch-cible)', padding: '0 14px', border: 0, borderRadius: 9, background: 'var(--ch-navy)', color: 'var(--ch-navy-texte)', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
  liste: { listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column' },
  entree: (dernier) => ({ display: 'flex', gap: 14, padding: '13px 0', borderBottom: dernier ? 0 : '1px solid var(--ch-filet)' }),
  date: { flex: 'none', width: 64, fontSize: 12, color: 'var(--ch-texte-3)', paddingTop: 2 },
  detail: (genre) => ({ display: 'block', marginTop: 2, fontSize: 13, color: genre === 'message_client' ? 'var(--ch-or-texte)' : 'var(--ch-texte-2)' }),
  vide: { margin: '16px 0', fontSize: 14, color: 'var(--ch-texte-2)' },
  suite: { margin: '12px 0 16px', minHeight: 'var(--ch-cible)', padding: '0 14px', border: 0, borderRadius: 11, background: 'var(--ch-surface-2)', color: 'var(--ch-texte-2)', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
}

function Puce({ code, libelle, nombre, couleur, filtre, onFiltre }) {
  return (
    <button type="button" className="ch-fil__puce" aria-pressed={filtre === code}
            style={styles.puce(filtre === code)} onClick={() => onFiltre?.(filtre === code ? null : code)}>
      {libelle}
      {nombre != null ? <span style={{ marginLeft: 6, color: filtre === code ? 'inherit' : couleur }}>{nombre}</span> : null}
    </button>
  )
}

export default function FilChantier({ fil, onNoter, filtre = null, onFiltre, onVoirPlus }) {
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const compteurs = fil?.compteurs || {}
  const mat = compteurs.materiel
  const genres = GENRES_DU_FILTRE[filtre]
  const entrees = [...(fil?.entrees || [])]
    .filter((e) => !genres || genres.includes(e.genre))
    .sort((a, b) => instant(b) - instant(a))
  const puce = { filtre, onFiltre }

  const noter = async (ev) => {
    ev.preventDefault()
    const t = texte.trim()
    if (!t || envoi) return
    setEnvoi(true)
    try {
      await onNoter(t)
      setTexte('')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="ch-carte ch-fil" aria-label="Le fil du chantier">
      <div style={styles.tete}>
        <h2 style={styles.titre}>Le fil du chantier</h2>
        <Puce code="materiel" libelle="Matériel" couleur="var(--ch-ok)" {...puce}
              nombre={mat && Number.isInteger(mat.recu) && Number.isInteger(mat.total) ? `${mat.recu} / ${mat.total}` : null} />
        <Puce code="photos" libelle="Photos" couleur="var(--ch-texte-3)" nombre={Number.isInteger(compteurs.photos) ? compteurs.photos : null} {...puce} />
        <Puce code="documents" libelle="Documents" couleur="var(--ch-texte-3)" nombre={Number.isInteger(compteurs.documents) ? compteurs.documents : null} {...puce} />
        <Puce code="plan" libelle="Plan de pose" {...puce} />
        <Puce code="detail" libelle="Tout le détail" {...puce} />
      </div>
      {onNoter ? (
        <form noValidate onSubmit={noter} style={styles.note}>
          <input aria-label="Écrire une note sur ce chantier" placeholder="Écrire une note…" style={styles.champ}
                 value={texte} onChange={(e) => setTexte(e.target.value)} />
          <button type="submit" className="ch-fil__noter" style={styles.noter} disabled={envoi || !texte.trim()}>Noter</button>
        </form>
      ) : null}
      {entrees.length === 0 ? (
        <p style={styles.vide}>{filtre && genres ? 'Rien de ce genre dans le fil pour l’instant.' : 'Rien dans le fil pour l’instant : les notes, le matériel, les paiements et les visites s’y inscriront.'}</p>
      ) : (
        <ol style={styles.liste}>
          {entrees.map((e, i) => {
            const { jour, heure } = dateDuFil(e.date_heure)
            const ligne = [e.detail, e.auteur ? `par ${e.auteur}` : null].filter(Boolean).join(' · ')
            return (
              <li key={e.id} data-genre={e.genre} style={styles.entree(i === entrees.length - 1)}>
                <span style={styles.date}>{jour}{heure ? <><br />{heure}</> : null}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{e.titre}</span>
                  {ligne ? <span style={styles.detail(e.genre)}>{ligne}</span> : null}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {Number.isInteger(fil?.suite) && fil.suite > 0 ? (
        onVoirPlus ? (
          <button type="button" className="ch-fil__suite" style={styles.suite} onClick={() => onVoirPlus((fil.page || 1) + 1)}>
            {`Voir plus (+${fil.suite})`}
          </button>
        ) : <p style={{ ...styles.suite, background: 'transparent', cursor: 'auto', padding: 0 }}>{`+${fil.suite} plus ancienne${fil.suite > 1 ? 's' : ''}`}</p>
      ) : null}
    </section>
  )
}
