"""AVIS70 — tableau de bord du responsable des visites (lecture seule).

Nouveau fichier car : le module de test du viewset (``test_visite_terrain.py``)
dépasse 2 000 lignes ; ces vues sont deux routes de module à part
(``views_tableau.py``), comme ``ma-journee``.
"""
import datetime
import json
from decimal import Decimal
from pathlib import Path

from django.test import TestCase
from django.utils import timezone

from apps.crm.models import Client, Lead, LeadActivity
from apps.ventes.models import Devis
from apps.visites import selectors
from apps.visites.models import VisiteTerrain
from authentication.models import Company

from .test_visite_terrain import BUREAU, TERRAIN, auth, make_user

URL = '/api/django/visites/tableau-de-bord/'
URL_LISTE = '/api/django/visites/tableau-de-bord/liste/'
CONTRATS = Path(__file__).resolve().parents[1] / 'contract_samples'


def _exemple(nom):
    return json.loads((CONTRATS / nom).read_text(encoding='utf-8'))['exemple']


class TableauDeBordTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='AVIS70', slug='avis44-a')
        self.autre = Company.objects.create(nom='AVIS70 B', slug='avis44-b')
        self.terrain = make_user(self.company, 'avis44-terrain', TERRAIN)
        self.bureau = make_user(self.company, 'avis44-bureau', BUREAU)
        self.maintenant = timezone.now()
        self.lead = self._lead('Bennani', jours=20)

    def _lead(self, nom, jours, company=None):
        lead = Lead.objects.create(company=company or self.company, nom=nom)
        Lead.objects.filter(pk=lead.pk).update(
            date_creation=self.maintenant - datetime.timedelta(days=jours))
        return lead

    def _visite(self, lead=None, cree_il_y_a=10, company=None, **champs):
        champs.setdefault('commercial', self.terrain)
        visite = VisiteTerrain.objects.create(
            company=company or self.company, lead=lead or self.lead, **champs)
        VisiteTerrain.objects.filter(pk=visite.pk).update(
            created_at=self.maintenant - datetime.timedelta(days=cree_il_y_a))
        visite.refresh_from_db()
        return visite

    def _il_y_a(self, jours):
        return self.maintenant - datetime.timedelta(days=jours)

    def _tableau(self, periode=30):
        return selectors.tableau_de_bord_visites(
            self.company, periode, self.maintenant)

    def test_droit_visites_valider_et_forme_du_contrat(self):
        self.assertEqual(auth(self.terrain).get(URL).status_code, 403)
        self.assertEqual(auth(self.terrain).get(
            URL_LISTE, {'indicateur': 'faites'}).status_code, 403)
        self._visite(statut='terminee', date_realisee=self._il_y_a(2))
        resp = auth(self.bureau).get(URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        modele = _exemple('tableau_de_bord.json')
        self.assertEqual(sorted(resp.data), sorted(modele))
        self.assertEqual(sorted(resp.data['totaux']), sorted(modele['totaux']))
        self.assertEqual(sorted(resp.data['delais'][0]),
                         sorted(modele['delais'][0]))
        self.assertEqual([d['id'] for d in resp.data['delais']],
                         [d['id'] for d in modele['delais']])
        self.assertEqual(sorted(resp.data['par_semaine'][0]),
                         sorted(modele['par_semaine'][0]))
        self.assertEqual(sorted(resp.data['par_technicien'][0]),
                         sorted(modele['par_technicien'][0]))
        self.assertEqual(resp.data['indicateurs'], modele['indicateurs'])
        liste = auth(self.bureau).get(
            URL_LISTE, {'indicateur': 'en_attente_revue'})
        self.assertEqual(liste.status_code, 200, liste.data)
        modele_liste = _exemple('tableau_de_bord_liste.json')
        self.assertEqual(sorted(liste.data), sorted(modele_liste))
        self.assertEqual(sorted(liste.data['results'][0]),
                         sorted(modele_liste['results'][0]))

    def test_parametres_refuses_en_nommant_le_champ(self):
        api = auth(self.bureau)
        self.assertIn('periode', api.get(URL, {'periode': 7}).data)
        self.assertIn('indicateur',
                      api.get(URL_LISTE, {'indicateur': 'x'}).data)
        self.assertIn('semaine', api.get(
            URL_LISTE, {'indicateur': 'faites', 'semaine': '01/12/2026'}).data)
        # Un jour quelconque désigne sa semaine (ramené au lundi) : 200.
        self.assertEqual(api.get(URL_LISTE, {
            'indicateur': 'faites', 'semaine': '2026-12-02'}).status_code, 200)
        self.assertIn('technicien', api.get(
            URL_LISTE, {'indicateur': 'faites', 'technicien': 'x'}).data)
        self.assertEqual(api.get(URL, {'periode': 90}).data['periode_jours'],
                         90)

    def test_delais_mediane_p80_et_devis_envoye(self):
        # Lead créé il y a 20 j, visite planifiée il y a 10 j (10 j), faite
        # il y a 6 j (4 j), validée il y a 5 j (1 j), devis envoyé il y a
        # 2 j (3 j). Un devis envoyé AVANT le feu vert ne compte pas.
        visite = self._visite(
            statut='validee', date_realisee=self._il_y_a(6),
            validee_le=self._il_y_a(5))
        client = Client.objects.create(
            company=self.company, nom='C44', email='c44@example.com',
            telephone='+212600000044')
        for ref, jours in (('DEV-44-1', 8), ('DEV-44-2', 2)):
            Devis.objects.create(
                company=self.company, reference=ref, client=client,
                lead=self.lead, statut=Devis.Statut.ENVOYE,
                taux_tva=Decimal('20.00'), date_envoi=self._il_y_a(jours))
        delais = {d['id']: d for d in self._tableau()['delais']}
        self.assertEqual(delais['lead_planifiee']['mediane_jours'], 10.0)
        self.assertEqual(delais['planifiee_faite']['mediane_jours'], 4.0)
        self.assertEqual(delais['faite_validee']['mediane_jours'], 1.0)
        self.assertEqual(delais['validee_devis']['mediane_jours'], 3.0)
        self.assertEqual(delais['validee_devis']['echantillon'], 1)
        liste = selectors.liste_tableau_de_bord(
            self.company, 30, 'delai_validee_devis', maintenant=self.maintenant)
        self.assertEqual([ligne['id'] for ligne in liste['results']],
                         [visite.id])
        self.assertEqual(liste['results'][0]['jours'], 3.0)

    def test_p80_au_rang_le_plus_proche(self):
        from apps.visites.selectors_tableau import _mediane_p80

        self.assertEqual(_mediane_p80([]), (None, None))
        self.assertEqual(_mediane_p80([1, 2, 3, 4, 10]), (3, 4))
        self.assertEqual(_mediane_p80([5]), (5, 5))

    def test_premier_coup_et_renvoi(self):
        sans = self._visite(statut='validee', date_realisee=self._il_y_a(4),
                            validee_le=self._il_y_a(3))
        lead2 = self._lead('Alaoui', jours=15)
        avec = self._visite(lead=lead2, statut='validee',
                            date_realisee=self._il_y_a(4),
                            validee_le=self._il_y_a(1))
        note = LeadActivity.objects.create(
            company=self.company, lead=lead2, kind=LeadActivity.Kind.NOTE,
            body='Visite technique renvoyée au commercial. Motif : flou')
        LeadActivity.objects.filter(pk=note.pk).update(
            created_at=self._il_y_a(2))
        tableau = self._tableau()
        self.assertEqual(tableau['totaux']['validees'], 2)
        self.assertEqual(tableau['totaux']['premier_coup'], 1)
        self.assertEqual(tableau['totaux']['avec_renvoi'], 1)
        self.assertEqual(tableau['premier_coup_pourcent'], 50)
        ids = lambda cle: [ligne['id'] for ligne in selectors.liste_tableau_de_bord(  # noqa: E731
            self.company, 30, cle, maintenant=self.maintenant)['results']]
        self.assertEqual(ids('premier_coup'), [sans.id])
        self.assertEqual(ids('avec_renvoi'), [avec.id])

    def test_annulees_non_tenues_attente_et_isolation(self):
        self._visite(statut='annulee')
        self._visite(statut='brouillon',
                     date_prevue=timezone.localdate() - datetime.timedelta(days=3))
        demarree = self._visite(
            statut='brouillon',
            date_prevue=timezone.localdate() - datetime.timedelta(days=3))
        VisiteTerrain.objects.filter(pk=demarree.pk).update(
            en_route_le=self._il_y_a(3))
        self._visite(statut='terminee', date_realisee=self._il_y_a(4),
                     commercial=None)
        lead_b = self._lead('Etranger', jours=5, company=self.autre)
        self._visite(lead=lead_b, company=self.autre, commercial=None,
                     statut='terminee', date_realisee=self._il_y_a(1))
        tableau = self._tableau()
        self.assertEqual(tableau['totaux']['annulees'], 1)
        self.assertEqual(tableau['totaux']['non_tenues'], 1)
        self.assertEqual(tableau['totaux']['en_attente_revue'], 1)
        self.assertEqual(tableau['en_attente_plus_ancienne_jours'], 4.0)
        sans = [t for t in tableau['par_technicien']
                if t['technicien_id'] is None]
        self.assertEqual(sans[0]['en_attente_revue'], 1)
        self.assertEqual(tableau['par_technicien'][-1]['technicien_id'], None)
        liste = selectors.liste_tableau_de_bord(
            self.company, 30, 'en_attente_revue', technicien='aucun',
            maintenant=self.maintenant)
        self.assertEqual(liste['count'], 1)
        self.assertEqual(selectors.liste_tableau_de_bord(
            self.company, 30, 'en_attente_revue', technicien=self.terrain.id,
            maintenant=self.maintenant)['count'], 0)

    def test_chaque_chiffre_egal_a_sa_liste_et_semaines(self):
        for jours in (1, 9, 16):
            self._visite(cree_il_y_a=jours, statut='terminee',
                         date_realisee=self._il_y_a(jours))
        tableau = self._tableau()
        for cle, valeur in tableau['totaux'].items():
            self.assertEqual(selectors.liste_tableau_de_bord(
                self.company, 30, cle, maintenant=self.maintenant)['count'],
                valeur, cle)
        self.assertEqual(sum(s['faites'] for s in tableau['par_semaine']), 3)
        for semaine in tableau['par_semaine']:
            lundi = datetime.date.fromisoformat(semaine['debut'])
            self.assertEqual(lundi.weekday(), 0)
            self.assertEqual(selectors.liste_tableau_de_bord(
                self.company, 30, 'faites', semaine=lundi,
                maintenant=self.maintenant)['count'], semaine['faites'])
