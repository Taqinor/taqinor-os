"""ACAL261 (C-ACAL-035/042/116) — la liste blanche de la proposition publique
emporte surfaces de pose, module de chaque pan, retraits et zones
d'exclusion — GÉOMÉTRIE SEULE, jamais un prix ni un identifiant produit.

``public_views._safe_roof_layout`` réel, sur un Devis en base ; la forme
suit ``contract_samples/proposal_data.json`` (``exemple_roof_layout_riche``).

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_acal_liste_blanche_3d_publique"
"""
import copy
import json
from pathlib import Path
from types import SimpleNamespace

from django.test import SimpleTestCase, TestCase

from apps.ventes.public_views import _safe_roof_layout
from apps.ventes.tests._quote_engine_common import (
    make_client, make_company, make_devis, make_user)

CONTRAT = (Path(__file__).resolve().parent.parent / 'contract_samples'
           / 'proposal_data.json')

LAYOUT = {
    'version': 2,
    'modules': [{'id': 'm550', 'produitId': 575, 'libelle': 'Jinko Tiger 550',
                 'source': 'fiche', 'longueurMm': 2279, 'largeurMm': 1134,
                 'pmaxWc': 550, 'prix_vente': 3500, 'prix_achat': 2100}],
    'zones': [{'id': 'z1', 'label': 'Pan sud', 'vertices': [[0, 0], [1, 1]],
               'geometry': {'moduleId': 'm550', 'mode': 'free',
                            'azimuthDeg': 180, 'tiltDeg': 15, 'count': 2,
                            'panels': [{'cx': 1.0, 'cy': 2.0,
                                        'angleDeg': 17},
                                       {'cx': 3.0, 'cy': 2.0,
                                        'angleDeg': 17, 'marge': 12}]}}],
    'setbacksM': {'lateralM': 2, 'extremityM': 0.5, 'parapetM': 0.3,
                  'jointM': 0.02, 'prix': 99},
    'exclusionZones': [{'id': 'ex1', 'nature': 'INTERDITE',
                        'vertices': [[1, 1], [2, 1], [2, 2]],
                        'setbackM': 0.3, 'marge': 5}],
    'poseSurfaces': [{'id': 'omb1', 'kind': 'ombriere', 'label': 'Carport',
                      'contourM': [[0, 0], [20, 0], [20, 10], [0, 10]],
                      'tiltDeg': 10, 'rowAzimuthDeg': 90,
                      'moduleLongM': 2.279, 'moduleCourtM': 1.134,
                      'moduleWc': 550, 'produitId': 575,
                      'engine': {'modules': 60, 'rowPitchM': 3.1,
                                 'tables': [{'x0': 0.5, 'x1': 9.5,
                                             'y0': 0.5, 'y1': 3.6}],
                                 'prix_ht': 120000}}],
}

INTERDITES = ('prix', 'prix_vente', 'prix_achat', 'marge', 'produitId',
              'libelle', 'Jinko', 'prix_ht')


def _cles(noeud):
    if isinstance(noeud, dict):
        for cle, valeur in noeud.items():
            yield cle
            yield from _cles(valeur)
    elif isinstance(noeud, list):
        for valeur in noeud:
            yield from _cles(valeur)


