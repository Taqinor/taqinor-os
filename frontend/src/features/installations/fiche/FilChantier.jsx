import { useEffect, useRef, useState } from 'react'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { VignettesServies } from './PhotoServie'
import { direEntree } from './phrases'
import { estMessageClient } from './messageClient'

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

// Passe 2 bureau — une date ISO brute servie dans un titre ou un détail
// (« Date de pose prévue : — → 2026-12-21 ») est dite en mots ; rien d'autre ne change.
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
// « au lieu du 26 déc.. » : le point du mois abrégé finit déjà la phrase (« … » n'est pas touché).
const POINT_DOUBLE = /(?<!\p{L})(janv|févr|avr|juil|sept|oct|nov|déc)\.\.(?!\.)/giu
const lisible = (t) => (typeof t === 'string'
  ? t.replace(POINT_DOUBLE, '$1.').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (s, a, m, j) => (MOIS[+m - 1] && +j >= 1 && +j <= 31 ? `${+j === 1 ? '1er' : +j} ${MOIS[+m - 1]} ${a}` : s))
  : t)
// Compteur de la pastille Matériel : celui du fil, à défaut celui que sert
// « Prêt à poser » (point `materiel`, forme « n / m ») ; sinon aucun nombre.
const compteurMateriel = (mat, servi) => {
  if (mat && Number.isInteger(mat.recu) && Number.isInteger(mat.total)) return `${mat.recu} / ${mat.total}`
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(typeof servi === 'string' ? servi : '')
  return m ? `${+m[1]} / ${+m[2]}` : null
}

// Maquette : deux vignettes puis « +7 ». Le total est celui que dit le titre servi
// (« 9 photos ajoutées »), sans celles que le détail dit parties (« dont 2 retirées depuis ») ;
// à défaut, celui des vignettes. Trois photos ou moins : toutes.
const photosDe = (e) => {
  const ajoutees = Number(/^(\d+) photos?(?!\p{L})/u.exec(e.titre ?? '')?.[1] ?? 0)
  const retirees = Number(/^dont (\d+) retirées? depuis/u.exec(e.detail ?? '')?.[1] ?? 0)
  const total = Math.max(ajoutees - retirees, e.vignettes.length)
  const montrees = e.vignettes.slice(0, total > Math.min(3, e.vignettes.length) ? 2 : 3)
  return { vignettes: montrees, reste: total - montrees.length }
}

const instant = (e) => {
  const t = Date.parse(e.date_heure)
  return Number.isNaN(t) ? -Infinity : t
}

