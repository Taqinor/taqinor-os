"""ALEA9 — ``POST /api/django/visites/visites/`` délègue à
``services.planifier_visite`` : mêmes gardes, aucun doublon, une seule note.

Rejoue la sonde V4 LVIS-5 : aujourd'hui 201, 201 et une note doublée
(« Visite technique créée. » + « Visite technique planifiée le … »).
"""
import datetime
import json
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase
from django.utils import timezone

from apps.crm.models import LeadActivity
from apps.visites import services
from apps.visites.models import VisiteTerrain
from apps.visites.serializers import VisiteTerrainSerializer
from apps.visites.tests.test_visite_terrain import (
    BUREAU, User, VisiteTerrainBase, auth, make_user)

URL = '/api/django/visites/visites/'
CONTRAT = (Path(services.__file__).parent / 'contract_samples'
           / 'visite_planifier.json')


class VisiteExistanteSansBaseTests(SimpleTestCase):
    """D-CHL5-74 — la règle elle-même, avec des doublures (aucune base)."""

    def setUp(self):
        self.lead = SimpleNamespace(company_id=1)
        self.demain = timezone.localdate() + datetime.timedelta(days=1)

    def _visite(self, **champs):
        technicien = SimpleNamespace(
            get_full_name=lambda: 'Youssef Alami', username='youssef')
        return SimpleNamespace(**{
            'pk': 13, 'date_prevue': self.demain, 'commercial': technicien,
            'heure_debut': datetime.time(9, 30), **champs})

    def _planifier(self, existante, **options):
        with mock.patch.object(services, 'visite_en_attente',
                               return_value=existante), \
                mock.patch.object(services, '_deplacer_visite',
                                  return_value='déplacée') as deplacer:
            try:
                return services.planifier_visite(
                    self.lead, None, self.demain, replanifier=True,
                    **options), deplacer
            except services.VisiteExistante as refus:
                return refus, deplacer

    def test_sans_confirmation_409_et_rien_n_est_deplace(self):
        refus, deplacer = self._planifier(
            self._visite(), avertir_existante=True)
        self.assertEqual(refus.status_code, 409)
        self.assertEqual(refus.detail['code'], 'visite_existante')
        self.assertEqual(refus.detail['visite_existante']['id'], 13)
        self.assertEqual(
            refus.detail['detail'],
            f'Une visite existe le {self.demain:%d/%m/%Y} à 9h30, '
            'avec Youssef Alami.')
        deplacer.assert_not_called()

    def test_confirmee_ou_appel_interne_deplace(self):
        resultat, deplacer = self._planifier(self._visite())
        self.assertEqual(resultat, ('déplacée', {}))
        deplacer.assert_called_once()

    def test_visite_passee_ne_demande_rien(self):
        hier = timezone.localdate() - datetime.timedelta(days=1)
        resultat, _ = self._planifier(
            self._visite(date_prevue=hier), avertir_existante=True)
        self.assertEqual(resultat, ('déplacée', {}))

    def test_corps_du_contrat(self):
        exemple = json.loads(
            CONTRAT.read_text(encoding='utf-8'))['exemple_visite_existante']
        self.assertEqual(services.VisiteExistante(self._visite(
            date_prevue=datetime.date(2026, 9, 24))).detail, exemple)

    def test_ni_heure_ni_technicien_la_phrase_les_omet(self):
        corps = services.VisiteExistante(self._visite(
            date_prevue=datetime.date(2026, 9, 24), heure_debut=None,
            commercial=None)).detail
        self.assertEqual(corps['detail'], 'Une visite existe le 24/09/2026.')
        self.assertIsNone(corps['visite_existante']['heure_debut'])
        self.assertIsNone(corps['visite_existante']['technicien'])

    def test_confirmation_a_la_creation_seulement(self):
        self.assertIn('replanifier', VisiteTerrainSerializer().fields)
        self.assertNotIn(
            'replanifier', VisiteTerrainSerializer(VisiteTerrain()).fields)


