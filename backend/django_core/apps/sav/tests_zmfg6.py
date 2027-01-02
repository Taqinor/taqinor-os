"""ZMFG6 — Feuilles de maintenance (worksheets) remplies par le technicien.

Couvre :
  * OFF (défaut) → l'action `worksheet/` répond 409 (ENF50 : ticket existant, fonction éteinte) ;
  * ON → création idempotente depuis un modèle, mise à jour des valeurs,
    complétion bloquée tant qu'un champ requis manque, complétion OK une fois
    tous les champs requis renseignés ;
  * migration additive (défaut OFF).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_zmfg6 -v 2
"""
import json
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.sav.models import (
    SavSlaSettings, Ticket, TicketWorksheet, WorksheetMaintenanceModele,
)

User = get_user_model()


def make_company(slug='sav-zmfg6', nom='Sav Co ZMFG6'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class ZMFG6WorksheetTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = User.objects.create_user(
            username='zmfg6_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.admin)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='ZMFG6',
            email='zmfg6-client@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-ZMFG6', client=self.client_obj)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-ZMFG6-1',
            client=self.client_obj, installation=self.inst,
            created_by=self.admin)
        self.modele = WorksheetMaintenanceModele.objects.create(
            company=self.company, nom='Contrôle onduleur',
            champs=[
                {'cle': 'pression_bar', 'libelle': 'Pression (bar)',
                 'type': 'nombre', 'requis': True},
                {'cle': 'nettoye', 'libelle': 'Nettoyé', 'type': 'case',
                 'requis': False},
            ])

    def _activer_toggle(self):
        sla = SavSlaSettings.get(self.company)
        sla.worksheets_maintenance_actifs = True
        sla.save(update_fields=['worksheets_maintenance_actifs'])

    def test_modele_champs_nul_et_substituts_isoles_acceptes(self):
        # api-fuzz-full : un NUL ou un substitut isolé dans ``champs`` (clés
        # comprises) faisait répondre 500 au stockage jsonb.
        resp = self.api.post('/api/django/sav/worksheet-modeles/', json.dumps({
            'nom': 'Fuzz\ud9d1', 'champs': [
                {'o\u0000x\ud955': ['a\u0000', {'k\ud800': None}]}],
        }), content_type='application/json')  # substituts isolés : JSON brut
        self.assertEqual(resp.status_code, 201, resp.content)
        modele = WorksheetMaintenanceModele.objects.get(pk=resp.data['id'])
        self.assertEqual(modele.nom, 'Fuzz')
        self.assertEqual(modele.champs, [{'ox': ['a', {'k': None}]}])

    def test_off_by_default_returns_409(self):
        resp = self.api.get(f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/')
        self.assertEqual(resp.status_code, 409)  # ENF50 (6ALxpE)

    def test_on_creates_worksheet_idempotently(self):
        self._activer_toggle()
        resp1 = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'modele_id': self.modele.pk}, format='json')
        self.assertEqual(resp1.status_code, 201)
        self.assertEqual(TicketWorksheet.objects.count(), 1)

        resp2 = self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'modele_id': self.modele.pk}, format='json')
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(TicketWorksheet.objects.count(), 1)

    def test_required_field_missing_blocks_completion(self):
        self._activer_toggle()
        self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'modele_id': self.modele.pk}, format='json')
        resp = self.api.patch(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'complete': True}, format='json')
        self.assertEqual(resp.status_code, 400)
        worksheet = TicketWorksheet.objects.get(ticket=self.ticket)
        self.assertFalse(worksheet.complete)

    def test_filling_required_field_allows_completion(self):
        self._activer_toggle()
        self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'modele_id': self.modele.pk}, format='json')
        resp = self.api.patch(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'valeurs': {'pression_bar': 3.2}, 'complete': True}, format='json')
        self.assertEqual(resp.status_code, 200)
        worksheet = TicketWorksheet.objects.get(ticket=self.ticket)
        self.assertTrue(worksheet.complete)
        self.assertEqual(worksheet.complete_par, self.admin)
        self.assertIsNotNone(worksheet.complete_le)

    def test_values_are_rendered_in_pdf(self):
        self._activer_toggle()
        self.api.post(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'modele_id': self.modele.pk}, format='json')
        self.api.patch(
            f'/api/django/sav/tickets/{self.ticket.pk}/worksheet/',
            {'valeurs': {'pression_bar': 3.2}}, format='json')

        from apps.sav.pdf import _worksheet_payload
        self.ticket.refresh_from_db()
        payload = _worksheet_payload(self.ticket)
        self.assertIsNotNone(payload)
        pression = next(
            c for c in payload['champs'] if c['libelle'] == 'Pression (bar)')
        self.assertEqual(pression['valeur'], 3.2)

    def test_no_worksheet_omits_pdf_section(self):
        from apps.sav.pdf import _worksheet_payload
        self.assertIsNone(_worksheet_payload(self.ticket))


