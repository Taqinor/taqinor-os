import { useEffect, useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'
import { toastErreurNonAffichee } from '../../../lib/toast'
import { Button } from '../../../ui'

const enFrancais = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Les demi-heures de la journée de la société, bornes comprises. */
function demiHeures({ societe_debut: debut, societe_fin: fin }) {
  const liste = new Set([debut, fin])
  for (let m = Math.ceil(minutes(debut) / 30) * 30; m < minutes(fin); m += 30) {
    liste.add(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  }
  return [...liste].sort()
}

function Choix({ nom, complet = nom, valeur, offertes, onChange }) {
  return (
    <label className="flex items-center gap-2">
      {nom}
      <select value={valeur} aria-label={complet} onChange={(e) => onChange(e.target.value)}
              className="min-h-11 rounded-md border border-input bg-card px-3 text-base sm:text-sm">
        {offertes.map((h) => <option key={h} value={h}>{enFrancais(h)}</option>)}
      </select>
    </label>
  )
}

const enListe = (noms) => new Intl.ListFormat('fr', { type: 'conjunction' }).format(noms)

/* NT-40 — les heures calmes de la personne ; par défaut, celles de la société.
   `noter(texte, annuler)` : la ligne « Enregistré » de la page ; `null` l'efface. */
export default function Heures({ noter }) {
  const [heures, setHeures] = useState(null)
  const [ouvert, setOuvert] = useState(false)
  useEffect(() => {
    notificationsApi.mesHeures()
      .then((r) => setHeures(r.data))
      .catch((err) => console.warn('Heures.lire : échec', err))
  }, [])
  if (!heures) return null

  const { debut, fin, personnelles } = heures
  const avant = personnelles ? { debut, fin } : {}
  const regler = (corps, annulable = true) => notificationsApi.reglerMesHeures(corps)
    .then((r) => {
      setHeures(r.data)
      noter(annulable
        ? `prévenu de ${enFrancais(r.data.debut)} à ${enFrancais(r.data.fin)}`
        : 'réglage d’avant remis', annulable ? () => regler(avant, false) : null)
    })
    .catch((err) => {
      console.warn('Heures.regler : échec', err)
      noter(null)
      toastErreurNonAffichee(err, 'Ces heures n’ont pas été enregistrées.')
    })

  const offertes = [...new Set([...demiHeures(heures), debut, fin])].sort()
  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
          Heures calmes : de {enFrancais(fin)} à {enFrancais(debut)} et les jours non travaillés.
          Ce qui arrive alors attend votre retour, sauf {enListe(heures.a_toute_heure)}.
        </p>
        <Button variant="ghost" className="min-h-11 text-info max-sm:px-0" aria-expanded={ouvert}
                aria-label={ouvert ? 'Fermer le choix des heures' : undefined}
                onClick={() => setOuvert(!ouvert)}>
          {ouvert ? 'Fermer' : 'Changer mes heures'}
        </Button>
      </div>
      {ouvert && (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Choix nom="Me prévenir de" valeur={debut} offertes={offertes.filter((h) => h < fin)}
                 onChange={(h) => regler({ debut: h, fin })} />
          <Choix nom="à" complet="Me prévenir jusqu’à" valeur={fin} offertes={offertes.filter((h) => h > debut)}
                 onChange={(h) => regler({ debut, fin: h })} />
          {personnelles && (
            <Button variant="outline" className="min-h-11" onClick={() => regler({})}>
              Reprendre les heures de la société
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
