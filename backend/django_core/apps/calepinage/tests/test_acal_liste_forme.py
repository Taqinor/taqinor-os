"""ACAL196 — la LISTE des calepinages publie la forme du contrat.

Ce qui est prouvé ici (HTTP réels, jamais une doublure) :

* une ligne « client seul » porte ``reference`` (égale à celle du détail),
  ``image`` (chemin RELATIF du proxy Django, aucune signature par ligne),
  ``modifie_le`` (ISO) et ``client_apercu {id, nom}`` — toutes les clés
  du contrat ``calepinage_liste.json`` ;
* ``?q=`` trouve la ligne par le TITRE, par la RÉFÉRENCE affichée
  (CAL-AAMM-NNNN), par le NOM DU LEAD rattaché et par le NOM DU CLIENT ;
* les statuts publiés par le contrat sont ceux du modèle ;
* le budget de requêtes de la liste ne grandit pas avec le nombre de lignes.

Run :
    python manage.py test apps.calepinage.tests.test_acal_liste_forme -v2
"""
import json
import pathlib
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage
from apps.calepinage.services.presentation import reference_calepinage
from apps.calepinage.services.variantes import creer_variante
from apps.ventes.models import Devis, LigneDevis
from core.test_utils import AssertQueryBudgetMixin

from . import test_calx390_budgets_requetes as calx390
from .test_api_liste import URL, BaseApiCalepinage, url_detail
from .test_calx390_budgets_requetes import budget_du_manifeste, semer_file_simulee

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')
CONTRAT = json.loads(
    (ECHANTILLONS / 'calepinage_liste.json').read_text(encoding='utf-8'))

#: Clés posées au contrat AVANT leur producteur (PACT10) : la tâche nommée les
#: sert et retire son entrée dans le même commit.
EN_ATTENTE_LISTE = {}


class FormeDeLaListeTest(BaseApiCalepinage):
    def _ligne(self, calepinage, **params):
        reponse = self.api.get(URL, params)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return next(ligne for ligne in self._lignes(reponse)
                    if ligne['id'] == calepinage.pk)

    def test_ligne_client_seul_porte_reference_image_modifie_le_client_apercu(
            self):
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a,
            titre='Toiture hangar', roof_image='calepinage/roof/hangar.png')

        ligne = self._ligne(calepinage)
        detail = self.api.get(url_detail(calepinage.pk))

        # Toutes les clés du contrat sont servies (le sérialiseur en publie
        # d'autres, jamais moins).
        attendues = (set(CONTRAT['exemple_client_seul']['results'][0])
                     - set(EN_ATTENTE_LISTE))
        self.assertEqual(sorted(attendues - set(ligne)), [])
        self.assertEqual(ligne['reference'], detail.data['reference'])
        self.assertEqual(ligne['reference'], reference_calepinage(calepinage))
        self.assertRegex(ligne['reference'], r'^CAL-\d{4}-\d{4}$')
        # Chemin RELATIF du proxy Django : jamais une URL MinIO signée.
        self.assertEqual(
            ligne['image']['url'],
            f'/api/django/calepinage/calepinages/{calepinage.pk}'
            '/roof-image/fichier/')
        self.assertNotIn('X-Amz', json.dumps(ligne['image']))
        self.assertEqual(
            sorted(ligne['image']), ['expire_le', 'genere_le', 'url'])
        self.assertTrue(ligne['modifie_le'])
        self.assertEqual(ligne['client'], self.client_a.pk)
        self.assertEqual(ligne['client_apercu']['id'], self.client_a.pk)
        self.assertEqual(ligne['client_apercu']['nom'], 'Bâtiment Atlas')
        # ACAL1750 — pas de clé morte `ville` : le client n'a pas de colonne ville.
        self.assertEqual(sorted(ligne['client_apercu']), ['id', 'nom'])

    def test_sans_rendu_ni_client_trois_null_et_client_apercu_nul(self):
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Sans rendu')

        ligne = self._ligne(calepinage)

        self.assertEqual(ligne['image'], {'url': None, 'genere_le': None,
                                          'expire_le': None})
        self.assertIsNone(ligne['client_apercu'])

    def test_client_apercu_est_en_lecture_seule(self):
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, titre='Usine')

        reponse = self.api.patch(
            url_detail(calepinage.pk),
            {'client_apercu': {'id': 1, 'nom': 'x'}},
            format='json')

        self.assertEqual(reponse.status_code, 400)
        self.assertIn('client_apercu', reponse.data)


class RechercheDeLaListeTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.hangar = Calepinage.objects.create(
            company=self.company, client=self.client_a,
            lead_id=self.lead.pk, titre='Toiture hangar')
        self.autre_ligne = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_2.pk, titre='Villa')

    def _ids(self, q):
        reponse = self.api.get(URL, {'q': q})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return {ligne['id'] for ligne in self._lignes(reponse)}

    def test_recherche_par_reference_par_nom_de_lead_et_de_client(self):
        # Le TITRE.
        self.assertEqual(self._ids('hangar'), {self.hangar.pk})
        # La RÉFÉRENCE affichée, telle que la liste la montre.
        self.assertEqual(self._ids(reference_calepinage(self.hangar)),
                         {self.hangar.pk})
        # Le NOM DU LEAD rattaché (« Toiture Anfa »).
        self.assertEqual(self._ids('Anfa'), {self.hangar.pk})
        # Le NOM DU CLIENT rattaché (« Bâtiment Atlas »).
        self.assertEqual(self._ids('Atlas'), {self.hangar.pk})

    def test_recherche_par_ville_du_client_et_du_lead(self):
        """Maquette « Liste » (« Client, ville ou lead ») : la VILLE du lead
        rattaché est cherchée (le client n'a pas de ville), bornées société."""
        from apps.crm.models import Lead

        Lead.objects.filter(pk=self.lead.pk).update(ville='Essaouira')
        Lead.objects.filter(pk=self.lead_2.pk).update(ville='Tétouan')
        Lead.objects.create(company=self.autre, nom='Voisin', ville='Tétouan')
        etranger = Calepinage.objects.create(
            company=self.autre, lead_id=999, titre='Ailleurs')

        self.assertEqual(self._ids('Essaouira'), {self.hangar.pk})
        self.assertEqual(self._ids('essaou'), {self.hangar.pk})
        self.assertEqual(self._ids('Tétouan'), {self.autre_ligne.pk})
        self.assertNotIn(etranger.pk, self._ids('Tétouan'))
        self.assertEqual(self._ids('Quelquepartintrouvable'), set())

    def test_recherche_ville_au_dela_des_cinquante_premiers_leads(self):
        """T4-X3-010 — « Rabat » doit trouver TOUS les calepinages de Rabat :
        ``_condition_recherche`` ne retenait que les 50 premiers leads (par nom)
        et perdait le reste en silence."""
        from apps.calepinage.selectors import appliquer_filtres_liste
        from apps.crm.models import Lead

        attendus = set()
        for i in range(55):
            lead = Lead.objects.create(company=self.company,
                                       nom='A lead %02d' % i, ville='Rabat')
            attendus.add(Calepinage.objects.create(
                company=self.company, lead_id=lead.pk).pk)
        dernier = Lead.objects.create(company=self.company, nom='Zorro',
                                      ville='Rabat')
        attendus.add(Calepinage.objects.create(
            company=self.company, lead_id=dernier.pk).pk)
        etranger = Lead.objects.create(company=self.autre, nom='Voisin',
                                       ville='Rabat')
        Calepinage.objects.create(company=self.autre, lead_id=etranger.pk)

        trouves = set(appliquer_filtres_liste(
            Calepinage.objects.filter(company=self.company), q='Rabat',
            company=self.company).values_list('pk', flat=True))

        self.assertEqual(trouves, attendus)

    def test_titre_de_repli_calepinage_diese_numero_est_trouve(self):
        """ACAL948 — « Calepinage #12 » et « #12 » trouvent le 12 sans titre,
        pas le 120 ; l'égalité porte sur le numéro."""
        sans_titre = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk)
        autre = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_2.pk)
        for terme in (f'Calepinage #{sans_titre.pk}', f'#{sans_titre.pk}',
                      f'calepinage # {sans_titre.pk}'):
            with self.subTest(terme=terme):
                trouves = self._ids(terme)
                self.assertIn(sans_titre.pk, trouves)
                self.assertNotIn(autre.pk, trouves)
        # un numéro qui n'est qu'une sous-chaîne ne remonte pas
        self.assertNotIn(sans_titre.pk, self._ids(f'#{sans_titre.pk}0'))

    def test_recherche_ne_sort_pas_de_la_societe(self):
        etranger = Calepinage.objects.create(
            company=self.autre, lead_id=999, titre='Toiture hangar voisine')

        self.assertNotIn(etranger.pk, self._ids('hangar'))
        self.assertNotIn(etranger.pk,
                         self._ids(reference_calepinage(etranger)))

    def test_une_reference_inconnue_ne_rend_rien(self):
        self.assertEqual(self._ids('CAL-2601-9999'), set())


class TriParTitreAfficheTest(BaseApiCalepinage):
    """T4-X3-011 — « Tri : Titre » range le titre que la carte AFFICHE
    (``CalepinageList.helpers.js::identiteCarte`` : client, sinon lead, sinon
    titre, sinon « Calepinage #N »), sans tenir compte de la casse ni des accents."""

    def _creer(self, **champs):
        return Calepinage.objects.create(
            company=self.company, lead_id=champs.pop('lead_id', 9_999_999),
            **champs)

    def test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents(self):
        zebre = self._creer(titre='zèbre')
        eric = self._creer(titre='Éric')
        abel = self._creer(titre='abel')
        repli = self._creer(titre='')
        # La carte montre le CLIENT avant le titre saisi.
        atlas = self._creer(titre='zzz dernier', client=self.client_a)

        reponse = self.api.get(URL, {'ordering': 'titre'})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        ids = [ligne['id'] for ligne in self._lignes(reponse)]
        self.assertEqual(
            ids, [abel.pk, atlas.pk, repli.pk, eric.pk, zebre.pk])

        reponse = self.api.get(URL, {'ordering': '-titre'})
        ids = [ligne['id'] for ligne in self._lignes(reponse)]
        self.assertEqual(
            ids, [zebre.pk, eric.pk, repli.pk, atlas.pk, abel.pk])


class StatutsEtBudgetTest(BaseApiCalepinage):
    def test_statuts_publies_egalent_choices(self):
        publies = [(ligne['valeur'], ligne['libelle'])
                   for ligne in CONTRAT['statuts_publies']]
        self.assertEqual(publies, [(valeur, str(libelle))
                                   for valeur, libelle
                                   in Calepinage.Statut.choices])

    def test_budget_requetes_de_la_liste(self):
        def mesurer(nombre):
            Calepinage.objects.filter(company=self.company).delete()
            for rang in range(nombre):
                Calepinage.objects.create(
                    company=self.company, client=self.client_a,
                    titre=f'Toiture {rang}', roof_image=f'r/{rang}.png')
            self.api.get(URL)  # chauffe les caches de processus
            with CaptureQueriesContext(connection) as requetes:
                reponse = self.api.get(URL)
            self.assertEqual(reponse.status_code, 200)
            return len(requetes)

        # Pas de requête PAR ligne : le compte ne bouge pas de 5 à 15 lignes.
        self.assertEqual(mesurer(5), mesurer(15))


