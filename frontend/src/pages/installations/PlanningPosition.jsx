// Planning (PLA6-M1b) — la position d'un chantier se saisit ici : sans elle, ni météo ni repère sur
// la carte. La fiche n'a pas ce champ. Un lien se lit par le résolveur du serveur, qui n'écrit rien ;
// l'écriture est le PATCH du chantier, avec ses droits.
import { useState } from 'react'
import installationsApi from '../../api/installationsApi'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../ui'
import { refusServeur } from './PlanningSemaine.helpers'

const COORDONNEES = /^\(?\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*\)?$/

async function lirePosition(texte) {
  const m = COORDONNEES.exec(texte)
  if (!m) {
    const { data } = await installationsApi.lirePositionSansAvis(texte)
    if (data.precision === 'ville') throw new Error('Ce texte ne donne que la ville : collez un lien vers le site lui-même, ou ses coordonnées.')
    return [Number(data.gps_lat), Number(data.gps_lng)]
  }
  const [lat, lng] = [Number(m[1]), Number(m[2])]
  if (lat < 0 && lng > 0) throw new Error('Latitude et longitude semblent inversées : écrivez la latitude d’abord, comme 33.5731, -7.5898.')
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Ces coordonnées n’existent pas : vérifiez-les.')
  return [lat, lng]
}

export default function DialoguePosition({ chantiers, onFerme, onFait }) {
  const [saisies, setSaisies] = useState({})
  const [refus, setRefus] = useState({})
  const [faits, setFaits] = useState([])
  const [envoi, setEnvoi] = useState(false)
  const restants = chantiers.filter((c) => !faits.includes(c))
  const remplis = restants.filter((c) => saisies[c.installation_id]?.trim())
  const enregistrer = async (e) => {
    e.preventDefault()
    if (remplis.length === 0) { setRefus({ [restants[0].installation_id]: 'Collez un lien Google Maps ou des coordonnées.' }); return }
    setEnvoi(true)
    const [ecrits, erreurs] = [[...faits], {}]
    for (const c of remplis) {
      try {
        const [lat, lng] = await lirePosition(saisies[c.installation_id].trim())
        await installationsApi.enregistrerPosition(c.installation_id, { gps_lat: lat.toFixed(6), gps_lng: lng.toFixed(6) })
        ecrits.push(c)
      } catch (err) {
        erreurs[c.installation_id] = err?.response || err?.isAxiosError ? refusServeur(err, 'La position n’a pas été enregistrée, réessayez.').texte : err.message
      }
    }
    setEnvoi(false); setFaits(ecrits); setRefus(erreurs)
    if (Object.keys(erreurs).length === 0) onFait(ecrits)
  }
  const fermer = () => { if (envoi) return; if (faits.length) onFait(faits); else onFerme() }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer() }}>
      <DialogContent className="chantiers-v2 pl-dialogue">
        <DialogHeader>
          <DialogTitle>{chantiers.length > 1 ? 'Position des chantiers' : `Position du chantier · ${chantiers[0].client}`}</DialogTitle>
          <DialogDescription>Elle sert à la météo du site, à la carte et à l’itinéraire. Dans Google Maps, touchez le site, puis « Partager » et « Copier le lien ».</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={enregistrer} className="pl-dialogue__form">
          {restants.map((c) => {
            const id = c.installation_id
            return (
              <div key={id} className="pl-dialogue__champ">
                <label htmlFor={`position-${id}`}>{[c.client, c.ville].filter(Boolean).join(' — ')}</label>
                <input id={`position-${id}`} type="text" value={saisies[id] ?? ''} placeholder="Lien Google Maps ou 33.5731, -7.5898" autoComplete="off" disabled={envoi}
                  aria-invalid={refus[id] ? true : undefined} aria-describedby={refus[id] ? `position-refus-${id}` : undefined}
                  onChange={(e) => setSaisies((s) => ({ ...s, [id]: e.target.value }))} />
                {refus[id] && <p id={`position-refus-${id}`} role="alert" className="pl-refus">{refus[id]}</p>}
              </div>
            )
          })}
          <div className="pl-dialogue__pied">
            {envoi && <span role="status" className="pl-dialogue__encours">Enregistrement en cours…</span>}
            <button type="button" className="pl-bouton pl-bouton--doux" disabled={envoi} onClick={fermer}>{faits.length ? 'Fermer' : 'Annuler'}</button>
            <button type="submit" className="pl-bouton" aria-busy={envoi || undefined} disabled={envoi}>Enregistrer la position</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
