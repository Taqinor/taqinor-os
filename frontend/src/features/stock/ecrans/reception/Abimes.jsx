import { useEffect, useMemo, useRef, useState } from 'react'
import Icone from '../../dessin/Icone'
import { parseSeries } from '../../../../pages/stock/numerosSerie'
import { VoletScanSerie } from '../gestestelephone/Volet'
import { ATTENTES, SUITES, nomGenre, nombre, photosServies, saisieDe } from './modele'

const vignette = (fichier) => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(fichier) : null)

function Vue({ fichier, nom }) {
  const url = useMemo(() => vignette(fichier), [fichier])
  useEffect(() => () => { if (url) URL.revokeObjectURL?.(url) }, [url])
  return url ? <img className="rec-photo" src={url} alt={nom} /> : <span className="rec-photo" role="img" aria-label={nom} />
}

/** Les images que le serveur garde déjà (même origine : la session les ouvre). */
export const Servies = ({ photos, nom }) => (photos ?? []).map((p, i) => <img key={p.id} className="rec-photo" src={p.url} alt={`Photo gardée ${i + 1} ${nom}`} />)

/** Un bouton qui ouvre l'appareil photo ou les fichiers ; les images choisies partent après la réception. */
export function Photo({ libelle, nom, fichiers, ajouter, className = '', children }) {
  const champ = useRef(null)
  return (
    <>
      <button type="button" className={`rec-photo__bouton ${className}`} onClick={() => champ.current.click()}>
        <Icone nom="photo" taille={18} />{children}
        {fichiers.length > 0 && className && <span className="rec-photo__compte">{fichiers.length}</span>}
      </button>
      <input ref={champ} type="file" accept="image/*" multiple hidden aria-label={libelle}
        onChange={(e) => { ajouter([...fichiers, ...e.target.files]); e.target.value = '' }} />
      {nom ? fichiers.map((f, i) => <Vue key={i} fichier={f} nom={`Photo ${i + 1} ${nom}`} />) : null}
    </>
  )
}

function Choix({ titre, options, valeur, choisir, lignes2 }) {
  return (
    <div className="rec-choix" role="group" aria-label={titre}>
      <span className="rec-choix__titre">{titre}</span>
      {options.map(([cle, texte]) => (
        <button key={cle} type="button" aria-pressed={valeur === cle} onClick={() => choisir(cle)}>
          {valeur === cle && <Icone nom="coche" taille={16} trait={2.4} />}
          <span>{lignes2 ? texte.replace(' avec ', ' avec\n').replace(' à part ', ' à part\n') : texte}</span>
        </button>
      ))}
    </div>
  )
}

function Numeros({ genre, n, valeur, changer }) {
  const libres = parseSeries(valeur)
  if (n > 2) return <input aria-label={`Numéros des ${genre}s abîmés`} placeholder="Numéros des abîmés" value={valeur} onChange={(e) => changer(e.target.value)} />
  const champs = String(valeur).split(',').map((v) => v.trim())
  const poser = (i, v) => changer(Array.from({ length: n }, (_, j) => (j === i ? v : champs[j] ?? '')).join(', ').replace(/(, )+$/, ''))
  return Array.from({ length: n }, (_, i) => (
    <input key={i} aria-label={i ? `Numéro du 2e ${genre} abîmé` : `Numéro du premier ${genre} abîmé`} data-rempli={libres[i] ? 'oui' : undefined}
      placeholder={i ? `Numéro du 2e ${genre}` : `Numéro du 1er ${genre}`} value={champs[i] ?? ''} onChange={(e) => poser(i, e.target.value)} />
  ))
}

/** « Que fait-on des abîmés ? » : où ils sont, ce qu'on attend, les preuves. */
export default function Abimes({ ligne, reception, telephone = false }) {
  const s = saisieDe(reception.saisie, ligne)
  const n = nombre(s.abime)
  const genre = nomGenre(ligne)
  const changer = (valeurs) => reception.changer(ligne, valeurs)
  const [numeros, setNumeros] = useState(false)
  const [choisir, setChoisir] = useState(false)
  const [scan, setScan] = useState(false)
  const lu = (numero) => {
    setScan(false)
    changer({ seriesAbimes: parseSeries(`${s.seriesAbimes ?? ''}\n${numero}`).join(', ') })
  }
  const photos = <Photo libelle={`Photos des abîmés, ${ligne.produit_nom}`} nom={`d'un ${genre} abîmé`} fichiers={s.photos}
    ajouter={(p) => changer({ photos: p })}>{telephone ? 'Photo' : 'Ajouter une photo'}</Photo>
  const champs = <Numeros genre={genre} n={n} valeur={s.seriesAbimes} changer={(v) => changer({ seriesAbimes: v })} />
  return (
    <div className="rec-abimes">
      <h3>{!telephone && <Icone nom="alerte" taille={18} />}{n > 1 ? `Que fait-on des ${n} abîmés ?` : "Que fait-on de l'abîmé ?"}</h3>
      <Choix titre="Où sont-ils ?" options={SUITES} valeur={s.suite} choisir={(suite) => changer({ suite })} lignes2={telephone} />
      {!telephone && <Choix titre="On attend" options={ATTENTES} valeur={s.attente} choisir={(attente) => changer({ attente })} />}
      <div className="rec-preuves" role="group" aria-label="Preuves">
        {!telephone && <span className="rec-choix__titre">Preuves</span>}
        <Servies photos={photosServies(reception.brouillon, ligne)} nom={`d'un ${genre} abîmé`} />
        {photos}
        {telephone
          ? <button type="button" className="rec-numeros" aria-expanded={numeros} onClick={() => setNumeros(!numeros)}>
            <Icone nom="scan" taille={18} />{`Numéro : ${parseSeries(s.seriesAbimes).length} sur ${n}`}</button>
          : champs}
      </div>
      {telephone && numeros && (
        <div className="rec-preuves">
          {champs}
          {parseSeries(s.seriesAbimes).length < n && <button type="button" className="rec-numeros" onClick={() => setScan(true)}><Icone nom="scan" taille={18} />Scanner</button>}
        </div>
      )}
      {scan && <VoletScanSerie onValider={lu} onTaper={() => setScan(false)} onFermer={() => setScan(false)} />}
      {telephone && (
        <div className="rec-attente">
          <span>On attend : <strong>{ATTENTES.find(([c]) => c === s.attente)[1].toLowerCase()}</strong></span>
          <button type="button" aria-expanded={choisir} onClick={() => setChoisir(!choisir)}>Choisir</button>
        </div>
      )}
      {telephone && choisir && (
        <Choix titre="On attend" options={ATTENTES} valeur={s.attente} choisir={(attente) => { changer({ attente }); setChoisir(false) }} />
      )}
      <p className="rec-abimes__signer"><Icone nom="crayon" taille={telephone ? 18 : 14} /><span>Avant de signer, écrivez le dégât sur le bon du livreur.</span></p>
    </div>
  )
}
