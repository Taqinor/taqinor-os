import { useEffect, useState } from 'react'
import reportingApi from '../../../api/reportingApi'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { KINDS_AVEC_CIBLE } from '../envoisProgrammesChoix'
import { adressesDe } from './formatsEnvoi'

/* D16 — état du panneau « Programmer un envoi » : listes par NOM, réglages,
   aperçu du premier envoi (calculé par le serveur, jamais ici). */

// Tableaux de bord et requêtes : servis à plat par le serveur, sans page.
const listeAPlat = (appel) => appel.then((r) => r.data ?? [])

const SOURCES = {
  dashboard: ['Tableaux de bord', () => listeAPlat(reportingApi.listCiblesTableaux())],
  query: ['Requêtes sauvegardées', () => listeAPlat(reportingApi.listCiblesRequetes())],
  rapport: ['Rapports croisés', () => lireToutesLesPages((p) => reportingApi.listRapportDefinitions(p))],
}

export function useListesCibles() {
  const [listes, setListes] = useState({ groupes: [], illisibles: [] })
  useEffect(() => {
    let vivant = true
    const cles = Object.keys(SOURCES)
    Promise.allSettled(cles.map((k) => SOURCES[k][1]())).then((resultats) => {
      if (!vivant) return
      const groupes = []
      const illisibles = []
      resultats.forEach((r, i) => {
        const [titre] = SOURCES[cles[i]]
        if (r.status === 'fulfilled') groupes.push({ kind: cles[i], titre, lignes: r.value })
        else illisibles.push(titre)
      })
      setListes({ groupes, illisibles })
    })
    return () => { vivant = false }
  }, [])
  return listes
}

export function etatInitial(rapport, collegues) {
  const connus = new Set(collegues.map((c) => c.email.toLowerCase()))
  const adresses = adressesDe(rapport?.recipients)
  return {
    name: rapport?.name ?? '',
    choix: !rapport ? '' : (rapport.cible_id == null
      ? rapport.target_kind : `${rapport.target_kind}:${rapport.cible_id}`),
    schedule: rapport?.schedule ?? 'weekly',
    heure_envoi: rapport?.heure_envoi == null ? '' : String(rapport.heure_envoi),
    jour_du_mois: String(rapport?.jour_du_mois ?? 1),
    canal: rapport?.canal ?? 'email',
    coches: adresses.filter((a) => connus.has(a.toLowerCase())),
    // Adresses sans compte actif : plus servies, retirées à l'enregistrement.
    retirees: adresses.filter((a) => !connus.has(a.toLowerCase())),
    destinataires_whatsapp: rapport?.destinataires_whatsapp ?? '',
  }
}

function cibleDe(choix) {
  const [kind, id] = choix.split(':')
  return { target_kind: kind, cible_id: KINDS_AVEC_CIBLE.includes(kind) && id ? Number(id) : null }
}

export function versPayload(form) {
  return {
    name: form.name,
    ...cibleDe(form.choix),
    schedule: form.schedule,
    heure_envoi: form.heure_envoi === '' ? null : Number(form.heure_envoi),
    jour_du_mois: Number(form.jour_du_mois),
    canal: form.canal,
    recipients: form.coches.join(', '),
    destinataires_whatsapp: form.destinataires_whatsapp,
  }
}

export function useApercu(form) {
  const [apercu, setApercu] = useState(null)
  const { choix, schedule, heure_envoi: heure, jour_du_mois: jour } = form
  const cle = choix && schedule !== 'none' ? `${choix}|${schedule}|${heure}|${jour}` : ''
  useEffect(() => {
    if (!cle) return undefined
    let vivant = true
    const { target_kind: kind, cible_id: cible } = cibleDe(choix)
    reportingApi.apercuEnvoi({
      target_kind: kind,
      schedule,
      jour_du_mois: Number(jour),
      ...(cible ? { cible_id: cible } : {}),
      ...(heure === '' ? {} : { heure_envoi: Number(heure) }),
    })
      .then((r) => { if (vivant) setApercu({ cle, ...r.data }) })
      .catch(() => { if (vivant) setApercu(null) })
    return () => { vivant = false }
  }, [cle, choix, schedule, heure, jour])
  return apercu && apercu.cle === cle ? apercu : null
}