class ListeBlanche3DPublique(TestCase):

    def setUp(self):
        company = make_company()
        self.devis = make_devis(company, make_user(company),
                                make_client(company),
                                [('Panneau mono 550W', '62', '1100')])
        self.devis.roof_layout = LAYOUT
        self.devis.save(update_fields=['roof_layout'])

    def test_modules_surfaces_retraits_exclusions_publies(self):
        safe = _safe_roof_layout(self.devis)
        self.assertEqual(safe['modules'], [
            {'id': 'm550', 'longueurMm': 2279, 'largeurMm': 1134,
             'pmaxWc': 550}])
        geo = safe['zones'][0]['geometry']
        self.assertEqual((geo['moduleId'], geo['mode']), ('m550', 'free'))
        self.assertEqual([p['angleDeg'] for p in geo['panels']], [17, 17])
        self.assertEqual(safe['setbacksM'], {
            'lateralM': 2, 'extremityM': 0.5, 'parapetM': 0.3,
            'jointM': 0.02})
        self.assertEqual(safe['exclusionZones'], [
            {'id': 'ex1', 'nature': 'INTERDITE',
             'vertices': [[1, 1], [2, 1], [2, 2]], 'setbackM': 0.3}])
        surface, = safe['poseSurfaces']
        self.assertEqual(surface['kind'], 'ombriere')
        self.assertEqual(surface['engine']['modules'], 60)
        self.assertEqual(surface['engine']['tables'],
                         [{'x0': 0.5, 'x1': 9.5, 'y0': 0.5, 'y1': 3.6}])
        self.assertEqual(surface['moduleWc'], 550)
        # Les clés publiées sont celles du contrat partagé.
        contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))
        riche = contrat['exemple_roof_layout_riche']['roof_layout']
        for cle in ('modules', 'setbacksM', 'exclusionZones', 'poseSurfaces'):
            self.assertIn(cle, riche)
            self.assertIn(cle, safe)
        # Le contour d'une surface s'écrit `vertices` OU `contourM` (prose du
        # contrat : « vertices|contourM ») ; l'exemple montre `vertices`, ce
        # layout porte `contourM` — l'alternative documentée, pas une clé
        # hors contrat.
        self.assertIn('vertices|contourM',
                      contrat['pourquoi_roof_layout_riche'])
        self.assertLessEqual(set(surface),
                             set(riche['poseSurfaces'][0]) | {'contourM'})
        self.assertLessEqual(set(safe['modules'][0]), set(riche['modules'][0]))

    def test_pose_ecrite_publiee_jamais_inventee(self):
        """Fondateur 05/12/2026 (DEV-202612-0012) — la pose écrite par l'atelier
        (``panelOrientation`` du pan, ``orient`` d'un module en pose mixte) est
        publiée ; une valeur hors énumération, ou absente, n'est jamais servie
        (mutant : retirer la recopie ⇒ la page redevine la pose et dessine
        tout en paysage sur un placement libre)."""
        cas = (('portrait', 'landscape', 'portrait', 'landscape'),
               ('mixed', 'portrait', 'mixed', 'portrait'),
               ('diagonale', 'travers', None, None),
               (None, None, None, None))
        for pan, module, pan_servi, module_servi in cas:
            with self.subTest(pan=pan, module=module):
                geo = copy.deepcopy(LAYOUT['zones'][0]['geometry'])
                if pan is not None:
                    geo['panelOrientation'] = pan
                if module is not None:
                    geo['panels'][0]['orient'] = module
                self.devis.roof_layout = dict(LAYOUT, zones=[dict(LAYOUT['zones'][0], geometry=geo)])
                self.devis.save(update_fields=['roof_layout'])
                servie = _safe_roof_layout(self.devis)['zones'][0]['geometry']
                self.assertEqual(servie.get('panelOrientation'), pan_servi)
                self.assertEqual(servie['panels'][0].get('orient'), module_servi)
                self.assertNotIn('orient', servie['panels'][1])

    def test_aucun_prix_ni_produit(self):
        safe = _safe_roof_layout(self.devis)
        cles = set(_cles(safe))
        for interdite in INTERDITES:
            self.assertNotIn(interdite, cles)
        texte = json.dumps(safe, ensure_ascii=False)
        self.assertNotIn('Jinko', texte)
        self.assertNotIn('575', texte)

    def test_zone_de_1200_cellules_publiee_entiere(self):
        """ACON50 (D-ACON-4) — plafond 2 000 PAR ZONE : 1 200 cellules publiées
        entières, 2 400 bornées à 2 000 (``count`` 2 400 gardé), 300 inchangé."""
        for posees, attendues in ((1200, 1200), (2400, 2000), (300, 300)):
            with self.subTest(posees=posees):
                zone = dict(LAYOUT['zones'][0], geometry={
                    'moduleId': 'm550', 'mode': 'free', 'count': posees,
                    'panels': [{'cx': float(i), 'cy': 0.0} for i in range(posees)]})
                self.devis.roof_layout = dict(LAYOUT, zones=[zone])
                self.devis.save(update_fields=['roof_layout'])
                geo = _safe_roof_layout(self.devis)['zones'][0]['geometry']
                self.assertEqual(len(geo['panels']), attendues)
                self.assertEqual(geo['count'], posees)

    def _calepinage(self, etat):
        from apps.calepinage.models import Calepinage

        return Calepinage.objects.create(
            company=self.devis.company, client_id=self.devis.client_id,
            devis=self.devis, titre='ACAL1196', roof_layout=LAYOUT,
            etat_conception=etat)

    def test_acal1196_brouillon_rapide_sans_vue_3d_puis_servie_une_fois_verifie(self):
        """ACAL1196 — brouillon à calepinage « rapide » : ``None`` (repli de
        l'affiche) ; le même calepinage vérifié (``complet``) : la géométrie
        d'aujourd'hui (mutant : retirer la garde ⇒ échec)."""
        servie = _safe_roof_layout(self.devis)
        calepinage = self._calepinage('rapide')
        self.assertEqual(self.devis.statut, 'brouillon')
        self.assertIsNone(_safe_roof_layout(self.devis))
        calepinage.etat_conception = 'complet'
        calepinage.save(update_fields=['etat_conception'])
        self.assertEqual(_safe_roof_layout(self.devis), servie)

    def test_acal1196_devis_envoye_garde_sa_vue_meme_rapide(self):
        """ACAL1196 — un devis non brouillon garde sa vue à l'octet (mutant :
        retirer la condition de statut ⇒ échec)."""
        servie = _safe_roof_layout(self.devis)
        self._calepinage('rapide')
        self.devis.statut = 'envoye'
        self.devis.save(update_fields=['statut'])
        self.assertEqual(json.dumps(_safe_roof_layout(self.devis), sort_keys=True),
                         json.dumps(servie, sort_keys=True))

    def _charge_publique(self):
        """La charge utile servie par la vue publique (client HTTP, jeton d'aperçu interne du lien)."""
        import uuid
        from decimal import Decimal

        from django.test import Client as DjangoClient

        from apps.ventes.models import LigneDevis, ShareLink
        from apps.ventes.tests._quote_engine_common import make_produit

        if not self.devis.lignes.filter(designation__icontains='onduleur').exists():  # le moteur refuse sans onduleur
            nom = 'Onduleur réseau Huawei 5kW'
            LigneDevis.objects.create(
                devis=self.devis, produit=make_produit(self.devis.company, nom, 'ACAL1196-OND', '8000'),
                designation=nom, quantite=Decimal('1'), prix_unitaire=Decimal('8000'), remise=Decimal('0'))

        jeton = str(uuid.uuid4())
        # Un brouillon n'est jamais servi au jeton client (ADEV11) : l'aperçu du commercial passe par le jeton interne.
        ShareLink.objects.create(company=self.devis.company, devis=self.devis, token=str(uuid.uuid4()),
                                 token_interne=jeton, niveau=ShareLink.NIVEAU_CONFIANCE)
        reponse = DjangoClient().get('/api/django/public/proposal/%s/data/' % jeton)
        self.assertEqual(reponse.status_code, 200)
        return reponse.json()

    def test_acal1196_vue_publique_brouillon_rapide_roof_layout_null(self):
        """ACAL1196 — la page publique d'un brouillon « rapide » reçoit ``roof_layout: null`` (motif journalisé,
        aucun calepinage par option) ; envoyé ou vérifié, la géométrie est servie (mutant : retirer la garde)."""
        calepinage = self._calepinage('rapide')
        with self.assertLogs('apps.ventes.public_views', level='INFO') as journal:
            charge = self._charge_publique()
        self.assertIn('roof_layout', charge)
        self.assertIsNone(charge['roof_layout'])
        self.assertNotIn('calepinage_options', charge)
        self.assertTrue(any('conception rapide non vérifiée : vue 3D non servie' in m for m in journal.output))
        self.devis.statut = 'envoye'
        self.devis.save(update_fields=['statut'])
        self.assertTrue(self._charge_publique()['roof_layout']['zones'])
        self.devis.statut = 'brouillon'
        self.devis.save(update_fields=['statut'])
        calepinage.etat_conception = 'complet'
        calepinage.save(update_fields=['etat_conception'])
        self.assertTrue(self._charge_publique()['roof_layout']['zones'])

    def test_acal1008_vue_publique_brouillon_rapide_sans_parametres_site(self):
        """ACAL1008 — la page publique d'un brouillon « rapide » ne reçoit pas l'annexe
        ``parametres_site`` (motif journalisé) ; le même calepinage vérifié la reçoit."""
        calepinage = self._calepinage('rapide')
        with self.assertLogs('apps.ventes.calepinage_options', level='INFO') as journal:
            charge = self._charge_publique()
        self.assertNotIn('parametres_site', charge)
        self.assertTrue(any('parametres_site omis' in m and 'conception rapide non vérifiée' in m
                            for m in journal.output), journal.output)
        calepinage.etat_conception = 'complet'
        calepinage.save(update_fields=['etat_conception'])
        self.assertIn('parametres_site', self._charge_publique())

    def test_ancien_devis_inchange(self):
        self.devis.roof_layout = {'version': 2, 'zones': []}
        self.devis.save(update_fields=['roof_layout'])
        self.assertIsNone(_safe_roof_layout(self.devis))

    def test_acal1240_pan_existant_publie_modules_retires_de_result_panels(self):
        """ACAL1240 — extension (pan A existant, 10 modules ; pan B neuf, 6) :
        la zone A porte ``existant: true``, ``result.panels`` ne compte que les
        6 modules vendus (mutant : publier tous les modules ⇒ 16, échec) ; sans
        pan existant, le layout est identique à l'octet."""
        def pan(ident, n, **extra):
            return dict(LAYOUT['zones'][0], id=ident, **extra, geometry={
                'moduleId': 'm550', 'mode': 'free', 'count': n,
                'panels': [{'cx': float(i), 'cy': 0.0} for i in range(n)]})
        sans = dict(LAYOUT, zones=[pan('a', 10), pan('b', 6)],
                    result={'panels': 16, 'kwc': 8.8})
        self.devis.roof_layout = sans
        self.devis.save(update_fields=['roof_layout'])
        servie = json.dumps(_safe_roof_layout(self.devis), sort_keys=True)
        self.assertEqual(json.loads(servie)['result']['panels'], 16)
        self.assertNotIn('existant', servie)
        self.devis.roof_layout = dict(
            sans, zones=[pan('a', 10, existant=True), pan('b', 6)])
        self.devis.statut = 'envoye'
        self.devis.save(update_fields=['roof_layout', 'statut'])
        safe = _safe_roof_layout(self.devis)
        self.assertEqual([z.get('existant') for z in safe['zones']], [True, None])
        self.assertEqual(safe['result']['panels'], 6)
        # Revue ACAL1240 — un pan existant qui ne porte que son compte (``geometry.count`` ou ``result.count``,
        # sans ``panels``) se lit comme le devis le lit (``pans_du_document``) : ses 10 modules ne sont pas vendus.
        self.devis.roof_layout = dict(sans, zones=[_pan_existant_compte_seul('a', 10), pan('b', 6)])
        self.devis.save(update_fields=['roof_layout'])
        self.assertEqual(_safe_roof_layout(self.devis)['result']['panels'], 6)
        self.devis.roof_layout = sans
        self.devis.save(update_fields=['roof_layout'])
        self.assertEqual(json.dumps(_safe_roof_layout(self.devis), sort_keys=True), servie)


