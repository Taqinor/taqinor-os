/* D4 (L5 Chantiers, lot 5, relecture en direct) — « Émettre » une facture par passe-outre AVEC un
   motif rendait « Type de média … non supporté » : le premier envoi, sans corps, laisse
   `application/x-www-form-urlencoded` sur la config axios, et le rejeu y mettait le motif.
   Vrai axios, transport remplacé : ce qui est lu ici est ce qui part sur le réseau. */
import axios from 'axios'
import { describe, expect, it } from 'vitest'
import { avecPasseOutre } from './passeOutre'

function client() {
  const envois = []
  const api = axios.create({
    adapter: async (config) => {
      envois.push({
        type: String(config.headers.getContentType() ?? ''),
        corps: config.data,
        enTete: config.headers.get('X-Taqinor-Passe-Outre'),
      })
      const response = { status: envois.length === 1 ? 409 : 200, data: {}, headers: {}, config }
      if (response.status === 409) throw Object.assign(new Error('409'), { config, response })
      return response
    },
  })
  return { api, envois }
}

async function refuseePuisRejouee(envoyer, motif) {
  const { api, envois } = client()
  const refus = await envoyer(api).catch((e) => e)
  const reponse = await api(avecPasseOutre(refus.config, motif))
  return { reponse, envois }
}

describe('passe-outre : le motif part dans un format que la route accepte', () => {
  it('POST sans corps (émettre, remettre en brouillon) : le motif part en JSON', async () => {
    const { reponse, envois } = await refuseePuisRejouee(
      (api) => api.post('/ventes/factures/1/emettre/'), 'Accord du client')
    expect(envois[0].type).toContain('application/x-www-form-urlencoded') // ce qu'axios pose seul
    expect(envois[1].type).toContain('application/json')
    expect(JSON.parse(envois[1].corps)).toEqual({ motif_passe_outre: 'Accord du client' })
    expect(envois[1].enTete).toBe('directeur')
    expect(reponse.status).toBe(200)
  })

  it('DELETE sans corps et PATCH avec corps : JSON aussi, le corps d’origine reste', async () => {
    const suppression = await refuseePuisRejouee((api) => api.delete('/x/1/'), 'Doublon')
    expect(suppression.envois[1].type).toContain('application/json')
    expect(JSON.parse(suppression.envois[1].corps)).toEqual({ motif_passe_outre: 'Doublon' })
    const modif = await refuseePuisRejouee((api) => api.patch('/x/1/', { note: 'a' }), 'Erreur de saisie')
    expect(modif.envois[1].type).toContain('application/json')
    expect(JSON.parse(modif.envois[1].corps)).toEqual({ note: 'a', motif_passe_outre: 'Erreur de saisie' })
  })

  it('sans motif : la requête repart telle quelle, sans corps', async () => {
    const { envois } = await refuseePuisRejouee((api) => api.post('/ventes/factures/1/emettre/'), true)
    expect(envois[1].corps).toBeUndefined()
    expect(envois[1].enTete).toBe('directeur')
  })

  it('envoi de fichier : jamais retypé en JSON', async () => {
    const form = new FormData()
    form.set('statut', 'installe')
    const { envois } = await refuseePuisRejouee((api) => api.post('/x/', form), 'Pose avancée')
    expect(envois[1].type).not.toContain('application/json')
    expect(envois[1].corps.get('motif_passe_outre')).toBe('Pose avancée')
  })

  it('en-têtes simples : l’ancien type est remplacé, jamais doublé', () => {
    const config = avecPasseOutre({ headers: { 'content-type': 'application/x-www-form-urlencoded', A: '1' } }, 'x')
    expect(config.headers).toEqual({
      A: '1', 'X-Taqinor-Passe-Outre': 'directeur', 'Content-Type': 'application/json',
    })
  })
})