class ContratDeLaCarteTest(SimpleTestCase):
    """ACAL1308 — les chiffres de la carte au contrat, avec leurs règles d'absence."""

    def _lignes(self):
        return {cle: CONTRAT[cle]['results'][0]
                for cle in ('exemple', 'exemple_client_seul', 'exemple_sans_image')}

    def test_chaque_ligne_porte_les_cles_de_la_carte(self):
        for cle, ligne in self._lignes().items():
            for nom in ('kwc', 'production_kwh_an', 'production_nature', 'points_a_regler',
                        'points_a_regler_lu_le', 'points_a_regler_perime',
                        'client_apercu', 'lead'):
                self.assertIn(nom, ligne, cle)
        self.assertEqual(sorted(CONTRAT['exemple']['compteurs_statut']),
                         ['brouillon', 'perime', 'refuse', 'tous', 'valide'])

    def test_points_a_regler_entier_ou_nul_jamais_zero_invente(self):
        lignes = self._lignes()
        rangee = lignes['exemple']
        self.assertIsInstance(rangee['points_a_regler'], int)
        self.assertNotIsInstance(rangee['points_a_regler'], bool)
        self.assertRegex(rangee['points_a_regler_lu_le'], r'^\d{4}-\d{2}-\d{2}T')
        self.assertIs(rangee['points_a_regler_perime'], False)
        # Jamais lu : les trois clés nulles.
        jamais = lignes['exemple_client_seul']
        self.assertEqual([jamais['points_a_regler'], jamais['points_a_regler_lu_le'],
                          jamais['points_a_regler_perime']], [None, None, None])
        # Document changé depuis la lecture : plus de nombre, la date reste, « à relire ».
        perime = lignes['exemple_sans_image']
        self.assertIsNone(perime['points_a_regler'])
        self.assertIsNotNone(perime['points_a_regler_lu_le'])
        self.assertIs(perime['points_a_regler_perime'], True)
        self.assertIn('points_a_regler', CONTRAT['pourquoi'])

    def test_apercu_toit_trace_normalise_ou_nul(self):
        """ACAL1334 — un tracé de contours de 0 à 100, ou ``null`` : ni image ni URL."""
        lignes = self._lignes()
        self.assertIsNone(lignes['exemple_sans_image']['apercu_toit'])
        for cle in ('exemple', 'exemple_client_seul'):
            apercu = lignes[cle]['apercu_toit']
            self.assertEqual(sorted(apercu), ['contours', 'viewBox'], cle)
            self.assertEqual(apercu['viewBox'], '0 0 100 100')
            self.assertTrue(apercu['contours'])
            for contour in apercu['contours']:
                self.assertGreaterEqual(len(contour), 3)
                for x, y in contour:
                    self.assertTrue(0 <= x <= 100 and 0 <= y <= 100, (cle, x, y))
            self.assertNotIn('http', json.dumps(apercu))
        self.assertIn('apercu_toit', CONTRAT['pourquoi'])

    def test_apercu_du_toit_pur(self):
        """ACAL1335 — le tracé lu sur ``outline`` à défaut de pans ; rien ⇒ None."""
        from apps.calepinage.services.lecture_liste import _apercu_du_toit

        self.assertIsNone(_apercu_du_toit(None))
        self.assertIsNone(_apercu_du_toit({'zones': []}))
        contour = _apercu_du_toit({'outline': [[33.0, -7.0], [33.0, -6.999], [33.001, -6.999]]})
        self.assertEqual(len(contour['contours']), 1)
        self.assertTrue(all(0 <= v <= 100 for p in contour['contours'][0] for v in p))

    def test_kwc_et_production_nombres_ou_nuls(self):
        for cle, ligne in self._lignes().items():
            self.assertTrue(ligne['kwc'] is None or isinstance(ligne['kwc'], float), cle)
            self.assertTrue(ligne['production_kwh_an'] is None
                            or isinstance(ligne['production_kwh_an'], int), cle)


class LectureDeLaCarteSansBaseTest(SimpleTestCase):
    """kWc et production de la carte : lus sur ce qui est enregistré, jamais inventés."""

    def test_kwc_du_document_arrondi_au_centieme_ou_none(self):
        from apps.calepinage.services.lecture_liste import kwc_pose

        self.assertEqual(kwc_pose(SimpleNamespace(_liste_mesures={'kwc': 6.9555})), 6.96)
        self.assertIsNone(kwc_pose(SimpleNamespace(_liste_mesures={'kwc': None})))
        self.assertIsNone(kwc_pose(SimpleNamespace(_liste_mesures={})))

    def test_production_enregistree_servie_en_entier(self):
        from apps.calepinage.services.lecture_liste import production_annuelle

        ligne = SimpleNamespace(_liste_p50_texte='11480.4', _liste_modules_simules_texte='12',
                                _liste_mesures={'modules': 12})
        self.assertEqual(production_annuelle(ligne), 11480)

    def test_pas_de_production_sans_simulation_ligne_non_annotee_ou_toit_change(self):
        from apps.calepinage.services.lecture_liste import production_annuelle

        self.assertIsNone(production_annuelle(SimpleNamespace(_liste_mesures={})))  # non annotée
        self.assertIsNone(production_annuelle(SimpleNamespace(
            _liste_p50_texte=None, _liste_modules_simules_texte=None, _liste_mesures={})))
        # La simulation décrivait 12 modules, le document en pose 16 : jamais un chiffre périmé.
        self.assertIsNone(production_annuelle(SimpleNamespace(
            _liste_p50_texte='11480', _liste_modules_simules_texte='12',
            _liste_mesures={'modules': 16})))

    def test_le_kwc_simule_complete_un_document_sans_puissance_de_module(self):
        """F4 — la carte lit aussi le bloc ``pose`` du résultat enregistré (annoté en SQL) : il est
        transmis à ``mesures_du_document``, qui ne l'emploie que s'il décrit CE document."""
        from unittest import mock

        from apps.calepinage.services.lecture_liste import kwc_pose

        ligne = SimpleNamespace(roof_layout={'result': {}}, _liste_modules_simules_texte='12',
                                _liste_kwc_simule_texte='6.96')
        with mock.patch('apps.calepinage.services.mesures.mesures_du_document',
                        return_value={'modules': 12, 'kwc': 6.96}) as lecture:
            self.assertEqual(kwc_pose(ligne), 6.96)
        self.assertEqual(lecture.call_args.args[1], {'pose': {'total_modules': 12.0, 'kwc': 6.96}})
        # Pas de simulation (ou pose incomplète) : le document seul, jamais un nombre inventé.
        sans = SimpleNamespace(roof_layout={'result': {}}, _liste_modules_simules_texte=None,
                               _liste_kwc_simule_texte=None)
        with mock.patch('apps.calepinage.services.mesures.mesures_du_document',
                        return_value={'modules': None, 'kwc': None}) as lecture:
            self.assertIsNone(kwc_pose(sans))
        self.assertIsNone(lecture.call_args.args[1])

    def test_acal1309_un_seul_kwc_entre_la_carte_et_le_detail(self):
        """C2 (lot 15) — le kWc de la carte et celui de la production qu'elle sert : un seul chiffre.
        Sans bloc ``pose``, ``production.total.kwc`` (le kWc du détail) complète un document sans
        fiche ; une simulation faite à un autre kWc que le document ne sert pas son P50."""
        from apps.calepinage.services.lecture_liste import kwc_pose, production_annuelle

        def ligne(mesures, kwc_production, **autres):
            return SimpleNamespace(_liste_mesures=mesures, _liste_p50_texte='30500',
                                   _liste_modules_simules_texte=None, _liste_kwc_simule_texte=None,
                                   _liste_kwc_production_texte=kwc_production, **autres)

        sans_fiche = ligne({'modules': 30, 'kwc': None}, '21.45')
        self.assertEqual(kwc_pose(sans_fiche), 21.45)
        self.assertEqual(production_annuelle(sans_fiche), 30500)
        autre_kwc = ligne({'modules': 30, 'kwc': 21.45}, '20.02')
        self.assertEqual(kwc_pose(autre_kwc), 21.45)
        self.assertIsNone(production_annuelle(autre_kwc))
        meme_kwc = ligne({'modules': 30, 'kwc': 21.45}, '21.45')
        self.assertEqual(production_annuelle(meme_kwc), 30500)
        # Le kWc d'une simulation d'un AUTRE toit (autre compte de modules) ne complète rien.
        autre_toit = ligne({'modules': 30, 'kwc': None}, '20.02')
        autre_toit._liste_modules_simules_texte = '28'
        self.assertIsNone(kwc_pose(autre_toit))
        self.assertIsNone(production_annuelle(autre_toit))

    def test_acal2070_la_pose_simulee_nommee_n_est_plus_celle_du_document(self):
        """ACAL2070 — même nombre de modules, même kWc, mais la pose simulée nommée par le
        résultat n'est plus le ``layout_hash`` du document : aucun P50. Résultat d'avant
        ACAL2070 (aucune empreinte rangée) : les autres gardes restent seules juges."""
        from apps.calepinage.services.lecture_liste import production_annuelle

        def ligne(rangee, courante):
            return SimpleNamespace(_liste_p50_texte='11480.4', _liste_modules_simules_texte='12',
                                   _liste_mesures={'modules': 12}, layout_hash=courante,
                                   _liste_empreinte_pose_simulee=rangee)

        self.assertEqual(production_annuelle(ligne('a' * 64, 'a' * 64)), 11480)
        self.assertIsNone(production_annuelle(ligne('a' * 64, 'b' * 64)))
        self.assertIsNone(production_annuelle(ligne('a' * 64, '')))
        self.assertEqual(production_annuelle(ligne(None, 'b' * 64)), 11480)

    def test_acal2070_simulee_par_la_chaine_reelle_puis_pose_modifiee_la_liste_ne_sert_rien(self):
        """ACAL2070 — sans base : la VRAIE simulation (rien d'écrit) range l'empreinte de la pose
        dans son résultat ; relu tel que stocké (JSON) puis extrait comme ``annoter`` le fait en
        SQL, il sert son P50 tant que la pose est celle simulée, plus rien une fois la pose
        modifiée (même nombre de modules) — et relire deux fois rend la même réponse."""
        import copy

        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE
        from apps.ventes.domain.geometrie import layout_hash

        from .test_calx5_simulation import LAYOUT, _Calepinage, _simuler

        simule = _Calepinage(layout=copy.deepcopy(LAYOUT))
        simule.layout_hash = layout_hash(simule.roof_layout)
        rangee = json.loads(json.dumps(_simuler(calepinage=simule)['blocs']))  # rouvert
        self.assertEqual(rangee[CLE_EMPREINTE_POSE], simule.layout_hash)
        p50 = int(round(rangee['production']['total']['p50_kwh']))

        def texte(*chemin):  # ``KeyTextTransform`` : l'opérateur ->> de PostgreSQL
            valeur = rangee
            for cle in chemin:
                valeur = valeur.get(cle) if isinstance(valeur, dict) else None
            return valeur if valeur is None or isinstance(valeur, str) else json.dumps(valeur)

        def ligne(layout):
            return SimpleNamespace(**{
                'roof_layout': layout, 'layout_hash': layout_hash(layout),
                lecture_liste._ATTR_P50: texte('production', 'total', 'p50_kwh'),
                lecture_liste._ATTR_KWC_PRODUCTION: texte('production', 'total', 'kwc'),
                lecture_liste._ATTR_MODULES_SIMULES: texte('pose', 'total_modules'),
                lecture_liste._ATTR_KWC_SIMULE: texte('pose', 'kwc'),
                lecture_liste._ATTR_EMPREINTE_POSE: texte(CLE_EMPREINTE_POSE)})

        self.assertEqual(lecture_liste.production_annuelle(ligne(simule.roof_layout)), p50)
        retouche = copy.deepcopy(LAYOUT)
        retouche['zones'][0]['geometry']['tiltDeg'] = 30.0
        modifiee = ligne(retouche)
        self.assertIsNone(lecture_liste.production_annuelle(modifiee))
        self.assertIsNone(lecture_liste.production_annuelle(modifiee))  # relire : identique

    def test_lot69_materiel_change_la_nature_est_dite_et_le_p50_n_est_pas_servi(self):
        """Lot 69 — sans base : l'en-tête rangé nomme l'empreinte du calcul ; l'empreinte du jour
        (matériel changé) diffère ⇒ ni P50 ni silence : « simulation_perimee »."""
        from unittest import mock

        from apps.calepinage.services.lecture_liste import production_annuelle, production_nature

        def ligne():
            return SimpleNamespace(_liste_p50_texte='10106.4', _liste_modules_simules_texte='8',
                                   _liste_mesures={'modules': 8}, _liste_hash_simulation='a' * 64)

        cible = 'apps.calepinage.services.electrique.empreinte_simulation_du_jour'
        with mock.patch(cible, return_value='b' * 64):
            perimee = ligne()
            self.assertIsNone(production_annuelle(perimee))
            self.assertEqual(production_nature(perimee), 'simulation_perimee')
        with mock.patch(cible, return_value='a' * 64) as jour:
            fraiche = ligne()
            self.assertEqual(production_annuelle(fraiche), 10106)
            self.assertEqual(production_nature(fraiche), 'simulation')
            self.assertEqual(jour.call_count, 1)  # jugée UNE fois par ligne