def _pan_existant_compte_seul(ident, n, cle='count'):
    """Revue ACAL1240 — un pan existant sans ``geometry.panels`` : son compte seul
    (``geometry.count``, ou ``result.count`` pour la zone synthétique)."""
    zone = {'id': ident, 'label': 'Pan existant', 'vertices': [[0, 0], [1, 1]], 'existant': True}
    if cle == 'result':
        zone['result'] = {'count': n}
    else:
        zone['geometry'] = {'moduleId': 'm550', 'mode': 'free', 'count': n}
    return zone


class Lot25RepereTablesPublie(SimpleTestCase):
    """Lot 25 (D-ACAL-264) — ``engine.repereTables`` passe la liste blanche
    s'il vaut EXACTEMENT ``"rangees"`` (sans lui, la 3D client tournerait les
    tables d'un ancien champ à tort) ; toute autre valeur est tue. Sans base."""

    def _engine(self, **moteur):
        layout = copy.deepcopy(LAYOUT)
        layout['poseSurfaces'][0]['engine'].update(moteur)
        safe = _safe_roof_layout(SimpleNamespace(roof_layout=layout, statut='envoye', pk=None))
        return safe['poseSurfaces'][0]['engine']

    def test_marqueur_rangees_publie(self):
        engine = self._engine(repereTables='rangees')
        self.assertEqual(engine['repereTables'], 'rangees')
        self.assertEqual(engine['tables'], [{'x0': 0.5, 'x1': 9.5, 'y0': 0.5, 'y1': 3.6}])
        self.assertNotIn('prix_ht', engine)

    def test_absent_ou_autre_valeur_tu(self):
        self.assertNotIn('repereTables', self._engine())
        for valeur in ('Rangees', 'carte', '<script>', True, 1, None, ['rangees']):
            with self.subTest(valeur=valeur):
                self.assertNotIn('repereTables', self._engine(repereTables=valeur))