const styles = {
  tete: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  titre: { margin: 0, font: '600 18px/1.2 var(--ch-police-titre)', letterSpacing: '-0.01em', marginRight: 'auto' },
  // Pastille de 34 px comme la maquette ; la cible tactile de 44 px est
  // portée par .ch-fil__puce::after (62-fiche.css).
  puces: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, margin: 0 },
  puce: (actif) => ({
    position: 'relative', height: 34, boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 17,
    border: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600,
    background: actif ? 'var(--ch-navy)' : 'var(--ch-fond)', color: actif ? 'var(--ch-navy-texte)' : 'var(--ch-texte-1)',
  }),
  note: {
    marginTop: 14, minHeight: 48, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10,
    padding: '0 8px 0 14px', borderRadius: 13, background: 'var(--ch-fond)', color: 'var(--ch-texte-3)',
  },
  champ: { flex: 1, minWidth: 0, minHeight: 'var(--ch-cible)', border: 0, outline: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 14, color: 'var(--ch-texte-1)' },
  noter: { position: 'relative', height: 34, padding: '0 14px', border: 0, borderRadius: 9, background: 'var(--ch-navy)', color: 'var(--ch-navy-texte)', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
  liste: { listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column' },
  // Interligne explicite (1.3) : la valeur « normal » de la pile de polices
  // (Noto Sans Arabic en tête) donne ~2 × 12 px par ligne, d'où 86 px au lieu
  // des 64 px de la maquette. Jour et heure restent sur deux lignes.
  entree: (dernier) => ({ display: 'flex', gap: 14, padding: '13px 0', lineHeight: 1.3, borderBottom: dernier ? 0 : '1px solid var(--ch-filet)' }),
  date: { flex: 'none', width: 64, fontSize: 12, lineHeight: 1.3, color: 'var(--ch-texte-3)', paddingTop: 2 },
  detail: (message) => ({ display: 'block', marginTop: 2, fontSize: 13, color: message ? 'var(--ch-or-texte)' : 'var(--ch-texte-2)' }),
  // Maquette : vignettes de 44 px à droite de l'entrée, écart 4 px.
  vignettes: { flex: 'none', display: 'flex', gap: 4, alignSelf: 'flex-start' },
  vignette: { width: 44, height: 44, objectFit: 'cover', borderRadius: 8, background: 'var(--ch-surface-2)' },
  depot: { margin: '6px 0 0', fontSize: 13, color: 'var(--ch-texte-2)' },
  vide: { margin: '16px 0', fontSize: 14, color: 'var(--ch-texte-2)' },
  erreur: { margin: '0 0 16px', fontSize: 13, color: 'var(--ch-refus)' },
  suite: { margin: '12px 0 16px', minHeight: 'var(--ch-cible)', padding: '0 14px', border: 0, borderRadius: 11, background: 'var(--ch-surface-2)', color: 'var(--ch-texte-2)', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
}

// Deux usages : filtre du fil (`onFiltre`, bouton à bascule) ou, dans la fiche,
// lien vers l'onglet de « Tout le détail » qui porte le sujet (`onPastille`).
function Puce({ code, libelle, nombre, couleur, filtre, onFiltre, onPastille }) {
  const actif = !onPastille && filtre === code
  const clic = onPastille ? () => onPastille(code) : () => onFiltre?.(filtre === code ? null : code)
  return (
    <button type="button" className="ch-fil__puce" aria-pressed={onPastille ? undefined : actif}
            style={styles.puce(actif)} onClick={clic}>
      {libelle}
      {nombre != null ? <>{' '}<span style={{ marginLeft: 6, color: actif ? 'inherit' : couleur }}>{nombre}</span></> : null}
    </button>
  )
}

export default function FilChantier({ fil, onNoter, onDeposer, filtre = null, onFiltre, onPastille, onVoirPlus, materielPret = null, enTete = null, vendeur = null, onSaisie, etat = 'pret', onReessayer }) {
  const [texte, setTexte] = useState('')
  const isMobile = useIsMobile()
  const [envoi, setEnvoi] = useState(false)
  const [erreurNote, setErreurNote] = useState(null)
  // L'appelant sait qu'une note est en cours de frappe ; dernier rappel gardé
  // en référence pour ne signaler que les changements (et le démontage).
  const saisie = Boolean(onNoter) && texte.trim() !== ''
  const signaler = useRef(onSaisie)
  useEffect(() => { signaler.current = onSaisie })
  useEffect(() => {
    if (!saisie) return undefined
    signaler.current?.(true)
    return () => signaler.current?.(false)
  }, [saisie])
  const [survol, setSurvol] = useState(false)
  const [depot, setDepot] = useState(null)

  // Geste de dépôt de la maquette (« ou glisser une photo ou un document ici ») :
  // l'appelant envoie les fichiers au chantier ; l'état est dit en clair.
  const deposer = async (ev) => {
    ev.preventDefault()
    setSurvol(false)
    const fichiers = [...(ev.dataTransfer?.files || [])]
    if (!fichiers.length) return
    setDepot(fichiers.length > 1 ? `Envoi de ${fichiers.length} fichiers…` : 'Envoi du fichier…')
    try {
      await onDeposer(fichiers)
      setDepot(fichiers.length > 1 ? `${fichiers.length} fichiers ajoutés au chantier.` : 'Fichier ajouté au chantier.')
    } catch {
      setDepot('Le fichier n’a pas pu être ajouté. Vérifiez la connexion puis réessayez.')
    }
  }
  const [suiteEnCours, setSuiteEnCours] = useState(false)
  const [erreurSuite, setErreurSuite] = useState(null)
  const compteurs = fil?.compteurs || {}
  const mat = compteurs.materiel
  const materiel = compteurMateriel(mat, materielPret)
  // Vert seulement quand tout y est : « 3 / 5 » n'est pas du matériel prêt.
  const [recu, attendu] = (materiel ?? '').split(' / ')
  const genres = onPastille ? undefined : GENRES_DU_FILTRE[filtre]
  const entrees = [...(fil?.entrees || [])]
    .filter((e) => !genres || genres.includes(e.genre))
    .sort((a, b) => instant(b) - instant(a))
  const puce = { filtre, onFiltre, onPastille }
  const Puces = onPastille ? 'nav' : 'div'

  const noter = async (ev) => {
    ev.preventDefault()
    const t = texte.trim()
    if (!t || envoi) return
    setEnvoi(true)
    setErreurNote(null)
    try {
      await onNoter(t)
      setTexte('')
    } catch {
      setErreurNote('La note n’a pas été enregistrée. Vérifiez la connexion puis réessayez.')
    } finally {
      setEnvoi(false)
    }
  }

  // Page suivante du fil (`GET …/fil/?page=`) : l'appelant la charge et
  // l'ajoute ; un échec est dit en clair sous le bouton, qui reste disponible.
  const voirPlus = async () => {
    if (suiteEnCours) return
    setSuiteEnCours(true)
    setErreurSuite(null)
    try {
      await onVoirPlus((fil.page || 1) + 1)
    } catch {
      setErreurSuite('Les entrées plus anciennes n’ont pas pu être chargées. Vérifiez la connexion puis réessayez.')
    } finally {
      setSuiteEnCours(false)
    }
  }

  // La note et le dépôt sont deux droits : la zone suit ce qui est permis, l'un sans l'autre compris.
  const zone = {
    style: styles.note, className: 'ch-fil__note',
    ...(onDeposer ? {
      'data-survol': survol ? 'oui' : undefined,
      onDragOver: (ev) => { ev.preventDefault(); setSurvol(true) }, onDragLeave: () => setSurvol(false), onDrop: deposer,
    } : {}),
  }

  return (
    <section className="ch-carte ch-fil" aria-label="Le fil du chantier">
      <div style={styles.tete}>
        <h2 style={styles.titre}>Le fil du chantier</h2>
        <Puces style={styles.puces} aria-label={onPastille ? 'Aller au détail du chantier' : undefined}>
          <Puce code="materiel" libelle="Matériel" couleur={recu === attendu ? 'var(--ch-ok)' : 'var(--ch-or-texte)'} {...puce}
                nombre={materiel} />
          {/* Lot 4 — le compteur servi compte aussi les photos des interventions : « 0 » se dit, comme « Documents 0 ». */}
          <Puce code="photos" libelle="Photos" couleur="var(--ch-texte-3)" nombre={Number.isInteger(compteurs.photos) ? compteurs.photos : null} {...puce} />
          <Puce code="documents" libelle="Documents" couleur="var(--ch-texte-3)" nombre={Number.isInteger(compteurs.documents) ? compteurs.documents : null} {...puce} />
          <Puce code="plan" libelle="Plan de pose" {...puce} />
          <Puce code="detail" libelle="Tout le détail" {...puce} />
        </Puces>
      </div>
      {onNoter ? (
        <form noValidate onSubmit={noter} {...zone}>
          <input aria-label="Écrire une note sur ce chantier" style={styles.champ}
                 placeholder={onDeposer && !isMobile ? 'Écrire une note, ou glisser une photo ou un document ici' : 'Écrire une note…'}
                 value={texte} onChange={(e) => setTexte(e.target.value)} />
          <button type="submit" className="ch-fil__noter" style={styles.noter} disabled={envoi || !texte.trim()}>Noter</button>
        </form>
      ) : onDeposer && !isMobile ? <div {...zone}>Glisser une photo ou un document ici</div> : null}
      {erreurNote ? <p role="alert" style={{ ...styles.erreur, margin: '6px 0 0' }}>{erreurNote}</p> : null}
      {depot ? <p role="status" style={styles.depot}>{depot}</p> : null}
      {enTete}
      {/* Trois états distincts : un fil pas encore lu, ou illisible, n'est jamais dit vide. */}
      {etat === 'erreur' ? (
        <div role="alert" className="ch-fil__erreur">
          <p style={{ ...styles.erreur, margin: 0 }}>{fil ? 'Le fil n’a pas pu être relu : il n’est peut-être pas à jour.' : 'Le fil n’a pas pu être chargé.'}</p>
          <button type="button" className="ch-fil__suite" style={{ ...styles.suite, margin: 0 }} onClick={onReessayer}>Réessayer</button>
        </div>
      ) : null}
      {etat === 'chargement' && !fil ? <p role="status" style={styles.vide}>Chargement du fil…</p> : null}
      {!fil && etat !== 'pret' ? null : entrees.length === 0 ? (
        <p style={styles.vide}>{filtre && genres ? 'Rien de ce genre dans le fil pour l’instant.' : 'Rien dans le fil pour l’instant : les notes, le matériel, les paiements et les visites s’y inscriront.'}</p>
      ) : (
        <ol style={styles.liste}>
          {entrees.map((e, i) => {
            const { jour, heure } = dateDuFil(e.date_heure)
            const { titre, suite } = direEntree(e, vendeur)
            const ligne = suite.filter(Boolean).map(lisible).join(' · ')
            return (
              <li key={e.id} data-genre={e.genre} style={styles.entree(i === entrees.length - 1)}>
                <span style={styles.date}>{jour}{heure ? <><br />{heure}</> : null}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{lisible(titre)}</span>
                  {ligne ? <span style={styles.detail(estMessageClient(e))}>{ligne}</span> : null}
                </div>
                {Array.isArray(e.vignettes) && e.vignettes.length > 0 ? (
                  <VignettesServies {...photosDe(e)} onReste={onPastille ? () => onPastille('photos') : undefined} style={styles.vignettes} styleImage={styles.vignette} />
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
      {Number.isInteger(fil?.suite) && fil.suite > 0 ? (
        onVoirPlus ? (
          <div className="ch-fil__suite-zone">
            <button type="button" className="ch-fil__suite" style={styles.suite} disabled={suiteEnCours}
                    aria-busy={suiteEnCours || undefined} onClick={voirPlus}>
              {suiteEnCours ? 'Chargement des entrées plus anciennes…'
                : fil.suite > 1 ? `Voir les ${fil.suite} entrées plus anciennes` : 'Voir l’entrée plus ancienne'}
            </button>
            {erreurSuite ? <p role="alert" style={styles.erreur}>{erreurSuite}</p> : null}
          </div>
        ) : <p style={{ ...styles.suite, background: 'transparent', cursor: 'auto', padding: 0 }}>{`+${fil.suite} plus ancienne${fil.suite > 1 ? 's' : ''}`}</p>
      ) : null}
    </section>
  )
}