class PlanificationUniqueTests(VisiteTerrainBase):
    def setUp(self):
        super().setUp()
        self.api_bureau = auth(self.bureau)
        self.inactif = make_user(self.company, 'alea9-inactif', BUREAU)
        self.inactif.is_active = False
        self.inactif.save(update_fields=['is_active'])
        self.aujourdhui = timezone.localdate()
        self.hier = self.aujourdhui - datetime.timedelta(days=1)
        self.demain = self.aujourdhui + datetime.timedelta(days=1)

    def _en_attente(self):
        return VisiteTerrain.objects.create(
            company=self.company, lead=self.lead, commercial=self.commercial,
            statut=VisiteTerrain.Statut.BROUILLON,
            date_prevue=self.aujourdhui + datetime.timedelta(days=5))

    def _notes_visite(self):
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Visite technique')
        return list(notes.values_list('body', flat=True))

    def test_create_date_passee_refusee(self):
        # CI #997 fuzz : la date passée dépend de l'horloge (état), pas de la
        # forme du corps -> 409, même corps ``{date_prevue: [...]}``.
        resp = self.api_bureau.post(
            URL, {'lead': self.lead.id, 'date_prevue': self.hier.isoformat()},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('date_prevue', resp.data)
        self.assertIn('passé', resp.data['date_prevue'][0])
        self.assertFalse(VisiteTerrain.objects.filter(lead=self.lead).exists())

    def test_create_commercial_inactif_refuse(self):
        resp = self.api_bureau.post(
            URL, {'lead': self.lead.id, 'date_prevue': self.hier.isoformat(),
                  'commercial': self.inactif.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('date_prevue', resp.data)
        self.assertIn('commercial', resp.data)
        self.assertFalse(VisiteTerrain.objects.filter(lead=self.lead).exists())

    def test_create_replanifie_sans_doublon(self):
        attente = self._en_attente()
        refus = self.api_bureau.post(
            URL, {'lead': self.lead.id, 'date_prevue': self.hier.isoformat(),
                  'commercial': self.inactif.id}, format='json')
        self.assertEqual(refus.status_code, 400, refus.data)
        # D-CHL5-74 — sans confirmation : 409 nommé, rien n'a bougé.
        corps = {'lead': self.lead.id, 'date_prevue': self.demain.isoformat()}
        refus = self.api_bureau.post(URL, corps, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'visite_existante')
        self.assertEqual(refus.data['visite_existante']['id'], attente.id)
        self.assertEqual(self._notes_visite(), [])
        date_avant = attente.date_prevue
        attente.refresh_from_db()
        self.assertEqual(attente.date_prevue, date_avant)
        resp = self.api_bureau.post(
            URL, {**corps, 'replanifier': True}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['id'], attente.id)
        self.assertEqual(
            VisiteTerrain.objects.filter(lead=self.lead).count(), 1)
        attente.refresh_from_db()
        self.assertEqual(attente.date_prevue, self.demain)
        # Le rendez-vous déplacé garde son assigné.
        self.assertEqual(attente.commercial_id, self.commercial.id)

    def test_create_une_seule_note(self):
        self._en_attente()
        self.api_bureau.post(
            URL, {'lead': self.lead.id, 'date_prevue': self.hier.isoformat(),
                  'commercial': self.inactif.id}, format='json')
        self.api_bureau.post(
            URL, {'lead': self.lead.id, 'replanifier': True,
                  'date_prevue': self.demain.isoformat()}, format='json')
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertTrue(notes[0].startswith('Visite technique planifiée le'),
                        notes)

    def test_creation_datee_sans_attente_une_seule_note(self):
        resp = self.api_bureau.post(
            URL, {'lead': self.lead.id,
                  'date_prevue': self.demain.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        notes = self._notes_visite()
        self.assertEqual(len(notes), 1, notes)
        self.assertNotIn('Visite technique créée', notes[0])
        visite = VisiteTerrain.objects.get(pk=resp.data['id'])
        # Sans ``commercial`` dans le corps, le créateur est assigné.
        self.assertEqual(visite.commercial_id, self.bureau.id)


class DatePrevueTests(VisiteTerrainBase):
    """ALEA10 — rejoue la sonde V4 LVIS-4 : PATCH de ``date_prevue`` d'une
    visite TERMINÉE rendait 200, réémettait ``visite_planifiee`` et annulait
    « Préparer et envoyer le devis »."""

    def setUp(self):
        super().setUp()
        self.aujourdhui = timezone.localdate()
        self.hier = self.aujourdhui - datetime.timedelta(days=1)

    def _patch_date(self, visite_id, jour):
        return self.api.patch(f'{URL}{visite_id}/',
                              {'date_prevue': jour.isoformat()},
                              format='json')

    def _visite_terminee(self):
        resp = self.api.post(
            URL, {'lead': self.lead.id,
                  'date_prevue': self.aujourdhui.isoformat()},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        visite_id = resp.data['id']
        self.remplir(visite_id)
        fin = self.api.post(f'{URL}{visite_id}/terminer/', {}, format='json')
        self.assertEqual(fin.status_code, 200, fin.data)
        return visite_id

    def _etat_suivi(self):
        self.lead.refresh_from_db()
        etapes = sorted(self.lead.relance_etapes.values_list(
            'id', 'libelle', 'statut', 'due_date'))
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Visite technique planifiée').count()
        return etapes, notes, self.lead.visite_prevue_le

    def test_date_visite_terminee_refusee(self):
        visite_id = self._visite_terminee()
        demain = self.aujourdhui + datetime.timedelta(days=1)
        for jour in (self.hier, demain):
            with self.subTest(jour=jour):
                resp = self._patch_date(visite_id, jour)
                self.assertEqual(resp.status_code, 409, resp.data)  # ENF11
                self.assertIn('date_prevue', resp.data)
                self.assertIn('déjà réalisée', resp.data['date_prevue'][0])
        visite = VisiteTerrain.objects.get(pk=visite_id)
        self.assertEqual(visite.date_prevue, self.aujourdhui)

    def test_date_passee_refusee(self):
        visite_id = self.creer_visite()
        resp = self._patch_date(visite_id, self.hier)
        self.assertEqual(resp.status_code, 409, resp.data)  # ENF11
        self.assertIn('passé', resp.data['date_prevue'][0])
        self.assertIsNone(VisiteTerrain.objects.get(pk=visite_id).date_prevue)

    def test_preparer_devis_non_annule(self):
        visite_id = self._visite_terminee()
        avant = self._etat_suivi()
        # ENF11 (nocturne 15/10) — visite déjà réalisée : sa date ne bouge plus,
        # refus d'ÉTAT 409 nommant ``date_prevue`` (messages en texte simple).
        for jour in (self.aujourdhui + datetime.timedelta(days=2), self.hier):
            resp = self._patch_date(visite_id, jour)
            self.assertEqual(resp.status_code, 409, resp.content.decode())
            self.assertIn('date_prevue', resp.data, resp.content.decode())
            self.assertIn('réalisée', str(resp.data['date_prevue']))
        # Persistance : file de relances, notes et date du lead identiques.
        self.assertEqual(self._etat_suivi(), avant)

    def test_brouillon_date_future_recale(self):
        visite_id = self.creer_visite()
        jour = self.aujourdhui + datetime.timedelta(days=3)
        resp = self._patch_date(visite_id, jour)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(VisiteTerrain.objects.get(pk=visite_id).date_prevue,
                         jour)
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Visite technique planifiée').count()
        self.assertEqual(notes, 1)


class SourceUniqueRendezVousTests(VisiteTerrainBase):
    """AVIS5 (D-VIS-2) — la VISITE est la seule source du rendez-vous :
    l'``Appointment`` d'agenda et les champs du lead en DÉCOULENT, par une
    seule fonction du CRM ; la fiche et l'agenda déplacent la visite."""

    def setUp(self):
        super().setUp()
        import zoneinfo

        self.tz = zoneinfo.ZoneInfo('Africa/Casablanca')
        self.j3 = timezone.localdate() + datetime.timedelta(days=3)
        self.j5 = timezone.localdate() + datetime.timedelta(days=5)
        self.admin = User.objects.create_user(
            username='avis5-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api_admin = auth(self.admin)

    def _rdvs(self):
        from apps.crm.models import Appointment
        return list(Appointment.objects.filter(lead=self.lead))

    def _quand(self, jour, heure, minute=0):
        return datetime.datetime.combine(
            jour, datetime.time(heure, minute), tzinfo=self.tz)

    def _planifier(self, jour, heure='10:00'):
        corps = {'lead': self.lead.id, 'date_prevue': jour.isoformat()}
        if heure:
            corps['heure_debut'] = heure
        resp = self.api.post(URL, corps, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        return resp.data['id']

    def test_planifier_avec_heure_cree_un_rendez_vous_et_date_le_lead(self):
        from apps.crm.models import Appointment
        self._planifier(self.j3)
        rdvs = self._rdvs()
        self.assertEqual(len(rdvs), 1)
        self.assertEqual(rdvs[0].scheduled_at, self._quand(self.j3, 10))
        self.assertEqual(rdvs[0].statut, Appointment.Statut.PLANIFIE)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j3)

    def test_sans_heure_aucun_rendez_vous_invente(self):
        self._planifier(self.j3, heure=None)
        self.assertEqual(self._rdvs(), [])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j3)

    def test_deplacer_la_visite_deplace_le_meme_rendez_vous(self):
        visite_id = self._planifier(self.j3)
        rdv = self._rdvs()[0]
        rdv.reminder_sent = True
        rdv.save(update_fields=['reminder_sent'])
        resp = self.api.patch(f'{URL}{visite_id}/',
                              {'date_prevue': self.j5.isoformat()},
                              format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        rdvs = self._rdvs()
        self.assertEqual([r.pk for r in rdvs], [rdv.pk])
        self.assertEqual(rdvs[0].scheduled_at, self._quand(self.j5, 10))
        self.assertFalse(rdvs[0].reminder_sent)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j5)
        # L'heure seule bouge : le rendez-vous suit.
        resp = self.api.patch(f'{URL}{visite_id}/', {'heure_debut': '15:30'},
                              format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._rdvs()[0].scheduled_at,
                         self._quand(self.j5, 15, 30))

    def test_deplacer_la_visite_laisse_une_note_au_chatter(self):
        """AVIS339 — un déplacement réel : UNE note avec les deux créneaux,
        auteur = l'acteur ; un PATCH identique n'écrit rien."""
        visite_id = self._planifier(self.j3, heure='15:00')
        notes = LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Visite technique déplacée')
        self.assertEqual(notes.count(), 0)
        resp = self.api_admin.patch(f'{URL}{visite_id}/',
                                    {'heure_debut': '10:00'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(notes.count(), 1)
        note = notes.get()
        jour = self.j3.strftime('%d/%m/%Y')
        self.assertEqual(
            note.body,
            f'Visite technique déplacée du {jour} à 15:00 au {jour} à 10:00.')
        self.assertEqual(note.user_id, self.admin.pk)
        resp = self.api_admin.patch(f'{URL}{visite_id}/',
                                    {'heure_debut': '10:00'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(notes.count(), 1)

    def test_deplacer_le_jour_d_une_visite_sans_heure_laisse_une_note(self):
        """AVIS339 (correction T2) — sans heure (aucun rendez-vous), le JOUR
        seul bouge : UNE note avec les deux jours ; même jour = rien."""
        visite_id = self._planifier(self.j3, heure=None)
        notes = LeadActivity.objects.filter(
            lead=self.lead, body__startswith='Visite technique déplacée')
        resp = self.api_admin.patch(f'{URL}{visite_id}/',
                                    {'date_prevue': self.j5.isoformat()},
                                    format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(
            list(notes.values_list('body', flat=True)),
            [f'Visite technique déplacée du {self.j3:%d/%m/%Y} '
             f'au {self.j5:%d/%m/%Y}.'])
        self.assertEqual(notes.get().user_id, self.admin.pk)
        self.assertEqual(self._rdvs(), [])
        resp = self.api_admin.patch(f'{URL}{visite_id}/',
                                    {'date_prevue': self.j5.isoformat()},
                                    format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(notes.count(), 1)

    def test_annuler_la_visite_annule_le_rendez_vous(self):
        from apps.crm.models import Appointment
        visite_id = self._planifier(self.j3)
        resp = self.api.post(f'{URL}{visite_id}/annuler/',
                             {'motif': 'Le client a reporté.'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._rdvs()[0].statut, Appointment.Statut.ANNULE)

    def test_terminer_la_visite_rend_le_rendez_vous_effectue(self):
        from apps.crm.models import Appointment
        visite_id = self._planifier(timezone.localdate())
        self.remplir(visite_id)
        resp = self.api.post(f'{URL}{visite_id}/terminer/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._rdvs()[0].statut, Appointment.Statut.EFFECTUE)
        self.lead.refresh_from_db()
        self.assertTrue(self.lead.visite_effectuee)

    def test_fiche_lead_deplace_la_visite_au_lieu_d_ecrire_la_date(self):
        visite_id = self._planifier(self.j3)
        url = f'/api/django/crm/leads/{self.lead.id}/'
        resp = self.api_admin.patch(
            url, {'visite_prevue_le': self.j5.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        visite = VisiteTerrain.objects.get(pk=visite_id)
        self.assertEqual(visite.date_prevue, self.j5)
        self.assertEqual(VisiteTerrain.objects.filter(lead=self.lead).count(), 1)
        self.assertEqual(self._rdvs()[0].scheduled_at, self._quand(self.j5, 10))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j5)
        # Date passée : refus qui nomme le champ, rien n'est écrit.
        hier = timezone.localdate() - datetime.timedelta(days=1)
        resp = self.api_admin.patch(
            url, {'visite_prevue_le': hier.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('visite_prevue_le', resp.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j5)

    def _lignes_date_visite(self):
        return LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.MODIFICATION,
            field='visite_prevue_le')

    def test_avis34_fiche_lead_une_seule_ligne_visite_prevue_le(self):
        """AVIS34 — déplacer la date depuis la fiche écrit UNE ligne
        « Visite prévue le » (celle de la visite, D-VIS-2), pas deux."""
        self._planifier(self.j3)
        avant = self._lignes_date_visite().count()
        url = f'/api/django/crm/leads/{self.lead.id}/'
        resp = self.api_admin.patch(
            url, {'visite_prevue_le': self.j5.isoformat()}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._lignes_date_visite().count() - avant, 1)
        # Vider la date : une ligne aussi.
        avant = self._lignes_date_visite().count()
        resp = self.api_admin.patch(url, {'visite_prevue_le': None},
                                    format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._lignes_date_visite().count() - avant, 1)
        # Un autre champ du même PATCH garde sa ligne.
        resp = self.api_admin.patch(
            url, {'visite_prevue_le': self.j5.isoformat(),
                  'ville': 'Settat'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(LeadActivity.objects.filter(
            lead=self.lead, field='ville').count(), 1)

    def test_fiche_lead_vider_la_date_annule_le_rendez_vous(self):
        visite_id = self._planifier(self.j3)
        resp = self.api_admin.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'visite_prevue_le': None}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(VisiteTerrain.objects.get(pk=visite_id).statut,
                         VisiteTerrain.Statut.ANNULEE)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.visite_prevue_le)

    def test_fiche_lead_visite_effectuee_refusee(self):
        resp = self.api_admin.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'visite_effectuee': True}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('visite_effectuee', resp.data)
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.visite_effectuee)

    def test_avis40_derivation_en_echec_pas_de_200_menteur(self):
        """AVIS40 — la date tapée sur la fiche n'a pas pu être dérivée : la
        réponse n'est pas 200 et la transaction du PATCH est annulée."""
        from unittest.mock import patch

        visite_id = self._planifier(self.j3)
        with patch('apps.crm.services.deriver_rdv_de_visite',
                   side_effect=RuntimeError('panne')):
            resp = self.api_admin.patch(
                f'/api/django/crm/leads/{self.lead.id}/',
                {'visite_prevue_le': self.j5.isoformat()}, format='json')
        self.assertNotEqual(resp.status_code, 200, resp.data)
        self.assertIn('date de visite', str(resp.data))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.visite_prevue_le, self.j3)
        self.assertEqual(VisiteTerrain.objects.get(pk=visite_id).date_prevue,
                         self.j3)

    def test_avis40_erreur_sql_rendue_au_point_de_sauvegarde(self):
        """AVIS40 — une erreur SQL dans la dérivation ne casse plus la
        transaction de l'appelant : la requête suivante passe."""
        from unittest.mock import patch

        from django.db import connection

        from apps.visites import services

        visite = VisiteTerrain.objects.get(pk=self._planifier(self.j3))

        def sql_en_echec(*args, **kwargs):
            with connection.cursor() as curseur:
                curseur.execute('SELECT * FROM table_inexistante_avis40')

        with patch('apps.crm.services.deriver_rdv_de_visite',
                   side_effect=sql_en_echec):
            self.assertIsNone(services.synchroniser_rdv(visite, self.admin))
        # Sans point de sauvegarde : TransactionManagementError ici.
        self.assertEqual(VisiteTerrain.objects.filter(pk=visite.pk).count(), 1)

    def test_avis42_derivation_relit_le_statut_sous_verrou(self):
        """AVIS42 — une instance périmée (« brouillon ») d'une visite annulée
        en base : le rendez-vous est ANNULÉ, jamais gardé ni recréé."""
        from apps.crm.models import Appointment
        from apps.crm.visites_rdv import deriver_rdv_de_visite

        visite_id = self._planifier(self.j3)
        perimee = VisiteTerrain.objects.get(pk=visite_id)
        VisiteTerrain.objects.filter(pk=visite_id).update(
            statut=VisiteTerrain.Statut.ANNULEE, date_prevue=None)
        deriver_rdv_de_visite(perimee, self.admin)
        rdvs = self._rdvs()
        self.assertEqual(len(rdvs), 1)
        self.assertEqual(rdvs[0].statut, Appointment.Statut.ANNULE)

    def test_agenda_deplace_la_visite(self):
        visite_id = self._planifier(self.j3)
        rdv = self._rdvs()[0]
        resp = self.api_admin.patch(
            f'/api/django/crm/appointments/{rdv.pk}/',
            {'scheduled_at': self._quand(self.j5, 9).isoformat()},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        visite = VisiteTerrain.objects.get(pk=visite_id)
        self.assertEqual(visite.date_prevue, self.j5)
        self.assertEqual(visite.heure_debut, datetime.time(9, 0))
        self.assertEqual([r.pk for r in self._rdvs()], [rdv.pk])
        self.assertEqual(self._rdvs()[0].scheduled_at, self._quand(self.j5, 9))

    def test_book_appointment_un_seul_rendez_vous_derive(self):
        from apps.crm.visites_rdv import book_appointment
        quand = self._quand(self.j3, 11)
        appt = book_appointment(lead=self.lead, scheduled_at=quand,
                                notes='Portail bleu', user=self.admin)
        self.assertEqual([r.pk for r in self._rdvs()], [appt.pk])
        self.assertEqual(appt.notes, 'Portail bleu')
        self.assertEqual(appt.created_by_id, self.admin.id)
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertEqual(visite.heure_debut, datetime.time(11, 0))

    def test_book_appointment_heure_a_la_minute(self):
        """Tour 8 du L5 visites — un instant avec secondes et microsecondes
        (``timezone.now()``) ne les porte pas sur l'heure de la visite."""
        from apps.crm.visites_rdv import book_appointment
        quand = self._quand(self.j3, 11).replace(
            minute=21, second=16, microsecond=430000)
        book_appointment(lead=self.lead, scheduled_at=quand, user=self.admin)
        visite = VisiteTerrain.objects.get(lead=self.lead)
        self.assertEqual(visite.heure_debut, datetime.time(11, 21))

    def test_un_seul_chemin_ecrit_les_champs_derives(self):
        """Hors tests, seules les fonctions de dérivation écrivent la date et
        « effectuée » du lead (grep statique sur ``apps/``)."""
        import re
        from pathlib import Path

        racine = Path(__file__).resolve().parents[2]
        motif = re.compile(
            r'\.(visite_prevue_le|visite_effectuee)\s*=(?!=)')
        ecrivains = set()
        for fichier in racine.rglob('*.py'):
            rel = fichier.relative_to(racine).as_posix()
            if '/tests' in rel or '/test_' in rel or '/tests_' in rel \
                    or '/migrations/' in rel:
                continue
            for ligne in fichier.read_text(encoding='utf-8').splitlines():
                if motif.search(ligne) and not ligne.lstrip().startswith('#'):
                    ecrivains.add(rel)
        self.assertEqual(ecrivains, {'crm/cadence_visite.py',
                                     'crm/visites_retour_lead.py'})


class RepriseHeureRdvMigrationTests(VisiteTerrainBase):
    """AVIS41 — la migration de données ``0014_avis41_reprise_heure_rdv`` donne
    aux visites sans heure l'heure LOCALE de leur rendez-vous d'agenda actif
    (même lead, même jour), et la durée du gabarit si elle manque."""

    def setUp(self):
        super().setUp()
        import importlib
        import zoneinfo

        from django.apps import apps as registre

        self.tz = zoneinfo.ZoneInfo('Africa/Casablanca')
        self.jour = timezone.localdate() + datetime.timedelta(days=4)
        module = importlib.import_module(
            'apps.visites.migrations.0014_avis41_reprise_heure_rdv')
        self.migrer = lambda: module.reprendre_heure_rdv(registre, None)

    def _visite(self, jour=None, **champs):
        return VisiteTerrain.objects.create(
            company=self.company, lead=self.lead,
            date_prevue=jour or self.jour, **champs)

    def _rdv(self, heure, statut='planifie', jour=None):
        from apps.crm.models import Appointment
        return Appointment.objects.create(
            company=self.company, lead=self.lead, statut=statut, notes='',
            scheduled_at=datetime.datetime.combine(
                jour or self.jour, heure, tzinfo=self.tz))

    def test_heure_locale_et_duree_du_gabarit_reprises(self):
        visite = self._visite(gabarit='ci')
        self._rdv(datetime.time(9, 0))
        self._rdv(datetime.time(14, 0))  # plus tard le même jour : ignoré
        avant = VisiteTerrain.objects.get(pk=visite.pk).updated_at
        self.migrer()
        visite.refresh_from_db()
        # Heure LOCALE (Casablanca), jamais l'heure UTC stockée.
        self.assertEqual(visite.heure_debut, datetime.time(9, 0))
        self.assertEqual(visite.duree_minutes, 120)
        self.assertEqual(visite.updated_at, avant)

    def test_duree_existante_gardee(self):
        visite = self._visite(gabarit='toiture', duree_minutes=45)
        self._rdv(datetime.time(10, 30))
        self.migrer()
        visite.refresh_from_db()
        self.assertEqual(visite.heure_debut, datetime.time(10, 30))
        self.assertEqual(visite.duree_minutes, 45)

    def test_rien_d_ecrase_ni_d_invente(self):
        avec_heure = self._visite(heure_debut=datetime.time(16, 0))
        annulee = self._visite(
            jour=self.jour + datetime.timedelta(days=1),
            statut=VisiteTerrain.Statut.ANNULEE)
        sans_rdv_actif = self._visite(
            jour=self.jour + datetime.timedelta(days=2))
        self._rdv(datetime.time(9, 0))
        self._rdv(datetime.time(9, 0),
                  jour=self.jour + datetime.timedelta(days=1))
        self._rdv(datetime.time(9, 0), statut='annule',
                  jour=self.jour + datetime.timedelta(days=2))
        self.migrer()
        for visite in (avec_heure, annulee, sans_rdv_actif):
            visite.refresh_from_db()
        self.assertEqual(avec_heure.heure_debut, datetime.time(16, 0))
        self.assertIsNone(annulee.heure_debut)
        self.assertIsNone(sans_rdv_actif.heure_debut)
        self.assertEqual(VisiteTerrain.objects.filter(lead=self.lead).count(),
                         3)
