import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EtatLecture } from '../../commun/Pieces'
import { compte, lieu, quantite } from '../../commun/mots'
import useLecture from '../../commun/useLecture'
import Icone from '../../dessin/Icone'
import { estPose, estPresent, etatSerie, jourMois, lireRendus, promisParNumero } from './donnees'

const BarcodeScanner = lazy(() => import('../../../pwa/BarcodeScanner'))

const PASTILLES = [
  ['stock', 'En stock', estPresent],
  ['poses', 'Posés', estPose],
  ['tous', 'Tous', () => true],
]

/* « Numéros de série » : la liste servie par l'entrepôt, filtrée sur place, et le compte face au stock. */
export default function Numeros({ produit, lecture, promis }) {
  const [choix, setChoix] = useState('stock')
  const [cherche, setCherche] = useState('')
  const [scan, setScan] = useState(false)
  const { donnees, erreur, chargement, relire } = lecture
  const libresDits = (donnees ?? []).filter((s) => s.statut === 'en_stock').map((s) => s.numero_serie).join('\n')
  const rendus = useLecture(useMemo(() => (libresDits ? () => lireRendus(libresDits.split('\n'), produit.id) : null), [libresDits, produit.id])).donnees
  // Sans suivi par numéro, le bloc disparaît et « Promis à » s'allonge.
  if (!produit.suivi_serie && !donnees?.length) return null
  const series = donnees ?? []
  const carte = promisParNumero(promis)
  const filtre = PASTILLES.find(([cle]) => cle === choix)[2]
  const motif = cherche.trim().toLowerCase()
  const visibles = series.filter((s) => (motif ? s.numero_serie.toLowerCase().includes(motif) : filtre(s)))
    .sort((a, b) => a.numero_serie.localeCompare(b.numero_serie))
  const nomLieu = (s) => s.bin_code || lieu(s.emplacement_nom) || '—'

  return (
    <section className="sfi-carte sfi-numeros" aria-label="Numéros de série">
      <header>
        <h2>Numéros de série</h2>
        {donnees && PASTILLES.map(([cle, mot, garde]) => (
          <button key={cle} type="button" className="sfi-pastille" aria-pressed={choix === cle} onClick={() => setChoix(cle)}>
            {mot} {series.filter(garde).length}
          </button>
        ))}
      </header>
      <div className="sfi-numeros__outils">
        <label>
          <Icone nom="loupe" taille={17} />
          <input type="search" value={cherche} placeholder="Chercher un numéro" aria-label="Chercher un numéro"
            onChange={(e) => setCherche(e.target.value)} />
        </label>
        <button type="button" onClick={() => setScan((v) => !v)} aria-expanded={scan}><Icone nom="scan" taille={18} />Scanner</button>
      </div>
      {scan && (
        <Suspense fallback={<p className="st-etat">Chargement…</p>}>
          <BarcodeScanner onDetected={(v) => { setCherche(v); setScan(false) }} onClose={() => setScan(false)} />
        </Suspense>
      )}
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire}
        vide={donnees && !visibles.length ? 'Aucun numéro ici.' : null} />
      {visibles.length > 0 && (
        <div className="sfi-table">
          <div className="sfi-table__tete" aria-hidden="true"><span>Numéro</span><span>État</span><span>Où</span><span>Reçu</span></div>
          <ul>
            {visibles.map((s) => {
              const etat = etatSerie(s, carte)
              const rendu = etat.ton === 'libre' && rendus?.get(s.numero_serie)
              return (
                <li key={s.id}>
                  <Link to={`/stock/numero?n=${encodeURIComponent(s.numero_serie)}`}>
                    <strong>{s.numero_serie}</strong>
                    <span data-ton={etat.ton}><i />{rendu ? `${etat.texte}, rendu le ${jourMois(rendu)}` : etat.texte}</span>
                    <span>{estPresent(s) ? nomLieu(s) : '—'}</span>
                    <span>{jourMois(s.date_creation)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {donnees && <Compte produit={produit} series={series} carte={carte} promis={promis} />}
    </section>
  )
}

function Compte({ produit, series, carte, promis }) {
  const presents = series.filter(estPresent)
  const stock = Number(produit.quantite_stock)
  const juste = presents.length === stock
  const libres = presents.filter((s) => s.statut === 'en_stock' && !carte.has(s.numero_serie)).length
  const sansNumero = (promis ?? []).reduce((n, l) => n + Math.max(0, Number(l.quantite) - (l.numeros_serie ?? []).length), 0)
  const iront = Math.min(libres, sansNumero)
  return (
    <p className="sfi-compte" data-juste={juste || undefined}>
      <strong>
        {!juste && presents.length < stock
          ? `${quantite(stock)} en stock, ${compte(presents.length, 'numéro')} ${presents.length < 2 ? 'connu' : 'connus'} : ${quantite(stock - presents.length)} à relever.`
          : <>{quantite(stock)} en stock, {compte(presents.length, 'numéro')} : {juste ? 'le compte est juste.' : 'le compte ne tombe pas juste.'}</>}
      </strong>
      <span>
        {compte(libres, 'numéro libre', 'numéros libres')}
        {promis && iront > 0 ? `, dont ${iront} ${iront > 1 ? 'iront' : 'ira'} aux chantiers sans numéro.` : '.'}
      </span>
    </p>
  )
}
