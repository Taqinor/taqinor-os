import api from '../../../api/axios'

/* Stock L5 — les routes des écrans de la maquette. La forme exacte de chaque réponse est l'échantillon cité dans
   docs/audits/l5-stock/ROUTES-SERVEUR.md : écrans et tests l'importent. Toute écriture porte une `Idempotency-Key`
   (même clé pour un renvoi) ; elle passe par `useEnvois` au téléphone. */
const S = '/stock'
const I = '/installations'
const muet = { suppressErrorToast: true } // l'écran dit lui-même ce qui n'a pas répondu
const lire = (url, params) => api.get(url, { params, ...muet }).then((r) => r.data)
export const ecrire = (methode, url, corps, cle) => api.request({
  method: methode, url, data: corps ?? {}, ...muet, headers: cle ? { 'Idempotency-Key': cle } : undefined,
}).then((r) => r.data)

/* Une liste servie d'un bloc ou par pages (`{ count, next, previous, results }`) : les deux formes, toutes les pages. */
const toutesLesPages = async (url) => {
  let d = await lire(url)
  if (Array.isArray(d)) return d
  const tout = [...d.results]
  for (let page = 2; d.next; page += 1) {
    d = await lire(url, { page })
    tout.push(...d.results)
  }
  return tout
}

export const lectures = {
  aujourdhui: () => lire(`${S}/aujourdhui/`),
  produits: (params) => lire(`${S}/produits/`, params),
  produit: (id) => lire(`${S}/produits/${id}/`),
  compteurs: () => lire(`${S}/produits/compteurs/`),
  promis: (id) => lire(`${S}/produits/${id}/promis/`),
  journal: (params) => lire(`${S}/journal/`, params),
  aCharger: (installation) => lire(`${S}/gestes/a-charger/`, { installation }),
  aRendre: () => toutesLesPages(`${S}/gestes/a-rendre/`),
  bilan: (installation) => lire(`${S}/gestes/bilan/`, { installation }),
  aVerifier: (params) => lire(`${S}/a-verifier/`, params),
  aVerifierTous: () => toutesLesPages(`${S}/a-verifier/?ouvert=1`),
  lieux: () => lire(`${S}/lieux/`).then((d) => d.lieux),
  series: (params) => lire(`${I}/series-entrepot/`, params),
  demarrage: () => lire(`${S}/demarrage/`),
  seuils: () => toutesLesPages(`${S}/seuils/`),
  frise: (params) => lire(`${S}/series/frise/`, params),
  comptages: (params) => lire(`${I}/sessions-comptage/`, params),
  comptage: (id) => lire(`${I}/sessions-comptage/${id}/`),
  reclamations: () => toutesLesPages(`${S}/abimes-reception/?ouvert=true`),
}

/* Le journal filtré, en tableur (droit `stock_export`). */
export const exporterJournal = (params) => api.get(`${S}/journal/`, { params: { ...params, export: 'xlsx' }, responseType: 'blob' })

/* Le bon de pose d'un chantier pour un jour : un PDF, à ouvrir avec `openPdfInGesture`. */
export const bonDePose = (installation, date) => api.get(`${S}/bon-de-pose/`, { params: { installation, date }, responseType: 'blob', ...muet })

/* Adresses d'écriture (à passer à `ecrire` ou à `useEnvois().envoyer`). */
export const adresses = {
  demarrageImport: `${S}/demarrage/import/`,
  annulerImport: (id) => `${S}/demarrage/imports/${id}/annuler/`,
  etapeDemarrage: (cle) => `${S}/demarrage/etapes/${cle}/`,
  produit: (id) => `${S}/produits/${id}/`,
  charger: `${S}/gestes/charger/`,
  sortir: `${S}/gestes/sortir/`, // plusieurs articles, tout ou rien, une seule clé
  preparer: `${S}/gestes/preparer/`,
  rendre: `${S}/gestes/rendre/`,
  echangerNumero: `${S}/gestes/echanger-numero/`, // « Prendre celui-ci » ; annuler = les deux numéros inversés
  annulerGeste: (id) => `${S}/gestes/${id}/annuler/`,
  annulerMouvement: (id) => `${S}/mouvements/${id}/annuler/`,
  mouvement: `${S}/mouvements/`,
  regler: (id) => `${S}/a-verifier/${id}/regler/`,
  lieu: (id) => `${S}/lieux/${id}/`,
  comptages: `${I}/sessions-comptage/`,
  appliquer: (id) => `${I}/sessions-comptage/${id}/appliquer/`,
  ligneComptage: (id) => `${I}/comptage-lignes/${id}/`,
  receptions: `${S}/receptions-fournisseur/`,
  confirmerReception: (id) => `${S}/receptions-fournisseur/${id}/confirmer/`,
  /* Crée ET confirme la réception en une fois, avec la clé : la seule forme qui se garde hors ligne. */
  recevoir: (id) => `${S}/bons-commande-fournisseur/${id}/recevoir/`,
  photosReception: (id) => `${S}/receptions-fournisseur/${id}/photos/`,
  abimes: `${S}/abimes-reception/`,
  reglerReclamation: (id) => `${S}/abimes-reception/${id}/regler/`,
  demander: `${I}/demandes-achat/demander/`, // « Demander au bureau », en un seul envoi (demander_au_bureau.json)
  liberer: (chantier) => `${I}/chantiers/${chantier}/promesses/liberer/`,
  promettre: (chantier) => `${I}/chantiers/${chantier}/promesses/reserver/`,
  whatsapp: (id) => `${S}/bons-commande-fournisseur/${id}/whatsapp/`,
  courriel: (id) => `${S}/bons-commande-fournisseur/${id}/envoyer-email/`,
  pasCetteFois: (id) => `${S}/propositions/${id}/pas-cette-fois/`,
  confirmerEnvoi: (id) => `${S}/bons-commande-fournisseur/${id}/confirmer-envoi/`,
}