class CompteursEtCarteDeLaListeTest(BaseApiCalepinage):
    """D07-L6 — « compteurs_statut » et les deux chiffres de la carte (test à base : non lancé)."""

    def test_les_compteurs_ignorent_le_filtre_de_statut_et_comptent_la_societe(self):
        for rang in range(2):
            Calepinage.objects.create(company=self.company, client=self.client_a, titre=f'B{rang}')
        Calepinage.objects.create(company=self.company, client=self.client_a, titre='R',
                                  approbation={'etat': 'refuse'})
        Calepinage.objects.create(company=self.autre, lead_id=999, titre='Voisin')

        reponse = self.api.get(URL, {'statut': 'brouillon'})

        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(len(self._lignes(reponse)), 2)
        self.assertEqual(reponse.data['compteurs_statut'],
                         {'tous': 3, 'brouillon': 2, 'valide': 0, 'perime': 0, 'refuse': 1})

    def test_la_ligne_porte_kwc_et_production_nuls_sans_simulation(self):
        calepinage = Calepinage.objects.create(company=self.company, client=self.client_a, titre='Nu')

        ligne = next(ligne for ligne in self._lignes(self.api.get(URL)) if ligne['id'] == calepinage.pk)

        self.assertIsNone(ligne['kwc'])
        self.assertIsNone(ligne['production_kwh_an'])

    def test_la_production_enregistree_est_lue_sans_charger_le_resultat(self):
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, titre='Simule',
            resultat={'production': {'total': {'p50_kwh': 11480.4}}})

        ligne = next(ligne for ligne in self._lignes(self.api.get(URL)) if ligne['id'] == calepinage.pk)

        self.assertEqual(ligne['production_kwh_an'], 11480)


class PoseModifieeApresSimulationTest(BaseApiCalepinage):
    """ACAL2070 — la liste ne sert jamais le P50 d'une pose modifiée après la simulation."""

    def _production(self, calepinage):
        from unittest import mock

        # Ces essais jugent la POSE : le jugement du matériel (lot 69) a ses propres essais
        # (``test_api_liste.py::ProductionPerimeeParLeMaterielTest``), il est tenu pour frais ici.
        with mock.patch('apps.calepinage.services.lecture_liste._simulation_a_jour', return_value=True):
            reponse = self.api.get(URL, {'page_size': 50})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return next(ligne for ligne in self._lignes(reponse)
                    if ligne['id'] == calepinage.pk)['production_kwh_an']

    def test_une_pose_modifiee_apres_simulation_ne_sert_plus_l_ancienne_production(self):
        import copy

        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE
        from apps.ventes.domain.geometrie import layout_hash

        from .test_calx5_simulation import LAYOUT, _Calepinage, _simuler

        # La VRAIE simulation (chaîne réelle, rien d'écrit) nomme la pose qu'elle a simulée.
        simule = _Calepinage(layout=copy.deepcopy(LAYOUT))
        simule.layout_hash = layout_hash(simule.roof_layout)
        blocs = _simuler(calepinage=simule)['blocs']
        self.assertEqual(blocs[CLE_EMPREINTE_POSE], simule.layout_hash)
        p50 = int(round(blocs['production']['total']['p50_kwh']))
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, titre='Simule puis retouche',
            roof_layout=simule.roof_layout, layout_hash=simule.layout_hash, resultat=blocs)
        self.assertEqual(self._production(calepinage), p50)

        # La pose change (même nombre de modules, autre inclinaison) : plus l'ancien P50.
        retouche = copy.deepcopy(LAYOUT)
        retouche['zones'][0]['geometry']['tiltDeg'] = 30.0
        Calepinage.objects.filter(pk=calepinage.pk).update(
            roof_layout=retouche, layout_hash=layout_hash(retouche))
        self.assertIsNone(self._production(calepinage))

    # ── ACAL2070 (reprise) — « déjà calculé » renomme la pose simulée ──────────

    def _layout_ensoleille(self, calcule_le):
        import copy

        from .test_calx5_simulation import LAYOUT

        layout = copy.deepcopy(LAYOUT)
        layout['zones'][0]['geometry']['solarAccess'] = {
            'values': [1.0] * 12, 'computedAt': calcule_le}
        return layout

    def _simule_en_base(self):
        """Un calepinage EN BASE simulé par la vraie chaîne (météo rejouée,
        matériel et réglages du cas) : son P50 est servi par la liste."""
        from apps.calepinage.services.simulation import simuler_calepinage
        from apps.ventes.domain.geometrie import layout_hash

        from .acal_livrables_helpers import patch_materiel
        from .test_calx5_simulation import _ClientRejoue

        layout = self._layout_ensoleille('2026-10-01T10:00:00Z')
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, titre='Simule en base',
            roof_layout=layout, layout_hash=layout_hash(layout))
        with patch_materiel():
            rendu = simuler_calepinage(calepinage, client=_ClientRejoue(),
                                       enregistrer=True)
        self.assertFalse(rendu['deja_calcule'])
        calepinage.refresh_from_db()
        p50 = int(round(calepinage.resultat['production']['total']['p50_kwh']))
        self.assertEqual(self._production(calepinage), p50)
        return calepinage, p50

    def _hash_entree(self, calepinage):
        from apps.calepinage.services.simulation import construire_contexte

        from .acal_livrables_helpers import patch_materiel

        with patch_materiel():
            return construire_contexte(calepinage)[1]['hash_entree']

    def _retoucher(self, calepinage, layout):
        """La pose enregistrée change : document ET empreinte imprimée."""
        from apps.ventes.domain.geometrie import layout_hash

        Calepinage.objects.filter(pk=calepinage.pk).update(
            roof_layout=layout, layout_hash=layout_hash(layout))
        calepinage.refresh_from_db()

    def _simuler_au_bouton(self, calepinage):
        from unittest import mock

        from .acal_livrables_helpers import patch_materiel

        with patch_materiel(), mock.patch('core.jobs.submit') as soumettre:
            soumettre.return_value = mock.Mock(
                pk=1, statut='pending', kind='calepinage', progress_pct=0,
                message_erreur='')
            return self.api.post(
                f'/api/django/calepinage/calepinages/{calepinage.pk}/simuler/',
                {}, format='json')

    def _sans_cle_de_pose(self, resultat):
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE

        return {cle: valeur for cle, valeur in resultat.items()
                if cle != CLE_EMPREINTE_POSE}

    def test_simuler_deja_calcule_rend_le_chiffre_d_une_pose_retouchee_sans_effet(self):
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE

        calepinage, p50 = self._simule_en_base()
        avant_hash, avant_pose = self._hash_entree(calepinage), calepinage.layout_hash
        avant = calepinage.resultat

        # Ensoleillement recalculé : l'empreinte imprimée bouge, pas l'entrée.
        self._retoucher(calepinage, self._layout_ensoleille('2026-10-06T08:00:00Z'))
        self.assertNotEqual(calepinage.layout_hash, avant_pose)
        self.assertEqual(self._hash_entree(calepinage), avant_hash)
        self.assertIsNone(self._production(calepinage))

        reponse = self._simuler_au_bouton(calepinage)

        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertTrue(reponse.data['deja_calcule'])
        self.assertEqual(self._production(calepinage), p50)  # le chiffre REVIENT
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.resultat[CLE_EMPREINTE_POSE], calepinage.layout_hash)
        # Seule la clé de la pose est réécrite : blocs et date du calcul intacts.
        self.assertEqual(self._sans_cle_de_pose(calepinage.resultat),
                         self._sans_cle_de_pose(avant))

    def test_renommer_la_pose_ne_bouge_ni_la_date_ni_le_tri_ni_le_filtre(self):
        """Reprise 2 — la clé renommée sur « déjà calculé » est une tenue de
        compte : ``modifie_le``, l'ordre par date et le filtre ``depuis`` servis
        par la liste sont inchangés, et le chiffre revient quand même."""
        calepinage, p50 = self._simule_en_base()
        self._retoucher(calepinage, self._layout_ensoleille('2026-10-06T08:00:00Z'))
        Calepinage.objects.create(company=self.company, client=self.client_a,
                                  titre='Modifie apres', roof_layout=SOL_12)
        depuis = calepinage.created_at.isoformat()

        def _lu():
            par_date = self.api.get(URL, {'page_size': 50, 'ordering': '-updated_at'})
            filtre = self.api.get(URL, {'page_size': 50, 'depuis': depuis})
            self.assertEqual(par_date.status_code, 200, par_date.data)
            self.assertEqual(filtre.status_code, 200, filtre.data)
            lignes = self._lignes(par_date)
            return ([ligne['id'] for ligne in lignes],
                    next(ligne['modifie_le'] for ligne in lignes
                         if ligne['id'] == calepinage.pk),
                    sorted(ligne['id'] for ligne in self._lignes(filtre)))

        avant = _lu()
        reponse = self._simuler_au_bouton(calepinage)

        self.assertTrue(reponse.data['deja_calcule'])
        self.assertEqual(self._production(calepinage), p50)
        self.assertEqual(_lu(), avant)

    def test_simuler_recalcule_une_pose_retouchee_avec_effet(self):
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE

        calepinage, _p50 = self._simule_en_base()
        avant_hash, avant_pose = self._hash_entree(calepinage), calepinage.layout_hash

        retouche = self._layout_ensoleille('2026-10-01T10:00:00Z')
        retouche['zones'][0]['geometry']['tiltDeg'] = 30.0
        self._retoucher(calepinage, retouche)
        self.assertNotEqual(self._hash_entree(calepinage), avant_hash)

        reponse = self._simuler_au_bouton(calepinage)

        self.assertEqual(reponse.status_code, 202, reponse.content[:300])  # recalcul lancé
        self.assertIsNone(self._production(calepinage))
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.resultat[CLE_EMPREINTE_POSE], avant_pose)

    def test_la_tache_deja_calcule_rend_aussi_le_chiffre(self):
        from apps.calepinage.services.simulation import simuler_calepinage

        from .acal_livrables_helpers import patch_materiel
        from .test_calx5_simulation import _ClientRejoue

        calepinage, p50 = self._simule_en_base()
        self._retoucher(calepinage, self._layout_ensoleille('2026-10-06T08:00:00Z'))
        self.assertIsNone(self._production(calepinage))

        with patch_materiel():
            rendu = simuler_calepinage(calepinage, client=_ClientRejoue(),
                                       enregistrer=True)

        self.assertTrue(rendu['deja_calcule'])
        self.assertEqual(self._production(calepinage), p50)

    def test_la_simulation_automatique_a_jour_rend_aussi_le_chiffre(self):
        from unittest import mock

        from apps.calepinage.services.simulation_auto import (
            ETAT_A_JOUR, lancer_simulation_automatique)

        from .acal_livrables_helpers import patch_materiel

        calepinage, p50 = self._simule_en_base()
        self._retoucher(calepinage, self._layout_ensoleille('2026-10-06T08:00:00Z'))
        self.assertIsNone(self._production(calepinage))

        with patch_materiel(), mock.patch(
                'apps.ventes.domain.regles_calcul.REGLES_COURANTES', 14):
            rendu = lancer_simulation_automatique(calepinage, user=self.user)

        self.assertEqual(rendu['etat'], ETAT_A_JOUR)
        self.assertEqual(self._production(calepinage), p50)

    def test_la_variante_deja_calcule_renomme_sa_pose_sans_toucher_le_calepinage(self):
        from apps.calepinage.models import CalepinageVariante
        from apps.calepinage.services.comparaison import CLE_EMPREINTE_POSE
        from apps.calepinage.services.simulation import simuler_calepinage
        from apps.ventes.domain.geometrie import layout_hash

        from .acal_livrables_helpers import patch_materiel
        from .test_calx5_simulation import _ClientRejoue

        calepinage, _p50 = self._simule_en_base()
        du_calepinage = calepinage.resultat
        layout = self._layout_ensoleille('2026-10-01T10:00:00Z')
        variante = CalepinageVariante.objects.create(
            company=self.company, calepinage=calepinage, nom='Variante',
            roof_layout=layout, layout_hash=layout_hash(layout))
        with patch_materiel():
            simuler_calepinage(calepinage, variante=variante,
                               client=_ClientRejoue(), enregistrer=True)
        variante.refresh_from_db()
        avant, date_avant = variante.resultat, variante.updated_at
        retouche = self._layout_ensoleille('2026-10-06T08:00:00Z')
        CalepinageVariante.objects.filter(pk=variante.pk).update(
            roof_layout=retouche, layout_hash=layout_hash(retouche))
        variante.refresh_from_db()

        with patch_materiel():
            rendu = simuler_calepinage(calepinage, variante=variante,
                                       client=_ClientRejoue(), enregistrer=True)

        self.assertTrue(rendu['deja_calcule'])
        variante.refresh_from_db()
        calepinage.refresh_from_db()
        self.assertEqual(variante.resultat[CLE_EMPREINTE_POSE], variante.layout_hash)
        self.assertEqual(variante.updated_at, date_avant)  # reprise 2 : date intacte
        self.assertEqual(self._sans_cle_de_pose(variante.resultat),
                         self._sans_cle_de_pose(avant))
        self.assertEqual(calepinage.resultat, du_calepinage)