class Acal1240ExistantCompteSeulSansBase(SimpleTestCase):
    """Revue ACAL1240 — sans base (devis envoyé : aucune lecture du calepinage) :
    le compte des modules en place publié = celui du devis, quelle que soit la
    clé qui le porte ; seul ``existant`` s'ajoute à la zone publique."""

    def test_compte_seul_retire_de_result_panels(self):
        neuf = dict(LAYOUT['zones'][0], id='b')
        for cle in ('count', 'result'):
            with self.subTest(cle=cle):
                layout = dict(LAYOUT, zones=[_pan_existant_compte_seul('a', 10, cle), neuf],
                              result={'panels': 12, 'kwc': 6.6})
                safe = _safe_roof_layout(SimpleNamespace(roof_layout=layout, statut='envoye', pk=None))
                self.assertEqual(safe['result']['panels'], 2)
                self.assertEqual([z.get('existant') for z in safe['zones']], [True, None])
                self.assertEqual(set(safe['zones'][0]) - {'id', 'label', 'vertices', 'geometry'}, {'existant'})


class ListeBlancheVisionneuseSoleil(SimpleTestCase):
    """D-ACAL-132/137 — la clé ``visionneuse_soleil`` est une liste blanche :
    à AUCUNE profondeur un libellé, un prix, un prix d'achat, un ``produitId``,
    l'``id`` d'un objet voisin, la méthode ou les hypothèses du calcul d'accès.
    Sans base (``SimpleTestCase`` refuse toute requête : la fonction n'en fait
    aucune)."""

    def test_aucune_cle_interdite_a_aucune_profondeur(self):
        from apps.ventes.models import ShareLink
        from apps.ventes.public.visionneuse_soleil import (
            visionneuse_soleil_publique)
        layout = copy.deepcopy(LAYOUT)
        geo = layout['zones'][0]['geometry']
        geo['solarAccess'] = {'values': [0.5, 0.25], 'method': 'm-interne',
                              'assumptions': ['h-interne'], 'prix': 1,
                              'computedAt': '2026-11-20T09:14:05.000Z'}
        layout['environment'] = [{
            'id': 'env-1', 'label': 'Jinko voisin', 'kind': 'batiment',
            'centerLng': -7.6, 'centerLat': 33.5, 'heightM': 9, 'prix': 99,
            'prix_achat': 2100, 'produitId': 575, 'marge': 12,
            'footprint': [[-7.6, 33.5], [-7.59, 33.5], [-7.59, 33.49]]}]
        layout['scene'] = {'sunDay': 172, 'sunHour': 12, 'prix_vente': 3500}
        devis = SimpleNamespace(roof_layout=layout, statut='envoye', pk=None)
        cle = visionneuse_soleil_publique(devis, _safe_roof_layout(devis),
                                          ShareLink.NIVEAU_CONFIANCE)
        self.assertEqual(cle['zones'][0]['acces'], [0.5, 0.25])
        self.assertEqual(len(cle['environnement']), 1)
        cles = set(_cles(cle))
        for interdite in INTERDITES + ('label', 'method', 'assumptions',
                                       'values', 'solarAccess'):
            self.assertNotIn(interdite, cles)
        texte = json.dumps(cle, ensure_ascii=False)
        for fuite in ('Jinko', 'env-1', 'm-interne', 'h-interne', '575', '2100'):
            self.assertNotIn(fuite, texte)
        self.assertLessEqual(cles, {
            'version', 'zones', 'environnement', 'instant_choisi', 'index',
            'id', 'acces', 'calcule_le', 'kind', 'centerLng', 'centerLat',
            'heightM', 'crownDiameterM', 'evergreen', 'footprint', 'lengthM',
            'widthM', 'diameterM', 'trace', 'epaisseurM', 'jour', 'heure'})
