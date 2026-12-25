"""Lot 69 (lenteurs) — l'aperçu de la conception va plus vite SANS changer un chiffre.

* :class:`ApercuIdentiqueTests` : la réponse COMPLÈTE de ``POST conception/apercu/``
  est comparée champ par champ à un golden capturé AVANT les gains.
* :class:`ApercuRequetesTests` : bornes de requêtes, et aucune taille composée deux fois
  pour les mêmes arguments dans UN aperçu.

Un golden ne se met à jour que sur demande (``UPDATE_GOLDEN=1``), jamais pour faire
passer un gain. Fabriques : celles de ``test_conception_lead`` (module, jamais la
classe : le chargeur la rejouerait).
"""
from collections import Counter
import json
import os
import re
from pathlib import Path
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.stock.models import Produit
from apps.ventes.domain import etape_composer, memo_calcul
from apps.ventes.tests import test_conception_lead as T
from apps.ventes.tests._conception_fixtures import _reglages_de_la_societe

DOSSIER = Path(__file__).resolve().parent / 'golden' / 'lot69_apercu'
#: L'empreinte du calcul porte celle du catalogue, donc des identifiants de base ;
#: ``*_produit*`` porte l'identifiant du produit choisi (instable d'une base à l'autre).
CLES_SUR_IDS = re.compile(r'produit(_id)?$')

EMPREINTE = re.compile(r'^[0-9a-f]{64}$')

FABRIQUES = ('setUp', '_patcher', '_utilisateur', '_residentiel', '_ci', '_agricole', '_fiches_residentielles',
             '_site_isole', '_structures', '_fiches_ci', '_cas')


def _masquer(noeud):
    """Masque les seuls identifiants de base ; toute autre valeur reste figée."""
    if isinstance(noeud, dict):
        sortie = {}
        for cle, valeur in noeud.items():
            if CLES_SUR_IDS.search(cle) and isinstance(valeur, dict) and isinstance(valeur.get('valeur'), int):
                sortie[cle] = dict(_masquer(valeur), valeur='<id>')
            elif cle in ('empreinte', '_empreinte') and valeur:
                sortie[cle] = '<empreinte>'
            elif CLES_SUR_IDS.search(cle) and isinstance(valeur, int) and not isinstance(valeur, bool):
                sortie[cle] = '<id>'
            elif cle == 'produits' and isinstance(valeur, dict):  # ``composition_imposee.produits`` : {rôle: id}
                sortie[cle] = {role: '<id>' if isinstance(v, int) else _masquer(v) for role, v in valeur.items()}
            else:
                sortie[cle] = _masquer(valeur)
        return sortie
    if isinstance(noeud, str) and EMPREINTE.match(noeud):
        return '<empreinte>'
    return [_masquer(v) for v in noeud] if isinstance(noeud, list) else noeud


