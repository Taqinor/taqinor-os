// Planche TelNumero : Omar scanne HW6K-2611-0413, libre, alors que Villa Idrissi attend le 0412.
// Le magasinier n'a pas `equipement_voir` : le parc et les réclamations lui répondent 403, comme le serveur.
// (Les deux lignes « Failed to load resource … 403 » de la console sont attendues.)
import { reponse } from './Numero.mjs'

const prep = async (page) => {
  await page.route((u) => u.pathname.startsWith('/api/django/sav/'), (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"detail":"Accès refusé."}' }))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.st-numtel__heros').waitFor({ timeout: 40000 })
}

export default { url: '/stock/numero?n=HW6K-2611-0413', qui: 'omar', reponse, prep }