class PointsEntretienTest(TestCase):
    """XS-F19 / D6 — fiche d'entretien : champs de type ``point``."""

    DEBIT = 'Débit relevé : ajoutez une photo ou une mesure.'

    def setUp(self):
        self.company = make_company('sav-points', 'Sav Points')
        self.admin = User.objects.create_user(
            username='points_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = auth(self.admin)
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='Points',
            email='points@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-PTS', client=client)
        self.ticket = self._ticket('SAV-PTS-1')
        self.modele = WorksheetMaintenanceModele.objects.create(
            company=self.company, nom='Entretien pompage', champs=[
                {'cle': 'debit', 'libelle': 'Débit relevé', 'type': 'point'},
                {'cle': 'cables', 'libelle': 'Câbles et connexions', 'type': 'point'},
                {'cle': 'debit_m3', 'libelle': 'Débit en pompage', 'type': 'mesure',
                 'unite': 'm³/h', 'requis': True}])
        sla = SavSlaSettings.get(self.company)
        sla.worksheets_maintenance_actifs = True
        sla.save(update_fields=['worksheets_maintenance_actifs'])
        self.url = self._url(self.ticket)
        self.api.post(self.url, {'modele_id': self.modele.pk}, format='json')

    def _ticket(self, reference):
        return Ticket.objects.create(
            company=self.company, reference=reference, client=self.inst.client,
            installation=self.inst, created_by=self.admin)

    def _url(self, ticket):
        return f'/api/django/sav/tickets/{ticket.pk}/worksheet/'

    def _patch(self, **corps):
        return self.api.patch(self.url, corps, format='json')

    def _piece(self, ticket=None, company=None, mime='image/jpeg'):
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        ticket = ticket or self.ticket
        return Attachment.objects.create(
            company=company or ticket.company, object_id=ticket.pk,
            content_type=ContentType.objects.get_for_model(Ticket),
            file_key='attachments/points.jpg', filename='points.jpg', mime=mime)

    def _feuille(self):
        return TicketWorksheet.objects.get(ticket=self.ticket)

    def test_anomalie_sans_photo_ni_mesure_refusee_en_nommant_le_point(self):
        resp = self._patch(complete=True, valeurs={
            'debit': {'etat': 'anomalie'}, 'cables': {'etat': 'bon'},
            'debit_m3': 12})
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn(self.DEBIT, resp.data['detail'])
        self.assertNotIn('Câbles', resp.data['detail'])
        self.assertFalse(self._feuille().complete)

    def test_manquants_nommes_par_leur_libelle(self):
        resp = self._patch(complete=True)
        self.assertEqual(resp.status_code, 400)
        for libelle in ('Débit relevé', 'Câbles et connexions', 'Débit en pompage'):
            self.assertIn(libelle, resp.data['detail'])
        self.assertNotIn('debit_m3', resp.data['detail'])
        self.assertEqual(
            self.api.get(self.url).data['champs_requis_manquants'],
            ['Débit relevé', 'Câbles et connexions', 'Débit en pompage'])

    def test_photo_ou_mesure_suffit(self):
        piece = self._piece()
        resp = self._patch(complete=True, valeurs={
            'debit': {'etat': 'anomalie', 'photo': piece.pk},
            'cables': {'etat': 'anomalie', 'mesure': 0, 'note': ''},
            'debit_m3': 12})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['complete'])
        self.assertEqual(self._feuille().valeurs['cables'],
                         {'etat': 'anomalie', 'mesure': 0})

    def test_photo_d_un_autre_ticket_ou_d_une_autre_societe_refusee(self):
        autre = make_company('sav-points-b', 'Sav Points B')
        for piece in (self._piece(ticket=self._ticket('SAV-PTS-2')),
                      self._piece(company=autre),
                      self._piece(mime='application/pdf')):
            resp = self._patch(valeurs={
                'debit': {'etat': 'anomalie', 'photo': piece.pk}})
            self.assertEqual(resp.status_code, 400, resp.content)
            self.assertIn('Débit relevé', resp.data['detail'])
        self.assertEqual(self._feuille().valeurs, {})

    def test_photo_supprimee_depuis_bloque_la_fin(self):
        piece = self._piece()
        self._patch(valeurs={'debit': {'etat': 'anomalie', 'photo': piece.pk},
                             'cables': {'etat': 'sans_objet'}, 'debit_m3': 3})
        piece.delete()
        resp = self._patch(complete=True)
        self.assertEqual(resp.status_code, 400)
        self.assertIn('Débit relevé', resp.data['detail'])

    def test_formes_imprevues_400_jamais_500(self):
        formes = [
            [1], 'texte', 5, [],
            {'debit': 'bon'}, {'debit': None}, {'debit': [1]}, {'debit': {}},
            {'debit': {'etat': 'parfait'}}, {'debit': {'etat': ['bon']}},
            {'debit': {'etat': 'bon', 'autre': 1}},
            {'debit': {'etat': 'bon', 'photo': '7'}},
            {'debit': {'etat': 'bon', 'photo': True}},
            {'debit': {'etat': 'bon', 'photo': 10 ** 30}},
            {'debit': {'etat': 'bon', 'mesure': {'a': 1}}},
            {'debit': {'etat': 'bon', 'mesure': False}},
            {'debit': {'etat': 'bon', 'note': 4}},
            {'debit_m3': {'etat': 'bon'}}, {'debit_m3': [1]}, {'inconnu': {'a': 1}},
        ]
        for forme in formes:
            resp = self._patch(valeurs=forme)
            self.assertEqual(resp.status_code, 400, f'{forme!r} {resp.content}')
        for brut in ('[1]', '{"valeurs": {"debit_m3": 1e999}}'):
            resp = self.api.patch(self.url, brut, content_type='application/json')
            self.assertEqual(resp.status_code, 400, f'{brut} {resp.content}')
        resp = self._patch(valeurs={'debit': {'etat': 'bon', 'note': 'a\u0000b'}})
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(self._feuille().valeurs['debit']['note'], 'ab')

    def test_rapport_pdf_imprime_l_etat_en_clair(self):
        from apps.sav.pdf import _worksheet_payload
        self._patch(valeurs={
            'debit': {'etat': 'anomalie', 'mesure': 5.2, 'note': 'Eau trouble',
                      'photo': self._piece().pk},
            'cables': {'etat': 'sans_objet'}})
        self.ticket.refresh_from_db()
        lignes = {c['libelle']: c['valeur']
                  for c in _worksheet_payload(self.ticket)['champs']}
        self.assertEqual(lignes['Débit relevé'],
                         'Anomalie : 5.2, Eau trouble, photo jointe')
        self.assertEqual(lignes['Câbles et connexions'], 'Sans objet')

    def test_precedente_feuille_completee_du_meme_chantier(self):
        self.assertIsNone(self.api.get(self.url).data['precedente'])
        self._patch(complete=True, valeurs={
            'debit': {'etat': 'bon', 'note': 'vu avec le gardien'},
            'cables': {'etat': 'bon'}, 'debit_m3': 14})
        suivant = self._url(self._ticket('SAV-PTS-3'))
        resp = self.api.post(suivant, {'modele_id': self.modele.pk}, format='json')
        precedente = resp.data['precedente']
        self.assertEqual(precedente['valeurs']['debit'], {'etat': 'bon'})
        self.assertEqual(precedente['valeurs']['debit_m3'], 14)
        self.assertTrue(precedente['complete_le'])
        # La feuille complétée ne se compare pas à elle-même.
        self.assertIsNone(self.api.get(self.url).data['precedente'])

    def test_montants_masques_dans_les_textes_du_point(self):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Terrain points',
            permissions=['sav_voir', 'sav_gerer'])
        tech = auth(User.objects.create_user(
            username='points_tech', password='x', role=role,
            company=self.company))
        Ticket.objects.filter(pk=self.ticket.pk).update(
            technicien_responsable=User.objects.get(username='points_tech'))
        secret = 'Pompe à 4500 DH'
        self._patch(valeurs={'debit': {'etat': 'anomalie', 'note': secret}})
        lu = tech.get(self.url).data['valeurs']['debit']
        self.assertNotIn('4500', lu['note'])
        resp = tech.patch(self.url, {'valeurs': {'debit': {
            'etat': 'anomalie', 'mesure': 'joint usé', 'note': lu['note']}}},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(self._feuille().valeurs['debit'], {
            'etat': 'anomalie', 'mesure': 'joint usé', 'note': secret})
        # Écrire la mesure ne rend pas l'auteur de la note.
        self.assertNotIn('4500', str(tech.get(self.url).data['valeurs']))

    def test_droit_et_autre_societe(self):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Lecture points', permissions=['sav_voir'])
        lecteur = User.objects.create_user(
            username='points_lecture', password='x', role=role, company=self.company)
        autre = User.objects.create_user(
            username='points_autre', password='x', role_legacy='admin',
            company=make_company('sav-points-c', 'Sav Points C'))
        corps = {'valeurs': {'debit': {'etat': 'bon'}}}
        self.assertEqual(
            auth(lecteur).patch(self.url, corps, format='json').status_code, 403)
        self.assertEqual(
            auth(autre).patch(self.url, corps, format='json').status_code, 404)