#: Un champ au sol de 12 modules de 580 Wc (6,96 kWc) : la puissance du document.
SOL_12 = {'version': 2, 'pin': {'lat': 33.57, 'lng': -7.59}, 'zones': [],
          'poseSurfaces': [{'id': 'champ-1', 'kind': 'sol', 'label': 'Champ sud',
                            'moduleWc': 580, 'tiltDeg': 20, 'rowAzimuthDeg': 90,
                            'engine': {'modules': 12}}]}


class ValeursRangeesDeLaListeTest(BaseApiCalepinage):
    """ACAL1309 — six lignes : les valeurs RANGÉES sont lues, ``null`` sinon,
    les effectifs somment à six et le compte de requêtes ne suit pas les lignes."""

    def _creer(self, rang, simule):
        resultat = ({'production': {'total': {'p50_kwh': 9000.4 + rang}},
                     'pose': {'total_modules': 12, 'kwc': 6.96}} if simule else None)
        return Calepinage.objects.create(
            company=self.company, client=self.client_a, lead_id=self.lead.pk,
            titre=f'Toiture {rang}', roof_layout=SOL_12, resultat=resultat,
            approbation=({'etat': 'refuse'} if rang == 5 else None))

    def test_six_lignes_lues_sans_rien_recalculer(self):
        simules = {self._creer(rang, True).pk: 9000 + rang for rang in range(3)}
        nus = {self._creer(rang, False).pk for rang in range(3, 6)}

        reponse = self.api.get(URL, {'page_size': 50})

        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = {ligne['id']: ligne for ligne in self._lignes(reponse)}
        for pk, p50 in simules.items():
            self.assertEqual(lignes[pk]['production_kwh_an'], p50)
            self.assertEqual(lignes[pk]['kwc'], 6.96)
        for pk in nus:
            self.assertIsNone(lignes[pk]['production_kwh_an'])
            self.assertEqual(lignes[pk]['kwc'], 6.96)  # puissance du document seul
        compteurs = reponse.data['compteurs_statut']
        self.assertEqual(compteurs['tous'], 6)
        self.assertEqual(sum(compteurs[s] for s in ('brouillon', 'valide', 'perime', 'refuse')), 6)
        self.assertEqual(compteurs['refuse'], 1)

    def test_le_compte_de_requetes_ne_suit_pas_les_lignes(self):
        def mesurer(nombre):
            Calepinage.objects.filter(company=self.company).delete()
            for rang in range(nombre):
                self._creer(rang, rang % 2 == 0)
            self.api.get(URL)  # chauffe les caches de processus
            with CaptureQueriesContext(connection) as requetes:
                reponse = self.api.get(URL, {'page_size': 50})
            self.assertEqual(reponse.status_code, 200)
            return len(requetes)

        self.assertEqual(mesurer(6), mesurer(18))

    def test_points_a_regler_lus_sur_le_verdict_range(self):
        """ACAL1333 — rangé ⇒ servi ; jamais lu ⇒ null (jamais 0) ; document
        modifié depuis ⇒ null, date gardée, « à relire » ; aucun contrôle lancé."""
        from unittest import mock

        lu = self._creer(0, True)
        Calepinage.objects.filter(pk=lu.pk).update(layout_hash='h1', dernier_verdict={
            'a_regler': 2, 'bloquants': 1, 'empreinte': 'h1', 'lu_le': '2026-11-22T10:00:00+00:00'})
        jamais = self._creer(1, True)
        change = self._creer(2, True)
        Calepinage.objects.filter(pk=change.pk).update(layout_hash='h2', dernier_verdict={
            'a_regler': 4, 'bloquants': 0, 'empreinte': 'h1', 'lu_le': '2026-11-21T10:00:00+00:00'})

        with mock.patch('apps.calepinage.services.pret_a_envoyer.agreger') as controle:
            reponse = self.api.get(URL)
        controle.assert_not_called()

        lignes = {ligne['id']: ligne for ligne in self._lignes(reponse)}
        self.assertEqual(
            [lignes[lu.pk][c] for c in ('points_a_regler', 'points_a_regler_lu_le', 'points_a_regler_perime')],
            [3, '2026-11-22T10:00:00+00:00', False])
        self.assertEqual(
            [lignes[jamais.pk][c] for c in ('points_a_regler', 'points_a_regler_lu_le', 'points_a_regler_perime')],
            [None, None, None])
        self.assertEqual(
            [lignes[change.pk][c] for c in ('points_a_regler', 'points_a_regler_lu_le', 'points_a_regler_perime')],
            [None, '2026-11-21T10:00:00+00:00', True])

    def test_lignes_avec_devis_et_leads_requetes_constantes(self):
        """ACAL1343 — le cas réel de la pile : chaque calepinage a SON lead et SON
        devis, dont les lignes portent un produit. 4 lignes ou 12 : même compte."""
        from decimal import Decimal

        from apps.crm.models import Lead
        from apps.stock.models import Produit
        from apps.ventes.models import Devis, LigneDevis

        panneau = Produit.objects.create(
            company=self.company, nom='Panneau 580 Wc', sku='ACAL1343-P',
            prix_achat=Decimal('9876543.21'), prix_vente=Decimal('1500'), quantite_stock=1)

        def mesurer(nombre):
            Calepinage.objects.filter(company=self.company).delete()
            for rang in range(nombre):
                lead = Lead.objects.create(company=self.company, nom=f'Lead 1343-{nombre}-{rang}',
                                           ville='Rabat', owner=self.user)
                devis = Devis.objects.create(
                    company=self.company, client=self.client_a, lead=lead, roof_layout=SOL_12,
                    reference=f'DEV-202611-{nombre:02d}{rang:02d}', layout_hash='d' * 64)
                for _ in range(2):
                    LigneDevis.objects.create(devis=devis, produit=panneau, designation='Panneau 580 Wc',
                                              quantite=Decimal(6), prix_unitaire=Decimal('1000'))
                Calepinage.objects.create(
                    company=self.company, lead_id=lead.pk, devis=devis, titre=f'Toiture {rang}',
                    roof_layout=SOL_12, layout_hash='d' * 64,
                    resultat={'production': {'total': {'p50_kwh': 9000}},
                              'pose': {'total_modules': 12, 'kwc': 6.96}})
            self.api.get(URL)  # chauffe les caches de processus
            with CaptureQueriesContext(connection) as requetes:
                reponse = self.api.get(URL, {'page_size': 300})
            self.assertEqual(reponse.status_code, 200)
            self.assertEqual(len(self._lignes(reponse)), nombre)
            self.assertNotIn('9876543', json.dumps(reponse.data, default=str))  # prix_achat jamais servi
            return len(requetes)

        self.assertEqual(mesurer(4), mesurer(12))

    def test_apercu_toit_contours_normalises_ou_nul_sans_requete_de_plus(self):
        """ACAL1335 — un contour par pan, de 0 à 100 ; sans contour ⇒ null ; le compte
        de requêtes ne bouge pas (le document est déjà chargé)."""
        deux_pans = {'version': 2, 'zones': [
            {'id': 'a', 'vertices': [[-7.5900, 33.5730], [-7.5898, 33.5730],
                                     [-7.5898, 33.5732], [-7.5900, 33.5732]]},
            {'id': 'b', 'vertices': [[-7.5897, 33.5730], [-7.5896, 33.5730], [-7.5896, 33.5731]]},
            {'id': 'c', 'vertices': [[-7.59, 33.57]]}]}  # illisible : ignoré
        avec = Calepinage.objects.create(company=self.company, client=self.client_a,
                                         titre='Deux pans', roof_layout=deux_pans)
        sans = self._creer(0, False)  # champ au sol sans contour de pan

        with CaptureQueriesContext(connection) as un_trace:
            lignes = {ligne['id']: ligne for ligne in self._lignes(self.api.get(URL))}

        apercu = lignes[avec.pk]['apercu_toit']
        self.assertEqual(apercu['viewBox'], '0 0 100 100')
        self.assertEqual([len(c) for c in apercu['contours']], [4, 3])
        points = [p for c in apercu['contours'] for p in c]
        self.assertTrue(all(0 <= x <= 100 and 0 <= y <= 100 for x, y in points), points)
        # Le cadre commun est rempli (jamais des degrés ni des mètres bruts).
        self.assertGreater(max(x for x, _ in points) - min(x for x, _ in points), 80)
        self.assertIsNone(lignes[sans.pk]['apercu_toit'])
        Calepinage.objects.filter(pk=avec.pk).update(roof_layout=SOL_12)
        with CaptureQueriesContext(connection) as sans_trace:
            self.api.get(URL)
        self.assertEqual(len(un_trace), len(sans_trace))


