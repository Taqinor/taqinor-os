/* La carte de gauche : filtres servis, journal groupé par jour, suite en descendant, annulation d'une ligne. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { adresses, exporterJournal, lectures } from '../../commun/api'
import { EtatLecture } from '../../commun/Pieces'
import useEnvois from '../../commun/useEnvois'
import { downloadBlob, stampedFilename } from '../../../../utils/downloadBlob'
import { useHasPermission } from '../../../../hooks/useHasPermission'
import { frenchError } from '../../../../lib/frenchError'
import useCles from './useCles'
import { Ligne, Paire, Pose } from './Lignes'
import { CHIPS, PERIODES, cleJour, enJours, parametres, titreJour } from './journal'

function Filtre({ nom, valeur, options, onChange, tous }) {
  const choisi = options.find((o) => String(o.cle) === String(valeur))
  return (
    <label className="mv-filtre">
      {nom} :<b>{choisi?.mot || tous}</b><Icone nom="bas" taille={14} />
      <select aria-label={nom} value={valeur} onChange={(e) => onChange(e.target.value)}>
        {tous ? <option value="">{tous}</option> : null}
        {options.map((o) => <option key={o.cle} value={o.cle}>{o.mot}</option>)}
      </select>
    </label>
  )
}

function useJournal(params, version) {
  const [etat, setEtat] = useState({ lignes: [], page: 1, suite: false, chargement: true, erreur: null })
  const cle = JSON.stringify(params)
  const jeton = useRef(0)
  const lire = useCallback(async (page) => {
    const n = ++jeton.current
    try {
      // parametres-requete: page, genre, date_min, date_max, installation, par, produit
      const d = await lectures.journal({ ...JSON.parse(cle), page })
      if (n !== jeton.current) return
      setEtat((e) => ({ lignes: page === 1 ? d.results : [...e.lignes, ...d.results], page, suite: Boolean(d.next), chargement: false, erreur: null }))
    } catch (erreur) {
      if (n === jeton.current) setEtat((e) => ({ ...e, chargement: false, erreur }))
    }
  }, [cle])
  useEffect(() => { lire(1) }, [lire, version])
  return { ...etat, relire: () => lire(1), continuer: () => (etat.suite ? lire(etat.page + 1) : null) }
}

export default function Journal({ filtres, onFiltre, personnes, chantiers, articles, version, onChange }) {
  const j = useJournal(parametres(filtres), version)
  const { envoyer, gardes = [], refuses = [] } = useEnvois()
  const peutExporter = useHasPermission('stock_export')
  const magasin = useHasPermission('stock_magasin')
  const cles = useCles()
  const [message, setMessage] = useState(null)
  const [attente, setAttente] = useState(null) // la clé d'une annulation restée sur le poste
  const [serre, setSerre] = useState(() => window.localStorage?.getItem('stock.journal.serre') === '1')
  const auj = cleJour()

  // Dès que la file a fait partir l'annulation, l'attente ne se dit plus et le journal se relit.
  const attend = Boolean(attente) && gardes.some((g) => g.cle === attente)
  const rejet = attente ? refuses.find((r) => r.cle === attente)?.raison : null
  const parti = Boolean(attente) && !attend && !rejet
  const suite = useRef(null)
  useEffect(() => { suite.current = () => { j.relire(); onChange?.() } })
  useEffect(() => { if (parti) suite.current() }, [parti])
  const avis = (attend && "Annulation en attente d'envoi.") || (rejet && `Impossible : ${rejet}`) || message

  const annuler = async (l) => {
    setMessage(null)
    setAttente(null)
    const [sorte, id] = l.cle.split('-')
    const cle = cles.de(l.cle)
    try {
      const r = await envoyer({ titre: 'Annuler', url: sorte === 'geste' ? adresses.annulerGeste(id) : adresses.annulerMouvement(id), corps: {}, cle })
      cles.fini(l.cle)
      if (r?.etat === 'garde') { setAttente(cle); return }
      j.relire()
      onChange?.()
    } catch (err) {
      setMessage(`Impossible : ${err?.response?.data?.detail || frenchError(err, "le serveur n'a pas répondu.")}`)
    }
  }
  const exporter = async () => {
    setMessage(null)
    try {
      const res = await exporterJournal(parametres(filtres))
      if (res.status === 202) { setMessage('Export en préparation. Une notification vous préviendra.'); return }
      downloadBlob(res.data, stampedFilename('mouvements-stock', 'xlsx'))
    } catch { setMessage('Export indisponible. Réessayez.') }
  }
  const basculer = () => {
    window.localStorage?.setItem('stock.journal.serre', serre ? '0' : '1')
    setSerre(!serre)
  }
  const defiler = (e) => {
    const el = e.currentTarget
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) j.continuer()
  }
  const vide = !j.chargement && !j.erreur && j.lignes.length === 0

  return (
    <section className={serre ? 'mv-journal mv-journal--serre' : 'mv-journal'} aria-label="Journal des mouvements">
      <div className="mv-chips" role="group" aria-label="Genre de geste">
        {CHIPS.map((c) => (
          <button key={c.mot} type="button" aria-pressed={filtres.genre === c.cle} onClick={() => onFiltre('genre', c.cle)}>{c.mot}</button>
        ))}
      </div>
      <div className="mv-filtres" role="group" aria-label="Filtres">
        <Filtre nom="Période" valeur={filtres.periode} options={PERIODES} onChange={(v) => onFiltre('periode', v)} />
        <Filtre nom="Chantier" valeur={filtres.chantier} tous="tous" options={chantiers} onChange={(v) => onFiltre('chantier', v)} />
        <Filtre nom="Personne" valeur={filtres.personne} tous="toutes" options={personnes} onChange={(v) => onFiltre('personne', v)} />
        <Filtre nom="Article" valeur={filtres.article} tous="tous" options={articles} onChange={(v) => onFiltre('article', v)} />
        <span className="mv-espace" />
        <button type="button" className="mv-exporter" onClick={exporter} disabled={!peutExporter}
          title={peutExporter ? undefined : "Demandez le droit d'exporter au gérant"}><Icone nom="telecharger" taille={16} />Exporter</button>
      </div>
      {avis ? <p className="mv-message" role="alert">{avis}</p> : null}
      <div className="mv-table" role="table" aria-label="Mouvements">
        <div className="mv-grille mv-tete" role="row">
          <span role="columnheader" aria-sort="descending" className="mv-tri">Heure<Icone nom="bas" taille={11} /></span>
          <span role="columnheader">Geste</span>
          <span role="columnheader" aria-label="Image" />
          <span role="columnheader">Article, et d&apos;où vers où</span>
          <span role="columnheader">Par</span>
          <span role="columnheader" className="mv-qte">Quantité</span>
          <span role="columnheader" className="mv-tout">En tout après</span>
          <span role="columnheader" aria-label="Action" />
        </div>
        <div className="mv-defile" onScroll={defiler}>
          {j.chargement ? <EtatLecture chargement /> : null}
          {j.erreur ? (
            <div className="st-etat" role="alert">
              <p>Les mouvements ne sont pas arrivés.</p>
              <button type="button" className="st-bouton st-bouton--contour" onClick={j.relire}>Réessayer</button>
            </div>
          ) : null}
          {vide ? (
            <div className="st-etat">
              <p>Rien n&apos;a bougé sur cette période.</p>
              {filtres.periode !== '30' && filtres.periode !== 'tout'
                ? <button type="button" className="st-bouton st-bouton--contour" onClick={() => onFiltre('periode', '30')}>Voir 30 jours</button> : null}
            </div>
          ) : null}
          {enJours(j.lignes).map((jour) => (
            <div key={jour.cle} role="rowgroup" className="mv-jour">
              <div role="row"><span role="cell" className="mv-jour__titre">{titreJour(jour.cle, auj)}</span></div>
              {jour.blocs.map((b) => {
                if (b.paire) return <Paire key={b.cle} paire={b.paire} onAnnuler={magasin ? annuler : null} />
                if (b.ligne.genre === 'pose') return <Pose key={b.cle} ligne={b.ligne} onAnnuler={magasin ? annuler : null} />
                return <Ligne key={b.cle} ligne={b.ligne} onAnnuler={magasin ? annuler : null} />
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mv-pied">
        <Link to="/stock/mouvements/detail" className="mv-lien">Voir par article ou par mois</Link>
        <span>{j.lignes.length ? 'La liste continue en descendant' : ''}</span>
        <button type="button" className="mv-densite" onClick={basculer}><Icone nom="reglages" taille={16} />{serre ? 'Lignes aérées' : 'Lignes serrées'}</button>
      </div>
    </section>
  )
}
