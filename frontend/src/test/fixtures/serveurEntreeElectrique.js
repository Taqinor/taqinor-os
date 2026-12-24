/* R105-7 — un petit serveur pour les écrans qui écrivent avec un jeton : ce qui est stocké, son jeton, et la règle du vrai
   (`If-Match` périmé ⇒ 409, rien d'écrit ; fusion par clé de premier niveau). `ecrireAilleurs` est l'autre onglet. */
import { exempleContrat } from './contractSamples'

const ENTREE = { lire: 'entreeElectrique', ecrire: 'enregistrerEntreeElectrique', cle: 'entree' }
const RACCORDEMENT = { lire: 'raccordement', ecrire: 'enregistrerRaccordement', cle: 'saisie' }

/* `api` : les `vi.fn()` de `calepinageApi.calepinages` ; `exemple` : le document du contrat ; `entree` : ce qui est stocké. */
const poser = (api, porte, exemple, entree) => {
  const refus = exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_refus_409')
  const etat = { entree, version: 1 }
  const jeton = () => `jeton-${etat.version}`
  const document = () => ({ ...exemple, [porte.cle]: etat.entree, empreinte: jeton() })
  const ecrireAilleurs = (corps) => { etat.entree = { ...etat.entree, ...corps }; etat.version += 1 }
  api[porte.lire].mockImplementation(async () => ({ data: document() }))
  api[porte.ecrire].mockImplementation(async (id, corps, config) => {
    const recu = config?.headers?.['If-Match']
    if (recu !== undefined && recu !== `"${jeton()}"`) {
      throw Object.assign(new Error('409'), { response: { status: 409, data: { ...refus, empreinte_courante: jeton() } } })
    }
    ecrireAilleurs(corps)
    return { data: porte === RACCORDEMENT ? document() : {} }
  })
  return { etat, ecrireAilleurs, document }
}

export const serveurEntree = (api, exemple, entree) => poser(api, ENTREE, exemple, entree)
export const serveurRaccordement = (api, exemple, saisie) => poser(api, RACCORDEMENT, exemple, saisie)

/** Le jeton que sert l'exemple du contrat : chaque carte le renvoie dans `If-Match`. */
export const JETON_LU = exempleContrat('calepinage', 'calepinage_entree_electrique').empreinte

/** Le troisième argument attendu d'une écriture faite avec le jeton `empreinte`. */
export const avecJeton = (empreinte) => ({ headers: { 'If-Match': `"${empreinte}"` } })
