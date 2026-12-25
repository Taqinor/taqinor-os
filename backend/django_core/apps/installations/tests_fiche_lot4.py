"""Chantiers L5, lot 4 : ce que la fiche attendait encore du serveur. Chaque
clé est lue par la ROUTE. Nouveau fichier car : ``tests_carte_chantier.py`` et
``tests_prochaine_action.py`` dépassent déjà mille lignes."""
import datetime
import json
from pathlib import Path
from unittest import mock

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.crm.models import Lead
from apps.installations import carte_chantier
from apps.installations.models import Installation, Reserve
from apps.installations.tests_carte_chantier import BASE, CarteChantierTests

CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_pret_a_poser.json').read_text(encoding='utf-8'))
EXEMPLES = ('exemple', 'exemple_technicien_sans_ventes', 'exemple_vide',
            'exemple_client_a_confirmer')


class FicheLot4Tests(TestCase):
    setUp = CarteChantierTests.setUp
    _chantier = CarteChantierTests._chantier
    _liste = CarteChantierTests._liste

    def _fiche(self, inst, suite=''):
        r = self.api.get(f'{BASE}{inst.pk}/{suite}')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    # ── point 1 : la fiche dit les mêmes faits que le tableau ─────────────
    def _muet(self, jours):
        """Un chantier dont le client est sans nouvelle depuis ``jours``."""
        inst = self._chantier(bom=False)
        Installation.objects.filter(pk=inst.pk).update(
            lead=Lead.objects.create(company=self.company, nom='Client muet'),
            date_creation=timezone.now() - datetime.timedelta(days=jours))
        return inst

    def _reserve(self, inst, **champs):
        return Reserve.objects.create(
            company=self.company, installation=inst, origine='reception',
            description='Goulotte à reprendre', **champs)

    def test_reserves_et_sans_nouvelle_egaux_au_tableau(self):
        """ROUGE sans la correction : les deux clés étaient absentes du détail."""
        muet, calme = self._muet(9), self._chantier()
        self._reserve(muet)
        self._reserve(muet)
        liste = self._liste()
        for inst, attendu in ((muet, (2, 9)), (calme, (0, None))):
            fiche = self._fiche(inst)
            for lu in (fiche, liste[inst.pk]):
                self.assertEqual(
                    (lu['reserves_ouvertes'], lu['sans_nouvelle_jours']), attendu)
            self.assertEqual(fiche['etat_fiche'], liste[inst.pk]['etat_carte'])
            self.assertNotIn('etat_carte', fiche)  # reste une clé de la liste
            self.assertNotIn('equipements_parc', liste[inst.pk])  # clé du détail
        for exemple in EXEMPLES:
            self.assertLessEqual({'reserves_ouvertes', 'sans_nouvelle_jours'},
                                 set(CONTRAT[exemple]), exemple)

    def test_reponse_d_une_ecriture_sert_les_memes_faits(self):
        inst = self._chantier()
        self._reserve(inst)
        r = self.api.patch(f'{BASE}{inst.pk}/', {'notes': 'relu'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['reserves_ouvertes'], r.data['sans_nouvelle_jours']), (1, None))

    # ── point 5 : les mots de la maquette ─────────────────────────────────
    def test_reserve_ajoutee_sans_le_nom_interne_de_son_origine(self):
        """ROUGE sans la correction : « Réserve ajoutée (Recette) : … »."""
        inst = self._chantier(statut=Installation.Statut.INSTALLE)
        for bloquante, attendu in ((False, 'Réserve ajoutée : Goulotte à refixer'),
                                   (True, 'Réserve bloquante ajoutée : Goulotte à refixer')):
            r = self.api.post(f'{BASE}{inst.pk}/reserves/', {
                'description': 'Goulotte à refixer', 'origine': 'recette',
                'bloquante': bloquante}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(self._fiche(inst, 'fil/')['entrees'][0]['titre'], attendu)

    def test_la_carte_n_est_calculee_qu_une_fois_par_fiche(self):
        """Mutant : une carte recalculée par clé ⇒ trois calculs ⇒ échec."""
        inst = self._chantier()
        self._reserve(inst)
        with mock.patch.object(carte_chantier, 'cartes_de_la_page',
                               wraps=carte_chantier.cartes_de_la_page) as calcul:
            fiche = self._fiche(inst)
        self.assertEqual(fiche['reserves_ouvertes'], 1)
        self.assertEqual(calcul.call_count, 1)

    def test_requetes_constantes_sur_la_liste(self):
        """Mutant : une lecture des réserves, du parc ou des photos par
        chantier de la liste ⇒ le compte grandit avec elle ⇒ échec."""
        def compter(attendu):
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(len(self._liste()), attendu)
            return [sum(1 for q in ctx.captured_queries if f'FROM "{t}"' in q['sql'])
                    for t in ('installations_reserve', 'sav_equipement', 'records_attachment')]
        for _ in range(2):
            self._reserve(self._chantier())
        compter(2)  # caches chauds
        avec_2 = compter(2)
        self.assertTrue(avec_2[0], avec_2)
        for _ in range(4):
            self._reserve(self._chantier())
        self.assertEqual(compter(6), avec_2)