class OnduleurRangeDeLaListeTest(BaseApiCalepinage):
    """Lot 69 — la liste des calepinages juge « à jour » sur l'onduleur RANGÉ par la simulation
    (``devis_apercu._onduleur_range_pour_la_liste``) : ce que la composition lit doit entrer dans l'empreinte
    rangée sous ``entrees``. Les lignes semées et le catalogue viennent de ``test_calx390_budgets_requetes``."""

    _devis = calx390.LignesLuesUneFoisTest._devis
    _produits_reels = calx390.LignesLuesUneFoisTest._produits_reels
    _semer_reelles = calx390.LignesLuesUneFoisTest._semer_reelles
    _semer_libres = calx390.LignesLuesUneFoisTest._semer_libres
    _ranger_l_onduleur = staticmethod(calx390.LignesLuesUneFoisTest._ranger_l_onduleur)

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures
        from apps.ventes import tasks

        from .test_acal_empreinte_simulation import _tmy_rejoue

        self._rang = 0
        cache.clear()
        self.addCleanup(cache.clear)
        relance = mock.patch.object(tasks.task_relancer_conception, 'apply_async')  # jamais le courtier
        relance.start()
        self.addCleanup(relance.stop)
        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))

    def test_a17_la_composition_ne_lit_du_lead_que_l_empreinte_du_materiel(self):
        """La composition à blanc RÉELLE (``composer_a_blanc_depuis_layout``), sur un catalogue qu'elle classe, ne
        lit du lead QUE les colonnes de ``ventes.domain.taille.CHAMPS_DU_LEAD_POUR_LE_MATERIEL``, pour un lead
        résidentiel monophasé et un commercial triphasé (elle DOIT aboutir : des lignes) et un agricole (le refus
        nommé ``type_installation`` DOIT être levé ; rien n'est avalé). Hors mesure : identifiant et société, et
        l'étape 1 (``pipeline.resoudre_entrees``), que les specs à blanc ne lisent pas (cible imposée par la pose)."""
        import contextlib
        import copy

        from apps.crm.models import Lead
        from apps.ventes.domain import pipeline
        from apps.ventes.domain.creation_calepinage import composer_a_blanc_depuis_layout
        from apps.ventes.domain.taille import CHAMPS_DU_LEAD_POUR_LE_MATERIEL, AutoDevisError

        from .acal_livrables_helpers import LAYOUT_SIMULABLE

        calx390._catalogue_composable(self.company, 'a17')
        sans = {'batterie_souhaitee': 'sans'}
        profils = (('residentiel', dict(sans, type_installation='residentiel', raccordement='monophase')),
                   ('commercial', dict(sans, type_installation='commercial', raccordement='triphase')),
                   ('agricole', {'type_installation': 'agricole'}))
        leads = {nom: Lead.objects.create(company=self.company, nom='Lecture a17 %s' % nom, **champs)
                 for nom, champs in profils}
        lues, mesure, composees = set(), [True], {}

        class _Espion:
            def __init__(self, nom):
                self.nom = nom

            def __get__(self, instance, proprietaire=None):
                if instance is None:
                    return self
                if mesure[0]:
                    lues.add(self.nom)
                try:
                    return instance.__dict__[self.nom]
                except KeyError:
                    raise AttributeError(self.nom)

            def __set__(self, instance, valeur):
                instance.__dict__[self.nom] = valeur

        etape_1 = pipeline.resoudre_entrees

        def hors_mesure(*args, **kwargs):
            mesure[0] = False
            try:
                return etape_1(*args, **kwargs)
            finally:
                mesure[0] = True

        with contextlib.ExitStack() as pile:
            for champ in Lead._meta.concrete_fields:
                pile.enter_context(mock.patch.object(Lead, champ.attname, _Espion(champ.attname)))
            pile.enter_context(mock.patch.object(pipeline, 'resoudre_entrees', side_effect=hors_mesure))
            for nom in ('residentiel', 'commercial'):
                composees[nom] = composer_a_blanc_depuis_layout(
                    layout=copy.deepcopy(LAYOUT_SIMULABLE), company=self.company, lead=leads[nom])
            with self.assertRaises(AutoDevisError) as refus:
                composer_a_blanc_depuis_layout(
                    layout=copy.deepcopy(LAYOUT_SIMULABLE), company=self.company, lead=leads['agricole'])
        self.assertTrue(composees['residentiel'] and composees['commercial'], composees)
        self.assertEqual(refus.exception.field, 'type_installation')
        self.assertIn('type_installation', lues)  # la mesure a vu la composition
        self.assertEqual(lues - set(CHAMPS_DU_LEAD_POUR_LE_MATERIEL) - {'id', 'company_id'}, set())

    @staticmethod
    def _fiche(pk):
        """Le verdict de la FICHE (``GET resultat/`` : l'empreinte du jour, la composition à chaque lecture)."""
        from apps.calepinage.services import lecture_liste
        from apps.calepinage.services.electrique import CLE_SIMULATION, empreinte_simulation_du_jour

        ligne = Calepinage.objects.get(pk=pk)
        return (lecture_liste.NATURE_SIMULATION if empreinte_simulation_du_jour(ligne)
                == ligne.resultat[CLE_SIMULATION]['hash_entree'] else lecture_liste.NATURE_SIMULATION_PERIMEE)

    @staticmethod
    def _ranger_comme_la_simulation(pk):
        """L'en-tête que la simulation range : l'onduleur du devis lu par la composition, puis l'empreinte du jour."""
        from apps.calepinage.services import devis_apercu
        from apps.calepinage.services.electrique import CLE_SIMULATION, empreinte_simulation_du_jour

        ligne = Calepinage.objects.get(pk=pk)
        range_ = devis_apercu.onduleur_retenu_a_ranger(
            ligne, None, {'produits': {'onduleur': devis_apercu.onduleur_du_devis(ligne)}})
        ligne.resultat[CLE_SIMULATION].update(range_)
        ligne.resultat[CLE_SIMULATION]['hash_entree'] = empreinte_simulation_du_jour(ligne)
        Calepinage.objects.filter(pk=pk).update(resultat=ligne.resultat)
        return range_[devis_apercu.CLE_ONDULEUR_RETENU]

    def test_batterie_videe_apres_la_simulation_la_liste_recompose(self):
        """BATHOMO — ``ventes.domain.catalogue._batterie_en_stock`` sort du vivier une batterie à 0 en stock : le
        devis à deux options (réseau, hybride avec batterie) n'en garde qu'une et ``onduleur_du_devis`` passe de
        ``None`` à l'onduleur réseau, lead inchangé. La batterie vidée après la simulation change l'empreinte rangée
        (``empreinte_du_vivier_onduleurs_batteries``) : la liste recompose CETTE ligne et rend le verdict de la fiche.
        Mutant « vivier figé » (l'empreinte d'avant) : la liste ne recompose plus et contredit la fiche."""
        from decimal import Decimal

        from apps.calepinage.services import devis_apercu
        from apps.stock.models import Produit
        from apps.ventes.domain.catalogue import empreinte_du_vivier_onduleurs_batteries

        produits = self._produits_reels(self.company, 'stock')
        noms = (('batterie', 'Batterie lithium 5 kWh stock'), ('hybride', 'Onduleur hybride 10 kW stock'))
        vivier = {role: Produit.objects.create(
            company=self.company, nom=nom, sku='C69-%s-stock' % role, prix_achat=Decimal('1'),
            prix_vente=Decimal('9000'), quantite_stock=3).pk for role, nom in noms}
        pk, = self._semer_libres(produits, 1, 'stock')

        def composer(calepinage, _options, ids=False):
            options = [{'onduleur_produit': produits['onduleur']}]
            if Produit.objects.get(pk=vivier['batterie']).quantite_stock > 0:
                options.append({'onduleur_produit': vivier['hybride']})
            return {'source': 'composition', 'options': options}, None

        composition = mock.patch.object(devis_apercu, '_apercu_complet', side_effect=composer)
        with composition:
            self.assertIsNone(self._ranger_comme_la_simulation(pk)['devis'])  # deux options, deux onduleurs
        with composition as compose:
            calx390._lire_liste(self)
        self.assertEqual(compose.call_count, 0)  # entrées du jour : l'onduleur rangé sert
        avant = empreinte_du_vivier_onduleurs_batteries(self.company)
        Produit.objects.filter(pk=vivier['batterie']).update(quantite_stock=0)
        with composition:
            fiche = self._fiche(pk)
        with composition as compose:
            servies, _capture = calx390._lire_liste(self)
        self.assertEqual({ligne['id']: ligne['production_nature'] for ligne in servies}, {pk: fiche})
        self.assertEqual({appel.args[0].pk for appel in compose.call_args_list}, {pk})
        fige = mock.patch('apps.ventes.domain.catalogue.empreinte_du_vivier_onduleurs_batteries', return_value=avant)
        with composition as compose, fige:
            servies, _capture = calx390._lire_liste(self)
        self.assertEqual(compose.call_count, 0)
        self.assertNotEqual(servies[0]['production_nature'], fiche)  # le trou que l'empreinte ferme

    def test_lead_mis_a_la_corbeille_apres_la_simulation_la_liste_recompose(self):
        """Corbeille — ``services.devis._lead_et_client`` refuse de composer pour un lead à la corbeille : l'onduleur
        du devis passe de l'onduleur rangé à ``None``. Composition RÉELLE (catalogue composable, lead résidentiel
        monophasé sans batterie) : l'onduleur rangé n'est pas ``None`` ; le lead mis à la corbeille après la
        simulation change l'empreinte rangée, la liste recompose la ligne et rend le verdict de la fiche."""
        from apps.calepinage.services import devis_apercu
        from apps.crm.models import Lead

        produits = calx390._catalogue_composable(self.company, 'corbeille')
        pk, = self._semer_libres(produits, 1, 'corbeille')
        lead_id = Calepinage.objects.get(pk=pk).lead_id
        Lead.all_objects.filter(pk=lead_id).update(
            raccordement='monophase', type_installation='residentiel', batterie_souhaitee='sans')
        self.assertIsNotNone(self._ranger_comme_la_simulation(pk)['devis'])
        Lead.all_objects.filter(pk=lead_id).update(is_deleted=True)
        espion = mock.patch.object(devis_apercu, '_apercu_complet', wraps=devis_apercu._apercu_complet)
        with espion as compose:
            servies, _capture = calx390._lire_liste(self)
        self.assertEqual({ligne['id']: ligne['production_nature'] for ligne in servies}, {pk: self._fiche(pk)})
        self.assertIn(pk, {appel.args[0].pk for appel in compose.call_args_list})
        self.assertIsNone(devis_apercu.onduleur_du_devis(Calepinage.objects.get(pk=pk)))


