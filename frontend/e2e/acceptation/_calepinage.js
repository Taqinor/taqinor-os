// Outils communs d'`acal.spec.js` et `acal10.spec.js` (ACAL1287) : rester dans l'ERP, météo enregistrée, simulation et matériel.
import { py } from './_django.js'

const STYLE_VIDE = { version: 8, sources: {}, layers: [{ id: 'fond', type: 'background', paint: { 'background-color': '#c9c5bb' } }] }
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mM8ceLEfwAIcQNkZ1iZgAAAAABJRU5ErkJggg==', 'base64')

/** Une spec ne sort JAMAIS de l'ERP : toute requête du navigateur vers un autre hôte (imagerie MapTiler, tuiles OpenStreetMap…) reçoit une
 *  réponse simulée. L'oracle « console sans erreur » juge alors le produit, plus l'humeur d'un fournisseur. */
export async function resterDansLErp(context, baseURL) {
  const chezNous = new Set([new URL(baseURL).hostname, 'localhost', '127.0.0.1'])
  await context.route((u) => /^https?:$/.test(u.protocol) && !chezNous.has(u.hostname), (route) => {
    const u = new URL(route.request().url())
    const entetes = { 'access-control-allow-origin': '*' }
    if (/style\.json$/.test(u.pathname)) return route.fulfill({ status: 200, headers: entetes, json: STYLE_VIDE })
    if (/\.(png|jpe?g|webp)$/.test(u.pathname)) return route.fulfill({ status: 200, headers: entetes, contentType: 'image/png', body: PIXEL })
    return route.fulfill({ status: 200, headers: entetes, json: {} })
  })
}

/** Simulation du serveur, ENREGISTRÉE. La météo est la réponse PVGIS 2020 conservée au dépôt (celle des tests du serveur), rejouée au
 *  point demandé ; tout autre appel réseau de ce shell est refusé : une spec ne sort jamais de l'ERP. */
export async function simulationServeur(id) {
  const r = await py(`import pathlib, urllib.error, urllib.parse
import apps.calepinage as appli
from apps.calepinage.models import Calepinage
from apps.calepinage.services import pvgis_serie
from apps.calepinage.services.simulation import simuler_calepinage, SimulationRefusee
serie = json.loads((pathlib.Path(appli.__file__).parent / 'tests/fixtures_pvgis/seriescalc_casablanca_annee_2020_sud_15.json').read_text(encoding='utf-8'))
def meteo(url, timeout_s):
    if '/seriescalc?' not in url:
        return 404, ''
    q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
    lieu = dict(serie['inputs']['location'], latitude=float(q['lat'][0]), longitude=float(q['lon'][0]))
    return 200, json.dumps({**serie, 'inputs': {**serie['inputs'], 'location': lieu}})
c = Calepinage.objects.get(pk=${Number(id)})
with mock.patch.object(pvgis_serie, '_transport_urllib', meteo), \
        mock.patch('urllib.request.urlopen', side_effect=urllib.error.URLError('hors de l ERP')), \
        mock.patch('apps.calepinage.services.terrain_glo30.urlopen', side_effect=urllib.error.URLError('hors de l ERP')), \
        mock.patch('apps.calepinage.services.lidar_ign.urlopen', side_effect=urllib.error.URLError('hors de l ERP')):
    try:
        r = simuler_calepinage(c, forcer=True, enregistrer=True)
        t = ((r.get('blocs') or {}).get('production') or {}).get('total') or {}
        sortie({'p50': t.get('p50_kwh'), 'complete': t.get('complete')})
    except SimulationRefusee as refus:
        sortie({'refus': str(refus), 'champ': getattr(refus, 'champ', '')})`)
  if (r?.refus) throw new Error(`simulation serveur REFUSÉE (${r.champ}) : ${r.refus}`)
  return r
}

export async function reglerMeteo() {
  return py(`from apps.calepinage.models import ParametresCalepinage
co = U.objects.get(username='demo_admin').company
p = ParametresCalepinage.objects.filter(company=co).order_by('id').first()
avant = None if p is None else dict(p.simulation or {})
if p is None:
    p = ParametresCalepinage.objects.create(company=co)
sim = dict(p.simulation or {})
sim['mode_meteo'] = {'valeur': 'pluriannuel', 'source': 'societe', 'reference': 'acceptation ACAL'}
sim['fenetre_annees'] = {'valeur': '2020-2020', 'source': 'societe', 'reference': 'acceptation ACAL'}
p.simulation = sim
p.save(update_fields=['simulation'])
sortie({'cree': avant is None, 'avant': avant})`)
}

export async function restaurerMeteo(etat) {
  if (!etat) return
  await py(`import json
from apps.calepinage.models import ParametresCalepinage
co = U.objects.get(username='demo_admin').company
p = ParametresCalepinage.objects.filter(company=co).order_by('id').first()
if p is not None:
    if ${etat.cree ? 'True' : 'False'}:
        p.delete()
    else:
        p.simulation = json.loads(${JSON.stringify(JSON.stringify(etat.avant || {}))})
        p.save(update_fields=['simulation'])
sortie(1)`)
}

export async function designerMateriel(id) {
  const r = await py(`from apps.calepinage.models import Calepinage
from apps.calepinage.services.chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR
from apps.calepinage.services.electrique import enregistrer_entree
from apps.stock.selectors import produits_par_type_fiche_qs
from apps.stock.selectors_fiche_technique import produits_modules_qs, specs_for_produit
c = Calepinage.objects.get(pk=${Number(id)})
def premier(qs, champs):
    for p in qs:
        s = specs_for_produit(p) or {}
        if all(s.get(cle) not in (None, '') for cle, _ in champs):
            return {'id': p.pk, 'nom': p.nom}
    return None
module = premier(produits_modules_qs(c.company), CHAMPS_MODULE)
onduleur = premier(produits_par_type_fiche_qs(c.company, 'onduleur'), CHAMPS_ONDULEUR)
if module and onduleur:
    enregistrer_entree(c, {'module_produit': module['id'], 'onduleur_produit': onduleur['id']},
                       user=U.objects.get(username='demo_admin'))
sortie({'module': module, 'onduleur': onduleur})`)
  if (!r?.module || !r?.onduleur) throw new Error(`NON JOUABLE sur ce runner — matériel non désignable : ${JSON.stringify(r)}`)
  return r
}

/** La conception du lead (taille tirée de la facture), rangée tout de suite par l'écrivain unique du serveur : sans file de travaux sur le
 *  poste, la carte « Couvrir la facture » dirait « calcul en cours » sans fin. Aucun appel réseau. */
export async function calculerConception(lead) {
  return py(`import urllib.error
from apps.crm.models import Lead
from apps.ventes.conception.service import relancer
from apps.ventes.selectors_conception import conception_courante
l = Lead.objects.get(pk=${Number(lead)})
with mock.patch('urllib.request.urlopen', side_effect=urllib.error.URLError('hors de l ERP')):
    relancer(l, company=l.company, declencheur={'origine': 'remplissage', 'champs': []})
c = conception_courante(l.company, l.pk)
sortie({'rangee': c is not None, 'motif': None if c is None else c.get('motif')})`)
}
