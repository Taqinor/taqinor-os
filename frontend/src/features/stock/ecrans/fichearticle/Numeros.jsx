import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { EtatLecture } from '../../commun/Pieces'
import { compte, lieu, quantite } from '../../commun/mots'
import Icone from '../../dessin/Icone'
import { estPresent, etatSerie, jourMois, promisParNumero } from './donnees'

const BarcodeScanner = lazy(() => import('../../../pwa/BarcodeScanner'))

const PASTILLES = [
  ['stock', 'En stock', estPresent],
  ['poses', 'Posés', (s) => !estPresent(s)],
  ['tous', 'Tous', () => true],
]

/* « Numéros de série » : la liste servie par l'entrepôt, filtrée sur place, et le compte face au stock. */
export default function Numeros({ produit, lecture, promis, lieux }) {
  const [choix, setChoix] = useState('stock')
  const [cherche, setCherche] = useState('')
  const [scan, setScan] = useState(false)
  const { donnees, erreur, chargement, relire } = lecture
  if (!produit.suivi_serie && !donnees?.length) {
    return (
      <section className="sfi-carte sfi-numeros" aria-label="Numéros de série">
        <header><h2>Numéros de série</h2></header>
        <p className="st-etat">Cet article n&apos;est pas suivi par numéro de série.</p>
      </section>
    )
  }
  const series = donnees ?? []
  const carte = promisParNumero(promis)
  const filtre = PASTILLES.find(([cle]) => cle === choix)[2]
  const motif = cherche.trim().toLowerCase()
  const visibles = series.filter((s) => (motif ? s.numero_serie.toLowerCase().includes(motif) : filtre(s)))
    .sort((a, b) => a.numero_serie.localeCompare(b.numero_serie))
  const nomLieu = (s) => s.bin_code || lieu((lieux ?? []).find((l) => l.id === s.emplacement)?.nom ?? '') || '—'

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
              return (
                <li key={s.id}>
                  <Link to={`/stock/numero?n=${encodeURIComponent(s.numero_serie)}`}>
                    <strong>{s.numero_serie}</strong>
                    <span data-ton={etat.ton}><i />{etat.texte}</span>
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
  const libres = presents.filter((s) => s.statut !== 'reserve' && !carte.has(s.numero_serie)).length
  const sansNumero = (promis ?? []).reduce((n, l) => n + Math.max(0, Number(l.quantite) - (l.numeros_serie ?? []).length), 0)
  const iront = Math.min(libres, sansNumero)
  return (
    <p className="sfi-compte" data-juste={juste || undefined}>
      <strong>
        {quantite(stock)} en stock, {compte(presents.length, 'numéro')} : {juste ? 'le compte est juste.' : 'le compte ne tombe pas juste.'}
      </strong>
      <span>
        {compte(libres, 'numéro libre', 'numéros libres')}
        {promis && iront > 0 ? `, dont ${iront} ${iront > 1 ? 'iront' : 'ira'} aux chantiers sans numéro.` : '.'}
      </span>
    </p>
  )
}