class _Apercu(T._emprunt(T.FigeageDevisAutoTests, *FABRIQUES)):
    def _preparer(self, cas):
        company, lead = self._cas(cas)
        _reglages_de_la_societe(company)
        api = APIClient()
        api.force_authenticate(self._utilisateur(company))
        return api, company, lead

    def _apercu(self, api, lead, **corps):
        reponse = api.post(T.URL_APERCU, dict({'lead': lead.pk, 'calepinage': None}, **corps), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()


class ApercuIdentiqueTests(_Apercu, TestCase):
    """La sortie servie est celle d'avant les gains, champ par champ."""

    def _figer(self, nom, cas, **corps):
        api, company, lead = self._preparer(cas)
        if corps['imposes']:  # l'écran envoie le compte AVEC l'identifiant du panneau de la société
            corps['imposes'] = dict(corps['imposes'], panneau_produit_id=Produit.objects.get(
                company=company, nom='Panneau Jinko 550W').pk)
        photo = _masquer(T._normaliser_figeage(self._apercu(api, lead, **corps)))
        fichier = DOSSIER / f'{nom}.json'
        if os.environ.get('UPDATE_GOLDEN') == '1':
            DOSSIER.mkdir(parents=True, exist_ok=True)
            fichier.write_text(json.dumps(photo, indent=1, sort_keys=True, ensure_ascii=False) + '\n',
                               encoding='utf-8')
        self.assertTrue(fichier.is_file(), f'golden {nom} absent : capturer avec UPDATE_GOLDEN=1')
        ecarts = T._ecarts_figeage(json.loads(fichier.read_text(encoding='utf-8')), photo)
        self.assertEqual(ecarts, [], f'{nom} : la réponse de l\'aperçu a changé :\n' + '\n'.join(ecarts[:40]))
        self.assertEqual(photo['etat'], 'complet', photo.get('refus'))
        self.assertTrue(photo['valeurs'] and photo['blocs'])  # le golden n'est pas vide

    def test_residentiel_libre(self):
        self._figer('res_libre', 'res_facture_dirhams', entrees={}, imposes={})

    def test_residentiel_saisies_de_l_ecran(self):
        self._figer('res_saisies', 'res_conception_electrique', imposes={},
                    entrees={'facture_hiver': '2400', 'facture_ete': '3100', 'ete_differente': True})

    def test_residentiel_composition_imposee(self):
        self._figer('res_imposee', 'res_conception_electrique', entrees={}, imposes={'nb_panneaux': 9})

    def test_commercial_deux_options(self):
        self._figer('ci_deux_options', 'ci_commercial_deux_options', entrees={}, imposes={})

    def test_agricole(self):
        self._figer('agr_libre', 'agr_pompe_courbe', entrees={}, imposes={})


class ApercuRequetesTests(_Apercu, TestCase):
    """Un aperçu lit et compose chaque chose une fois."""

    def _requetes(self, cas, borne):
        api, _company, lead = self._preparer(cas)
        with CaptureQueriesContext(connection) as lues:
            self.assertEqual(self._apercu(api, lead, entrees={}, imposes={})['etat'], 'complet')
        sql = [q['sql'] for q in lues.captured_queries]
        gammes = sum('FROM "ventes_parametresgammes"' in q for q in sql)
        tables = Counter(re.findall(r'FROM "(\w+)"', ' '.join(sql))).most_common(12)
        self.assertLessEqual(len(sql), borne, tables)
        self.assertLessEqual(gammes, 1, tables)

    def test_requetes_residentiel(self):
        self._requetes('res_facture_dirhams', 40)

    def test_requetes_commercial(self):
        self._requetes('ci_commercial_deux_options', 80)

    def test_aucune_taille_composee_deux_fois(self):
        api, _company, lead = self._preparer('res_facture_dirhams')
        vues, vrai = Counter(), etape_composer.composer

        def compte(intention):
            vues[repr([(cle, valeur) for cle, valeur in sorted(vars(intention).items())
                       if cle not in ('company', 'reglages', 'avertissements')])] += 1
            return vrai(intention)

        with mock.patch.object(etape_composer, 'composer', compte):
            self._apercu(api, lead, entrees={}, imposes={})
        self.assertGreater(len(vues), 20)
        self.assertEqual(sum(vues.values()) - len(vues), 0,
                         f'{sum(vues.values())} compositions, {len(vues)} distinctes')


class CarnetDuCalculTests(SimpleTestCase):
    """Le carnet ne vit que le temps d'UN calcul."""

    def test_hors_carnet_rien_n_est_garde(self):
        appels = []
        memo_calcul.une_fois('c', lambda: appels.append(1))
        memo_calcul.une_fois('c', lambda: appels.append(1))
        self.assertEqual(len(appels), 2)

    def test_un_carnet_par_calcul(self):
        valeurs = iter(range(9))
        lire = lambda: memo_calcul.une_fois('c', lambda: next(valeurs))  # noqa: E731
        with memo_calcul.carnet_du_calcul():
            premier = lire()
            with memo_calcul.carnet_du_calcul():  # l'aperçu englobe la conception
                self.assertEqual(lire(), premier)
            self.assertEqual(lire(), premier)
        with memo_calcul.carnet_du_calcul():
            self.assertNotEqual(lire(), premier)
        self.assertFalse(memo_calcul.carnet_ouvert())