class PageDesDevisEtPageConcueTest(AssertQueryBudgetMixin, BaseApiCalepinage):
    """ACAL2085 et la page de liste des calepinages conçus. Déplacés de ``LignesLuesUneFoisTest``
    (``test_calx390_budgets_requetes``, taille du fichier), sans changer une assertion ni un budget."""

    _devis = calx390.BudgetsRequetesCalepinageEnBaseTest._devis
    _productible = calx390.LignesLuesUneFoisTest._productible

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from apps.ventes import tasks

        self._rang = 0
        cache.clear()
        self.addCleanup(cache.clear)
        relance = mock.patch.object(tasks.task_relancer_conception, 'apply_async')  # jamais le courtier
        relance.start()
        self.addCleanup(relance.stop)

    # ── ACAL2085 — la liste des devis lit la production servie, sans la publication entière ──
    #: (désignation, quantité, P.U. HT, famille) : un devis résidentiel à DEUX options.
    LIGNES_DEUX_OPTIONS = (('Panneau mono 710W', '12', '1100', 'panneau'),
                           ('Onduleur reseau 8kW', '1', '11700', 'onduleur'),
                           ('Onduleur hybride 8kW', '1', '15000', 'onduleur'),
                           ('Batterie 10 kWh', '1', '24000', 'batterie'))

    def _devis_deux_options(self):
        from apps.stock.models import Categorie, Produit

        self._rang += 1
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=self.lead,
            reference='ACAL2085-%04d' % self._rang, taux_tva=Decimal('20'),
            mode_installation='residentiel', etude_params={'scenario': 'Les deux (Sans + Avec)'})
        for j, (designation, quantite, prix, famille) in enumerate(self.LIGNES_DEUX_OPTIONS):
            categorie, _ = Categorie.objects.get_or_create(
                company=self.company, nom='Famille %s' % famille,
                defaults={'type_equipement': famille})
            produit = Produit.objects.create(
                company=self.company, nom=designation, sku='A2085-%d-%d' % (self._rang, j),
                prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=100,
                categorie=categorie)
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=designation,
                quantite=Decimal(quantite), prix_unitaire=Decimal(prix),
                remise=Decimal('0'), taux_tva=Decimal('20'))
        return devis

    def _simulation_rejouee(self):
        """Les seams de ``semer_file_simulee`` (matériel, TMY rejoué) et UN calepinage simulé
        par les vrais écrivains, dont le ``resultat`` est recopié sur chaque ligne conçue."""
        from apps.calepinage.services.electrique import enregistrer_fournisseur_temperatures

        from .acal_livrables_helpers import calepinage_simule_reel, patch_materiel
        from .test_acal_empreinte_simulation import _tmy_rejoue

        self.addCleanup(enregistrer_fournisseur_temperatures, enregistrer_fournisseur_temperatures(_tmy_rejoue))
        seams = patch_materiel()
        seams.start()
        self.addCleanup(seams.stop)
        return calepinage_simule_reel()

    #: ACAL2085 — requêtes par ligne conçue de la page de liste (13,2 au chemin complet).
    BORNE_PAR_LIGNE_CONCUE = 8

    #: Les lignes conçues d'une page : surtout fraîches (pose servie), une périmée, une jamais simulée.
    CAS_PAGE_CONCUE = ('frais', 'frais', 'perime', 'frais', 'jamais')

    def _semer_page_concue(self, nombre, simule):
        """``nombre`` devis à deux options, chacun lié à SON calepinage conçu."""
        import copy

        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.services.electrique import CLE_SIMULATION
        from apps.crm.models import Lead

        from .acal_livrables_helpers import LAYOUT_SIMULABLE

        for _ in range(nombre):
            devis = self._devis_deux_options()
            cas = self.CAS_PAGE_CONCUE[self._rang % len(self.CAS_PAGE_CONCUE)]
            resultat = ({'entree_electrique': simule.resultat['entree_electrique']} if cas == 'jamais'
                        else copy.deepcopy(simule.resultat))
            if cas == 'perime':
                resultat[CLE_SIMULATION]['hash_entree'] = 'e' * 64
            lead = Lead.objects.create(company=self.company, nom='Conçue %d' % self._rang)
            calepinage = Calepinage.objects.create(
                company=self.company, lead_id=lead.pk, devis=devis, titre='Conçue %d' % self._rang,
                roof_layout=copy.deepcopy(simule.roof_layout or LAYOUT_SIMULABLE), resultat=resultat)
            if cas == 'frais':  # la simulation décrit ENCORE ce document
                resultat[CLE_SIMULATION]['hash_entree'] = resultat_servi(calepinage)['hash_entree']
                Calepinage.objects.filter(pk=calepinage.pk).update(resultat=resultat)

    def _page_des_devis(self):
        with CaptureQueriesContext(connection) as capture:
            reponse = self.api.get('/api/django/ventes/devis/', {'page_size': 100})
        self.assertEqual(reponse.status_code, 200, getattr(reponse, 'data', None))
        donnees = reponse.data
        lignes = donnees.get('results', donnees) if isinstance(donnees, dict) else donnees
        return [dict(ligne) for ligne in lignes], capture

    def test_n_la_production_seule_rend_le_contrat_du_resultat_entier(self):
        """ACAL2085 — ``production_servie_seule`` (chemin de la LISTE des devis, sous
        ``selectors_devis.productible_seul``) rend, clé par clé, ce que ``resultat_servi``
        publie pour ``CLES_PRODUCTION_SERVIE`` ; le contrat du productible posé est le même
        avec et sans le chemin léger : frais, périmé, jamais simulé, grand toit, sans
        résultat, et une variante qui porte un second devis."""
        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.selectors_devis import productible_seul
        from apps.calepinage.services.electrique import CLES_PRODUCTION_SERVIE, production_servie_seule

        calepinages = semer_file_simulee(self, self._devis)
        variante = creer_variante(calepinages[0], nom='Option B ACAL2085',
                                  roof_layout=calepinages[0].roof_layout, devis=self._devis())
        servis = []
        for calepinage in calepinages:
            with self.subTest(calepinage=calepinage.titre):
                complet = resultat_servi(calepinage)
                self.assertEqual(production_servie_seule(calepinage),
                                 {cle: complet.get(cle) for cle in CLES_PRODUCTION_SERVIE})
        for devis_id in [c.devis_id for c in calepinages] + [variante.devis_id]:
            with self.subTest(devis=devis_id):
                attendu = self._productible(devis_id)
                with productible_seul():
                    self.assertEqual(self._productible(devis_id), attendu)
                servis.append(attendu)
        # Des contrats SERVIS (un P50 posé) et des contrats périmés ou absents comparés.
        self.assertTrue(any(s and s.get('p50_kwh') for s in servis))
        self.assertTrue(any(not s or s.get('perime') for s in servis))

    def test_o_la_liste_des_devis_ne_publie_pas_le_resultat_entier(self):
        """ACAL2085 — la page de LISTE des devis (``DevisSerializer._display`` sous
        ``productible_seul``) : lignes conçues à DEUX options, mêmes champs et mêmes valeurs
        que le chemin complet ; aucune des ``electrique.LECTURES_CROISEES`` exécutée ; moins de requêtes
        que le chemin complet ; de 5 à 25 lignes, le compte grandit d'au plus
        ``BORNE_PAR_LIGNE_CONCUE`` par ligne conçue (lectures de la société et de la ligne,
        pas de la publication), contre 13,2 au chemin complet.

        Test-du-test (mutant « le productible recalculé par ligne sur le résultat entier ») :
        rendre ``resultat_servi`` à ``selectors_devis._servi_pour_le_contrat`` ⇒ rouge."""
        import contextlib

        from apps.calepinage import selectors_devis
        from apps.calepinage.services import electrique

        simule = self._simulation_rejouee()
        self._semer_page_concue(5, simule)
        self._page_des_devis()  # à blanc : caches de processus
        croisees = {nom: mock.patch.object(electrique, nom, wraps=getattr(electrique, nom))
                    for nom in ('cles_ecart_devis', 'bloc_production_devis', 'bloc_conception')}
        espions = {nom: patch.start() for nom, patch in croisees.items()}
        try:
            lignes_5, capture_5 = self._page_des_devis()
        finally:
            for patch in croisees.values():
                patch.stop()
        self.assertEqual(len(lignes_5), 5)
        for nom, espion in espions.items():
            self.assertEqual(espion.call_count, 0, 'la liste publie %s' % nom)
        with mock.patch.object(selectors_devis, 'productible_seul', contextlib.nullcontext):
            complet_5, capture_complet_5 = self._page_des_devis()
        self.assertEqual(lignes_5, complet_5)  # tous les champs de toutes les lignes
        # ACAL2085 (option a) — la liste ne calcule plus le retour : ``roi`` vaut ``None`` et
        # la pose n'est lue sur AUCUN des deux chemins, qui coûtent donc autant.
        self.assertTrue(all(ligne['comparaison_options']['roi'] is None for ligne in lignes_5))
        self.assertLessEqual(len(capture_5.captured_queries), len(capture_complet_5.captured_queries))

        self._semer_page_concue(20, simule)
        lignes_25, capture_25 = self._page_des_devis()
        self.assertEqual(len(lignes_25), 25)
        with mock.patch.object(selectors_devis, 'productible_seul', contextlib.nullcontext):
            complet_25, capture_complet_25 = self._page_des_devis()
        self.assertEqual(lignes_25, complet_25)
        par_ligne = (len(capture_25.captured_queries) - len(capture_5.captured_queries)) / 20
        par_ligne_complet = (len(capture_complet_25.captured_queries)
                             - len(capture_complet_5.captured_queries)) / 20
        self.assertLessEqual(par_ligne, par_ligne_complet)
        # Mesuré (base de test) : 56 puis 216 requêtes en léger, 82 puis 346 au chemin complet.
        # Le reste par ligne conçue est fixe (société, réglages calepinage ×2, profil, barème,
        # pièce jointe, calepinage, devis) : il ne dépend que du nombre de lignes conçues.
        self.assertLessEqual(par_ligne, self.BORNE_PAR_LIGNE_CONCUE, (
            len(capture_5.captured_queries), len(capture_25.captured_queries)))

    def _poses_servies(self):
        """Le profil de départ appliqué à la société (pertes renseignées) et la section
        ``simulation`` du cas FUSIONNÉE dans ses réglages réels (``patch_materiel`` la
        remplace et perd le profil) : la pose fraîche est alors SERVIE et nourrit le ROI."""
        import copy

        from apps.calepinage.services import electrique
        from apps.calepinage.services.profil_depart import appliquer_profil

        from .acal_livrables_helpers import _PARAMETRES_REELS
        from .test_calx5_simulation import REGLAGES

        def reglages_profil(calepinage):
            reglages = dict(_PARAMETRES_REELS(calepinage) or {})
            reglages['simulation'] = dict(reglages.get('simulation') or {},
                                          **copy.deepcopy(REGLAGES['simulation']))
            return reglages

        appliquer_profil(self.company, user=self.user)
        reglages = mock.patch.object(electrique, 'parametres_societe', side_effect=reglages_profil)
        reglages.start()
        self.addCleanup(reglages.stop)
        return self._simulation_de_la_societe()

    def _simulation_de_la_societe(self):
        """UN calepinage de la société (sans devis) simulé par les vrais écrivains, sous ses
        réglages : son ``resultat`` est recopié sur les lignes conçues."""
        import copy

        from apps.calepinage.services.electrique import enregistrer_entree
        from apps.calepinage.services.simulation import simuler_calepinage
        from apps.crm.models import Lead

        from .acal_livrables_helpers import LAYOUT_SIMULABLE
        from .test_calx5_simulation import MATERIEL, _ClientRejoue

        lead = Lead.objects.create(company=self.company, nom='Source ACAL2085')
        # 710 W : la puissance des lignes du devis (``LIGNES_DEUX_OPTIONS``), la pose couvre le document.
        source = Calepinage.objects.create(company=self.company, lead_id=lead.pk, titre='Source ACAL2085',
                                           roof_layout=dict(copy.deepcopy(LAYOUT_SIMULABLE), panelWatt=710))
        with mock.patch('apps.stock.selectors.get_produit_scoped', side_effect=lambda company, pk: object()):
            enregistrer_entree(source, {'module_produit': 1, 'onduleur_produit': 2})
            simuler_calepinage(source, client=_ClientRejoue(), materiel=MATERIEL, enregistrer=True)
        source.refresh_from_db()
        return source

    def _calepinages_frais(self):
        """Les calepinages conçus de la page dont la pose est SERVIE (simulation fraîche)."""
        from apps.calepinage.selectors import resultat_servi

        concus = Calepinage.objects.filter(company=self.company, titre__startswith='Conçue').order_by('pk')
        return [c for c in concus if resultat_servi(c)['simule'] and not resultat_servi(c)['simulation_perimee']]

    def _deux_chemins(self):
        """La page de liste au chemin léger, puis au chemin complet (celui du détail)."""
        import contextlib

        from apps.calepinage import selectors_devis

        leger, _capture = self._page_des_devis()
        with mock.patch.object(selectors_devis, 'productible_seul', contextlib.nullcontext):
            complet, _capture = self._page_des_devis()
        return leger, complet

    def test_p_une_etape_de_publication_qui_leve_refuse_la_pose_en_liste_comme_au_detail(self):
        """ACAL2085 (reprise) — quand une étape de la publication complète LÈVE, le détail sert
        « calepinage illisible » (la ville) : la liste sert la même chose, champ par champ. Cas
        SEMÉS : une donnée écrite hors validateur (``plafond_kwc_par_onduleur='12,5'``,
        ``float()`` de ``_plafond_modules``), un document qui n'est pas un objet, et une panne
        de trois étapes que le contrat ne lit pas (ratio DC/AC, terre, en-tête de simulation).
        Aucune exception n'est avalée : la liste exécute ces étapes, elle ne les imite pas.
        ACAL2085 (option a) — la liste ne lit plus la pose : un calepinage cassé ne change
        aucune de ses lignes ; le détail, lui, cesse de servir la pose (son ``roi`` change) et
        garde, hors ``roi``, la carte A/B de la liste.

        Test-du-test (mutant « le chemin léger saute les étapes », ``production_servie_seule``
        rendue à sa forme réduite) ⇒ rouge."""
        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.services import electrique

        self._simulation_rejouee()
        simule = self._poses_servies()
        self._semer_page_concue(5, simule)
        frais = self._calepinages_frais()
        self.assertGreaterEqual(len(frais), 3)
        temoin, _complet = self._deux_chemins()
        self.assertEqual(temoin, _complet)

        # Donnée hors empreinte (la pose reste FRAÎCHE) que la publication relit en float().
        plafond = frais[0]
        detail_avant = self.api.get('/api/django/ventes/devis/%s/' % plafond.devis_id).data['comparaison_options']
        resultat = dict(plafond.resultat)
        resultat['entree_electrique'] = dict(resultat['entree_electrique'], plafond_kwc_par_onduleur='12,5')
        Calepinage.objects.filter(pk=plafond.pk).update(resultat=resultat)
        with self.assertRaises(ValueError):  # le chemin complet lève bien : le cas n'est pas vide
            resultat_servi(Calepinage.objects.get(pk=plafond.pk))
        leger, complet = self._deux_chemins()
        self.assertEqual(leger, temoin)  # la liste ne lit pas la pose : rien ne change
        self.assertEqual(leger, complet)
        detail = self.api.get('/api/django/ventes/devis/%s/' % plafond.devis_id).data['comparaison_options']
        self.assertNotEqual(detail['roi'], detail_avant['roi'])  # le détail ne sert plus la pose de ce devis
        carte = next(ligne for ligne in leger if ligne['id'] == plafond.devis_id)['comparaison_options']
        self.assertEqual(carte, dict(detail, roi=None))

        # Un document qui n'est pas un objet.
        Calepinage.objects.filter(pk=frais[1].pk).update(roof_layout=['pas', 'un', 'document'])
        leger, complet = self._deux_chemins()
        self.assertEqual(leger, complet)

        # Une panne d'une étape que le contrat ne lit pas : même refus des deux côtés.
        for etape in ('_bloc_ratio_dc_ac', '_checklist_terre_tolerante', '_entete_servie'):
            with self.subTest(etape=etape), \
                    mock.patch.object(electrique, etape, side_effect=RuntimeError('panne semée')):
                leger, complet = self._deux_chemins()
                self.assertEqual(leger, complet)

    def test_q_la_page_de_liste_coute_autant_a_5_qu_a_25_lignes_concues(self):
        """ACAL2085 (budget constant) — la page de LISTE des devis (``DevisViewSet.list``, bloc
        ``selectors.page_de_liste``) coûte EXACTEMENT le même nombre de requêtes pour 5 et pour
        25 lignes conçues à deux options, poses fraîches SERVIES comprises : les lectures de la
        société (réglages du calepinage, fuseau du profil, heures du barème) une fois par page,
        les calepinages et les pièces météo des devis de la page en une requête groupée, le devis
        et ses lignes préchargés jamais relus. Mêmes valeurs que le chemin complet (le détail).

        Test-du-test (mutant « une lecture par ligne réintroduite » : la page ouvre seulement
        ``lignes_lues_une_fois``, comme avant, et relit la pose : ``liste_sans_roi`` inerte, la
        liste ne lisant plus la pose depuis l'option a d'ACAL2085) ⇒ au moins une requête de plus
        par ligne."""
        import contextlib

        from apps.calepinage import selectors
        from apps.ventes.quote_engine import etude_chiffrage

        self._simulation_rejouee()
        simule = self._poses_servies()
        self._semer_page_concue(5, simule)
        self._page_des_devis()  # à blanc : caches de processus (types de contenu…)
        lignes_5, capture_5 = self._page_des_devis()
        self._semer_page_concue(20, simule)
        lignes_25, capture_25 = self._page_des_devis()
        self.assertEqual((len(lignes_5), len(lignes_25)), (5, 25))
        self.assertGreaterEqual(len(self._calepinages_frais()), 10)  # des poses réellement servies
        self.assertTrue(all(ligne['comparaison_options']['roi'] is None for ligne in lignes_25))  # option a
        leger, complet = self._deux_chemins()
        self.assertEqual(leger, lignes_25)
        self.assertEqual(leger, complet)  # tous les champs de toutes les lignes, contre le détail
        self.assertEqual(len(capture_25.captured_queries), len(capture_5.captured_queries))

        with mock.patch.object(selectors, 'page_de_liste', selectors.lignes_lues_une_fois), \
                mock.patch.object(etude_chiffrage, 'liste_sans_roi', contextlib.nullcontext):
            mutant, capture_mutant = self._page_des_devis()
        self.assertEqual(mutant, lignes_25)
        self.assertGreaterEqual(len(capture_mutant.captured_queries) - len(capture_25.captured_queries), 25)

    def test_s_les_totaux_perimes_se_recalculent_par_paquets(self):
        """ACAL2085 (cartes de totaux) — le rangement des totaux (``ranger_totaux_affiches``, tâche de
        fond) recalcule par paquets lus comme une page de liste : autant de requêtes par devis à 5
        qu'à 25 devis conçus (une quinzaine PAR devis avant). Lot 42 (S3-4) : ``GET devis/synthese/``
        ne recalcule plus rien — mêmes requêtes à 5 et à 25 devis, périmés ou non — et, une fois les
        totaux rangés, ses cartes disent la colonne « Total TTC » de la liste.

        Test-du-test (mutant « un devis relu sans le bloc de page ») ⇒ au moins dix requêtes de plus par devis."""
        import contextlib
        from decimal import Decimal

        from apps.ventes import scheduled
        from apps.ventes.domain.etudes import ranger_totaux_affiches
        from apps.ventes.horaire import productible_pose

        def synthese():
            with CaptureQueriesContext(connection) as capture, \
                    mock.patch.object(scheduled.ranger_totaux_affiches_planifie, 'apply_async'):
                reponse = self.api.get('/api/django/ventes/devis/synthese/')
            self.assertEqual(reponse.status_code, 200, getattr(reponse, 'data', None))
            return reponse.data, len(capture.captured_queries)

        def ranger():
            with CaptureQueriesContext(connection) as capture:
                ranges = ranger_totaux_affiches(Devis.objects.filter(company=self.company))
            return ranges, len(capture.captured_queries)

        def perimer():
            Devis.objects.filter(company=self.company).update(total_affiche_empreinte='')

        self._simulation_rejouee()
        simule = self._poses_servies()
        self._semer_page_concue(5, simule)
        synthese()  # à blanc : caches de processus
        ranger()
        perimer()
        _donnees, lecture_a_5 = synthese()
        _ranges, rangement_a_5 = ranger()
        self._semer_page_concue(20, simule)
        perimer()
        perimees, lecture_a_25 = synthese()
        self.assertEqual(lecture_a_25, lecture_a_5)  # la lecture ne grandit pas avec les périmés
        self.assertFalse(perimees['totaux_a_jour'])
        with mock.patch.object(productible_pose, 'lignes_de_la_page', contextlib.nullcontext), \
                mock.patch.object(productible_pose, 'productible_de_liste',
                                  lambda *a, **k: contextlib.nullcontext()):
            _mutant, sans_bloc = ranger()
        perimer()
        ranges, rangement_a_25 = ranger()
        self.assertGreaterEqual(ranges, 25)
        self.assertLessEqual(rangement_a_25 - rangement_a_5, 3 * 20)  # l'écriture seule grandit (≤ 3 par devis)
        self.assertGreaterEqual(sans_bloc - rangement_a_25, 10 * 25)

        donnees, _lecture = synthese()
        self.assertTrue(donnees['totaux_a_jour'])
        lignes, _capture = self._page_des_devis()
        self.assertGreaterEqual(len(lignes), 25)
        colonne = sum(Decimal(str(ligne['total_affiche'] or 0)) for ligne in lignes)
        cartes = sum(Decimal(str(cellule['total'])) for cellule in donnees['par_statut'].values())
        self.assertGreater(cartes, 0)
        self.assertEqual(cartes, colonne)  # les cartes disent la colonne de la liste

    def test_r_la_page_de_liste_ne_met_aucun_calcul_en_file(self):
        """S6 (ACAL2085) — la LISTE des devis relisait les taux de la conception du lead
        (``resultat_calepinage``, R95 n° 2), qu'aucune de ses clés ne porte : chaque ligne conçue
        fraîche, lead sans conception rangée, mettait un premier calcul en file
        (``conception_ou_calcul``) ou une relance de péremption (``_perimee``). Une lecture ne
        met JAMAIS de calcul en file : zéro ``mettre_en_file`` sur la page, mêmes lignes.

        Test-du-test (mutant « la liste relit la pose et exécute les ``LECTURES_CROISEES`` » :
        ``liste_sans_roi`` inerte, ACAL2085 option a) : au moins une mise en file par ligne
        conçue fraîche ⇒ rouge."""
        import contextlib

        from apps.calepinage.services import electrique
        from apps.ventes.conception import receivers
        from apps.ventes.quote_engine import etude_chiffrage

        self._simulation_rejouee()
        simule = self._poses_servies()
        self._semer_page_concue(5, simule)
        frais = self._calepinages_frais()
        self.assertGreaterEqual(len(frais), 3)  # la relecture des taux tourne (pose servie)

        def page():
            with mock.patch.object(receivers, 'mettre_en_file', return_value='deja_en_file') as file_:
                lignes, _capture = self._page_des_devis()
            return lignes, file_.call_count

        lignes, mises_en_file = page()
        self.assertEqual(len(lignes), 5)
        self.assertEqual(mises_en_file, 0)
        with mock.patch.object(electrique, 'production_servie_seule', electrique.resultat_calepinage), \
                mock.patch.object(etude_chiffrage, 'liste_sans_roi', contextlib.nullcontext):
            _mutant, mises_en_file_mutant = page()
        self.assertGreaterEqual(mises_en_file_mutant, len(frais))

    #: ACAL2085 — le budget de TEMPS d'une page de liste de 25 lignes conçues à deux options
    #: (cible du plan : « sous 2 s par page »). Mesuré ici (conteneur de test, pas la production),
    #: meilleur de 3 : 0,47 à 0,49 s quand la liste relisait la pose pour le ROI, 0,30 à 0,32 s
    #: depuis l'option a (``roi`` à ``None`` en liste). Ce temps ne prouve pas les 2 s en production.
    BUDGET_SECONDES_PAGE = 2.0

    #: Les champs de la carte A/B que la LISTE sert à l'identique du détail (option a : pas ``roi``).
    CHAMPS_RETOUR = ('prod_kwh', 'prod_kwh_sans', 'prod_kwh_avec', 'eco_s_ann', 'eco_a_ann', 'roi_s', 'roi_a')

    #: Les champs que la LISTE sert ``None`` par conception (« non calculé ici »), servis au détail.
    NON_CALCULES_EN_LISTE = {'calepinage', 'layout_stale', 'layout_nb_panneaux', 'lead_valeurs_modifiees'}

    def test_t_une_page_de_25_lignes_concues_tient_ses_plafonds_et_un_seul_calcul_par_ligne(self):
        """ACAL2085 (budget de la page, décision du fondateur du 19/12/2026, option a) —
        ``GET /ventes/devis/``, 25 lignes conçues à DEUX options (poses fraîches, une périmée,
        une jamais simulée) : (a) AUCUNE relecture de la pose ni ``_productible_canonique``
        (rendus explosifs ici, la page répond 200), UN ``display_totals`` et UN
        ``chiffrer_etude`` par ligne ; (b) requêtes sous le plafond du manifeste
        ``docs/query-budgets.yml`` (lu, jamais recopié), temps sous ``BUDGET_SECONDES_PAGE`` ;
        (c) chaque ligne = le détail, champ par champ, sauf ``comparaison_options.roi``
        (``None`` en liste, nombres au détail) et ``NON_CALCULES_EN_LISTE`` ; (d) le ROI du détail = celui du PDF
        (``build_quote_data``) et celui que la liste servait avant (``display_totals`` sous
        ``productible_de_liste``), au dixième.

        Test-du-test : ``liste_sans_roi`` rendu inerte (la liste relit la pose) ⇒ rouge."""
        import time

        from apps.calepinage import selectors_devis
        from apps.calepinage.services import electrique
        from apps.ventes.horaire.productible_pose import productible_de_liste
        from apps.ventes.quote_engine import builder, etude_chiffrage

        def page():
            debut = time.perf_counter()
            with CaptureQueriesContext(connection) as capture:
                reponse = self.api.get('/api/django/ventes/devis/', {'page_size': 100})
            duree = time.perf_counter() - debut
            self.assertEqual(reponse.status_code, 200)
            return json.loads(reponse.content)['results'], len(capture.captured_queries), duree

        self._simulation_rejouee()
        simule = self._poses_servies()
        self._semer_page_concue(25, simule)
        self.assertGreaterEqual(len(self._calepinages_frais()), 10)  # des poses réellement servies
        page()  # à blanc : caches de processus
        espions = {nom: mock.patch.object(module, nom, wraps=getattr(module, nom))
                   for module, nom in ((builder, 'display_totals'), (builder, 'chiffrer_etude'))}
        espions.update({nom: mock.patch.object(module, nom, side_effect=AssertionError('%s lu en liste' % nom))
                        for module, nom in ((etude_chiffrage, '_productible_canonique'),
                                            (selectors_devis, 'productible_pose_servi'),
                                            (electrique, 'production_servie_seule'),
                                            (electrique, 'resultat_calepinage'))})
        appels = {nom: patch.start() for nom, patch in espions.items()}
        for patch in espions.values():
            self.addCleanup(patch.stop)
        lignes, requetes, _duree = page()
        for patch in espions.values():
            patch.stop()
        self.assertEqual(len(lignes), 25)
        for nom in ('_productible_canonique', 'productible_pose_servi', 'production_servie_seule',
                    'resultat_calepinage'):  # (a) — une erreur avalée ne suffit pas : zéro appel
            self.assertEqual(appels[nom].call_count, 0, nom)
        for nom in ('display_totals', 'chiffrer_etude'):
            self.assertEqual(appels[nom].call_count, 25, nom)
        budget, _gardee = budget_du_manifeste('/api/django/ventes/devis/')
        self.assertLessEqual(requetes, budget, 'requêtes de la page')  # (b)

        for ligne in lignes:
            with self.subTest(devis=ligne['id']):
                detail = json.loads(self.api.get('/api/django/ventes/devis/%s/' % ligne['id']).content)
                carte, retour = ligne['comparaison_options'], detail['comparaison_options']['roi']
                self.assertIsNone(carte['roi'])  # (c) « non calculé ici »
                self.assertIsNotNone(carte['sans']['ttc'])
                self.assertIsNotNone(carte['avec']['ttc'])
                self.assertEqual(carte, dict(detail['comparaison_options'], roi=None))
                communs = [cle for cle in ligne if cle in detail and cle != 'comparaison_options']
                self.assertGreater(len(communs), 10)
                ecarts = {cle: ligne[cle] for cle in communs if ligne[cle] != detail[cle]}
                self.assertLessEqual(set(ecarts), self.NON_CALCULES_EN_LISTE)
                self.assertEqual(set(ecarts.values()), set() if not ecarts else {None})
                devis = Devis.objects.get(pk=ligne['id'])
                document = builder.build_quote_data(devis, {'pdf_mode': 'onepage'})
                avant = {}
                with productible_de_liste([devis], devis.company):
                    builder.display_totals(devis, donnees=avant)
                for champ in self.CHAMPS_RETOUR:  # (d) — détail = PDF = liste d'avant, au dixième
                    self.assertIsInstance(retour[champ], (int, float), champ)
                    self.assertAlmostEqual(retour[champ], document[champ], places=1, msg=champ)
                    self.assertAlmostEqual(retour[champ], avant[champ], places=1, msg=champ)
        durees = [page()[2] for _ in range(3)]
        self.assertLess(min(durees), self.BUDGET_SECONDES_PAGE, durees)
