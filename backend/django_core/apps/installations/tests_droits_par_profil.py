"""Droits par profil sur les routes des chantiers, un test par route.

Routes sœurs : le Technicien ne crée d'interventions par aucune route sœur, une pose
n'échoit jamais à une personne absente (installateur par défaut, membre ajouté
à la main, ticket SAV, récurrence), ``mise-en-service`` marque son refus de
rang pour le Directeur, et chaque refus de rôle porte ``droit_manquant``.
Fiche du chantier : chaque point du rejeu des droits à l'écran est tenu par
la route, un profil réel à la fois."""
import datetime
import json
from pathlib import Path

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from authentication.models import Company

from apps.installations import services
from apps.installations.models import (
    Equipe, IndisponibiliteRessource, Installation, Intervention,
    RecurrenceIntervention,
)
from apps.crm.models import Client, Lead
from apps.roles.models import Role
from apps.sav.models import Ticket
from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS

User = get_user_model()
BASE = '/api/django/installations'
ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


def _api(user):
    api = APIClient()
    api.force_authenticate(user)
    return api


class RoutesSoeursParProfilTests(TestCase):
    JOUR = datetime.date.today() + datetime.timedelta(days=12)
    LIBRE = datetime.date.today() + datetime.timedelta(days=25)

    def setUp(self):
        self.company = Company.objects.create(nom='Tour 3', slug='co-tour3')
        self.resp = User.objects.create_user(
            username='resp-t3', password='x', company=self.company,
            role_legacy='responsable')
        self.directeur = User.objects.create_user(
            username='dir-t3', password='x', company=self.company,
            role_legacy='admin')
        self.tech = User.objects.create_user(
            username='tech-t3', password='x', company=self.company,
            first_name='Hamza', last_name='Ouazzani',
            role=Role.objects.create(
                company=self.company, nom='Technicien',
                permissions=list(TECHNICIEN_PERMISSIONS)))
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-T3',
            technicien_responsable=self.tech, created_by=self.resp)

    def _absent(self, personne):
        IndisponibiliteRessource.objects.create(
            company=self.company, technicien=personne, type_indispo='conge',
            date_debut=self.JOUR, date_fin=self.JOUR, created_by=self.resp)

    def _refus_de_role(self, r):
        self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
        self.assertEqual(r.data.get('code'), 'droit_manquant', r.data)

    def _ticket(self):
        Client = django_apps.get_model('crm', 'Client')
        Ticket = django_apps.get_model('sav', 'Ticket')
        client = Client.objects.create(company=self.company, nom='Tazi')
        return Ticket.objects.create(
            company=self.company, reference='SAV-T3', client=client,
            installation=self.inst, technicien_responsable=self.tech,
            date_tournee=self.JOUR)

    # ── 1. Trois routes sœurs fermées au Technicien ─────────────────────────

    def test_1_recurrence_refusee_au_technicien(self):
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'regle': 'mensuelle', 'intervalle': 1,
                 'prochaine_echeance': self.LIBRE.isoformat()}
        url = f'{BASE}/recurrences-intervention/'
        self._refus_de_role(_api(self.tech).post(url, corps, format='json'))
        self.assertFalse(RecurrenceIntervention.objects.exists())
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_1_chaine_standard_refusee_au_technicien(self):
        url = f'{BASE}/chantiers/{self.inst.id}/creer-interventions-standard/'
        self._refus_de_role(_api(self.tech).post(url, {}, format='json'))
        self.assertFalse(Intervention.objects.exists())
        self.assertNotEqual(
            _api(self.resp).post(url, {}, format='json').status_code, 403)

    def test_1_pose_par_un_ticket_sav_refusee_au_technicien(self):
        ticket = self._ticket()
        url = f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/'
        self._refus_de_role(_api(self.tech).post(
            url, {'type_intervention': 'pose'}, format='json'))
        self.assertFalse(Intervention.objects.exists())
        # Un dépannage reste le geste du technicien.
        r = _api(self.tech).post(url, {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    # ── 2. L'installateur donné par défaut est jugé ─────────────────────────

    def test_2_pose_sans_personne_installateur_absent_refusee(self):
        self._absent(self.tech)
        corps = {'installation': self.inst.id, 'type_intervention': 'pose',
                 'date_prevue': self.JOUR.isoformat()}
        r = _api(self.resp).post(f'{BASE}/interventions/', corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Hamza Ouazzani en congé', str(r.data['date_prevue'][0]))
        self.assertFalse(Intervention.objects.exists())  # création atomique
        self.assertEqual(r.data.get('passe_outre'), None)
        r = _api(self.directeur).post(
            f'{BASE}/interventions/', corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 201, r.data)
        corps['date_prevue'] = self.LIBRE.isoformat()
        r = _api(self.resp).post(f'{BASE}/interventions/', corps, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    # ── 4. Poses nées d'un ticket ou d'une récurrence ───────────────────────

    def test_4_pose_d_un_ticket_sur_un_technicien_absent_refusee(self):
        self._absent(self.tech)
        ticket = self._ticket()
        r = _api(self.resp).post(
            f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/',
            {'type_intervention': 'pose'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertFalse(Intervention.objects.exists())

    def _chantier_sans_acompte(self):
        """Un chantier dont le devis attend son acompte, réglage allumé."""
        from apps.installations.tests_yserv1_gate_acompte import (
            make_chantier_avec_devis)
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(self.company)
        profil.exiger_acompte_avant_planification = True
        profil.save(update_fields=['exiger_acompte_avant_planification'])
        inst, _devis, _client = make_chantier_avec_devis(self.company, self.resp)
        self.assertTrue(services.verifier_gate_acompte_planification(inst))
        return inst

    def test_4_pose_d_un_ticket_avant_l_acompte_refusee(self):
        """Échoue sans la garde : le chantier a un devis sans acompte payé.
        Le Directeur reçoit le refus marqué et passe avec l'en-tête."""
        self.inst = self._chantier_sans_acompte()
        ticket = self._ticket()
        url = f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/'
        corps = {'type_intervention': 'pose'}
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        self.assertNotIn('passe_outre', r.data)
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertFalse(Intervention.objects.filter(
            installation=self.inst).exists())
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 201, r.data)

    def test_t4_premiere_date_par_confirmer_rdv_et_agenda_gardee(self):
        inst = self._chantier_sans_acompte()
        pose = Intervention.objects.create(
            company=self.company, installation=inst,
            type_intervention='pose', created_by=self.resp)
        api = _api(self.resp)
        r = api.post(f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
                     {'date_prevue': self.LIBRE.isoformat()}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        with self.assertRaises(Exception) as ctx:
            services.replanifier(pose, self.LIBRE.isoformat(), 'Agenda',
                                 self.resp)
        self.assertIn('acompte', str(ctx.exception.detail))
        pose.refresh_from_db()
        self.assertIsNone(pose.date_prevue)

    def test_t4_recurrence_avant_l_acompte_pose_creee_sans_date(self):
        inst = self._chantier_sans_acompte()
        RecurrenceIntervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            regle='mensuelle', intervalle=1, prochaine_echeance=self.JOUR)
        crees = services.generer_interventions_recurrentes(
            self.company, aujourd_hui=self.JOUR)
        self.assertEqual(len(crees), 1)
        self.assertIsNone(crees[0].date_prevue)
        self.assertTrue(crees[0].activites.filter(
            body__contains='sans date').exists())

    # ── Tour 4 : équipes au bureau, suppression d'une intervention signée ───

    def test_t4_equipes_ecrites_par_le_bureau_seul(self):
        equipe = Equipe.objects.create(company=self.company, nom='Équipe A')
        tech, url = _api(self.tech), f'{BASE}/equipes/'
        self._refus_de_role(tech.post(
            url, {'nom': 'À moi', 'chef': self.tech.id}, format='json'))
        self._refus_de_role(tech.patch(
            f'{url}{equipe.id}/', {'chef': self.tech.id}, format='json'))
        self._refus_de_role(tech.delete(f'{url}{equipe.id}/'))
        equipe.refresh_from_db()
        self.assertIsNone(equipe.chef_id)
        self.assertEqual(Equipe.objects.count(), 1)
        self.assertEqual(tech.get(url).status_code, 200)
        r = _api(self.resp).post(url, {'nom': 'Équipe B'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_suppression_d_une_intervention_reservee_au_directeur(self):
        """Hors liste (règle du 03/12) — par la route, profil par profil."""
        from apps.installations.models import InstallationActivity
        for user in (self.tech, self.resp):
            iv = Intervention.objects.create(
                company=self.company, installation=self.inst, technicien=self.tech,
                type_intervention='controle', created_by=self.resp)
            r = _api(user).delete(f'{BASE}/interventions/{iv.id}/')
            self._refus_de_role(r)
            self.assertIn('Directeur', str(r.data['detail']))
            self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        r = _api(self.directeur).delete(f'{BASE}/interventions/{iv.id}/')
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Intervention.objects.filter(pk=iv.pk).exists())
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst, body__startswith='Intervention supprimée').exists())

    def test_t4_intervention_signee_supprimee_par_le_directeur_motive(self):
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp,
            signature_client='data:image/png;base64,AAAA')
        url = f'{BASE}/interventions/{iv.id}/'
        # Supprimer est le geste du Directeur : tout autre profil lit 403.
        self._refus_de_role(_api(self.resp).delete(url, **ENTETE))
        self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        dir_api = _api(self.directeur)
        r = dir_api.delete(url)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        r = dir_api.delete(url, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['motif_requis'], 'motif_passe_outre')
        self.assertTrue(Intervention.objects.filter(pk=iv.pk).exists())
        r = dir_api.delete(url, {'motif_passe_outre': 'Doublon de saisie'},
                           format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Intervention.objects.filter(pk=iv.pk).exists())

    def test_4_recurrence_technicien_absent_pose_creee_sans_lui(self):
        self._absent(self.tech)
        RecurrenceIntervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien_defaut=self.tech,
            regle='mensuelle', intervalle=1, prochaine_echeance=self.JOUR)
        crees = services.generer_interventions_recurrentes(
            self.company, aujourd_hui=self.JOUR)
        self.assertEqual(len(crees), 1)
        self.assertIsNone(crees[0].technicien_id)
        self.assertTrue(crees[0].activites.filter(
            body__contains='sans technicien').exists())

    # ── 5. Membre ajouté à la main, équipe nommée, pose déplacée ────────────

    def test_5_membre_a_la_main_absent_juge_au_deplacement(self):
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Karim')
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.resp,
            equipe_ref=equipe, date_prevue=self.LIBRE)
        pose.equipe.add(self.tech)
        self._absent(self.tech)
        r = _api(self.resp).patch(
            f'{BASE}/interventions/{pose.id}/',
            {'date_prevue': self.JOUR.isoformat()}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Hamza Ouazzani', str(r.data['date_prevue'][0]))
        pose.refresh_from_db()
        self.assertEqual(pose.date_prevue, self.LIBRE)

    # ── 6. « mise-en-service » : refus de rang marqué pour le Directeur ─────

    def test_6_mise_en_service_refus_de_rang_marque_pour_le_directeur(self):
        Installation.objects.filter(pk=self.inst.pk).update(statut='planifie')
        url = f'{BASE}/chantiers/{self.inst.id}/mise-en-service/'
        r = _api(self.resp).post(url, {}, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('un pas à la fois', str(r.data['raisons'][0]))
        r = _api(self.directeur).post(url, {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('un pas à la fois', str(r.data['statut'][0]))
        r = _api(self.directeur).post(url, {}, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['motif_requis'], 'motif_passe_outre')
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'planifie')

    # ── 7. Chaque refus de rôle porte le code ───────────────────────────────

    def test_7_refus_de_role_avec_le_code(self):
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp)
        tech = _api(self.tech)
        self._refus_de_role(tech.get(
            f'{BASE}/interventions/{pose.id}/lien-rapport/'))
        self._refus_de_role(tech.post(
            f'{BASE}/interventions/{pose.id}/couper-lien-rapport/'))
        self._refus_de_role(tech.delete(f'{BASE}/chantiers/{self.inst.id}/'))
        self._refus_de_role(tech.post(
            f'{BASE}/chantiers/{self.inst.id}/commander-besoin/', {},
            format='json'))
        self.assertTrue(Installation.objects.filter(pk=self.inst.pk).exists())

    # ── Contre-vérification à l'écran (verdicts-4) ──────────────────────────

    def test_cv_recurrence_ni_modifiee_ni_supprimee_par_cette_route(self):
        """La route n'a ni PATCH ni PUT ni DELETE, pour personne (405)."""
        rec = RecurrenceIntervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', regle='mensuelle', intervalle=1,
            prochaine_echeance=self.LIBRE)
        url = f'{BASE}/recurrences-intervention/{rec.id}/'
        for client in (_api(self.tech), _api(self.resp)):
            for methode in ('patch', 'put', 'delete'):
                with self.subTest(methode=methode):
                    r = getattr(client, methode)(url, {'intervalle': 2},
                                                 format='json')
                    self.assertEqual(r.status_code, 405, r.data)
        self._refus_de_role(_api(self.tech).post(url + 'desactiver/'))
        rec.refresh_from_db()
        self.assertEqual((rec.intervalle, rec.actif), (1, True))

    def test_cv_le_technicien_commence_et_termine_son_intervention(self):
        """C4-3 — le serveur ne sert AUCUNE liste de transitions (l'écran la
        construit seul) et accepte du Technicien, sur son intervention, chaque
        statut du terrain ; seule « Validée » lui est refusée."""
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=self.tech,
            type_intervention='controle', created_by=self.resp,
            date_prevue=datetime.date.today())
        api, url = _api(self.tech), f'{BASE}/interventions/{iv.id}/'
        self.assertNotIn('transitions', api.get(url).data)
        for statut in ('prete', 'en_route', 'sur_site', 'terminee'):
            with self.subTest(statut=statut):
                r = api.patch(url, {'statut': statut}, format='json')
                # Jamais un refus de rôle ; une condition de travail (409) peut
                # encore arrêter « Terminée ».
                self.assertNotEqual(r.status_code, 403, r.data)
        r = api.patch(url, {'statut': 'sur_site'}, format='json')
        self.assertIn(r.status_code, (200, 409), r.data)
        self._refus_de_role(api.patch(url, {'statut': 'validee'}, format='json'))

    # ── Tour 5 ──────────────────────────────────────────────────────────────

    def _journal(self):
        from apps.audit.models import AuditLog
        return ' | '.join(AuditLog.objects.filter(
            company=self.company).values_list('detail', flat=True))

    def _pose_sans_date(self, inst, **champs):
        return Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            created_by=self.resp, **champs)

    def test_t5_1_le_responsable_lit_quoi_faire(self):
        """Ticket SAV, ``confirmer-rdv`` : le refus d'acompte dit la sortie."""
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        self.inst = inst
        ticket = self._ticket()
        api = _api(self.resp)
        for r in (
                api.post(f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
                         {'date_prevue': self.LIBRE.isoformat()}, format='json'),
                api.post(f'/api/django/sav/tickets/{ticket.id}/planifier-intervention/',
                         {'type_intervention': 'pose'}, format='json')):
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], 'droit_manquant')
            self.assertIn("Encaissez l'acompte, ou demandez au Directeur",
                          str(r.data['date_prevue'][0]))
        # Au Directeur la phrase reste celle de l'équipe, marquée.
        r = _api(self.directeur).post(
            f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
            {'date_prevue': self.LIBRE.isoformat()}, format='json')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertNotIn('demandez au Directeur', str(r.data['date_prevue'][0]))

    def test_t5_2_motif_du_directeur_au_journal(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        r = _api(self.directeur).post(
            f'{BASE}/interventions/{pose.id}/confirmer-rdv/',
            {'date_prevue': self.LIBRE.isoformat(),
             'motif_passe_outre': 'Client connu, virement annoncé'},
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("avant l'encaissement de l'acompte — motif : "
                      "Client connu, virement annoncé", self._journal())

    def test_t5_3_acompte_et_absence_dits_ensemble_puis_nommes(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst, technicien=self.tech)
        self._absent(self.tech)
        url = f'{BASE}/interventions/{pose.id}/confirmer-rdv/'
        corps = {'date_prevue': self.JOUR.isoformat(),
                 'motif_passe_outre': 'Seul jour possible'}
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(len(r.data['date_prevue']), 2, r.data)
        self.assertIn('acompte', str(r.data['date_prevue'][0]))
        self.assertIn('Hamza Ouazzani', str(r.data['date_prevue'][1]))
        self.assertIn('acompte', r.data['passe_outre_effet'])
        self.assertIn('absence', r.data['passe_outre_effet'])
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        journal = self._journal()
        self.assertIn("avant l'encaissement de l'acompte", journal)
        self.assertIn('malgré une absence déclarée', journal)
        self.assertEqual(journal.count('motif : Seul jour possible'), 2)

    def test_t5_6_agenda_par_sa_route(self):
        inst = self._chantier_sans_acompte()
        pose = self._pose_sans_date(inst)
        url = '/api/django/reporting/calendar/reschedule/'
        corps = {'type': 'intervention', 'id': pose.id,
                 'date': self.LIBRE.isoformat()}
        r = _api(self.resp).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("Encaissez l'acompte", str(r.data['date_prevue'][0]))
        pose.refresh_from_db()
        self.assertIsNone(pose.date_prevue)
        r = _api(self.directeur).post(
            url, dict(corps, motif_passe_outre='Accord du client'),
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        pose.refresh_from_db()
        self.assertEqual(pose.date_prevue, self.LIBRE)
        self.assertIn('motif : Accord du client', self._journal())

    def _commercial(self):
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        from apps.installations.permissions import lit_seulement_l_etat
        user = User.objects.create_user(
            username='com-t5', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Commercial',
                permissions=list(COMMERCIAL_PERMISSIONS)))
        self.assertTrue(lit_seulement_l_etat(user))
        return user

    def test_t5_4_refus_de_role_avec_le_code(self):
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp)
        tech, com = _api(self.tech), _api(self._commercial())
        # commander les manques : le Technicien n'a pas « achats_commander ».
        self._refus_de_role(tech.post(
            f'{BASE}/interventions/{iv.id}/commander-manques/', {}, format='json'))
        # note — (a) intervention HORS de sa portée : 404, on ne révèle pas
        # qu'elle existe ; (b) DANS sa portée (celle d'un collègue qu'il
        # encadre) mais dont il n'est ni technicien ni membre : 403 codé.
        r = tech.post(f'{BASE}/interventions/{iv.id}/noter/', {'body': 'x'},
                      format='json')
        self.assertEqual(r.status_code, 404, r.data)
        encadre = User.objects.create_user(
            username='encadre-t5', password='x', company=self.company,
            supervisor=self.tech, role=self.tech.role)
        vue = Intervention.objects.create(
            company=self.company, installation=self.inst, technicien=encadre,
            type_intervention='controle', created_by=self.resp)
        r = tech.post(f'{BASE}/interventions/{vue.id}/noter/', {'body': 'x'},
                      format='json')
        self._refus_de_role(r)
        self.assertIn('seule son équipe y écrit une note', str(r.data['detail']))
        self.assertFalse(vue.activites.exists())
        # configuration des étapes : réservée au Directeur.
        self._refus_de_role(tech.post(
            f'{BASE}/etapes-chantier/', {'nom': 'X'}, format='json'))
        # lecteur de l'état : la fiche détaillée et les photos du client.
        self._refus_de_role(com.get(f'{BASE}/chantiers/{self.inst.id}/historique/'))
        self._refus_de_role(com.get(f'{BASE}/chantiers/{self.inst.id}/photos-client/'))
        self._refus_de_role(com.get(f'{BASE}/interventions/{iv.id}/photos-client/'))

    def test_t5_5_annuler_une_intervention_terminee(self):
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='controle', created_by=self.resp,
            statut='terminee')
        url = f'{BASE}/interventions/{iv.id}/annuler/'
        corps = {'motif': 'Saisie sur le mauvais chantier'}
        r = _api(self.resp).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('Demandez au Directeur', str(r.data['detail']))
        r = _api(self.directeur).post(url, corps, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        iv.refresh_from_db()
        self.assertFalse(iv.annulee)
        r = _api(self.directeur).post(url, corps, format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        iv.refresh_from_db()
        self.assertTrue(iv.annulee)
        self.assertIn("Annulation d'une intervention terminée", self._journal())
        self.assertIn('motif : Saisie sur le mauvais chantier', self._journal())


BASE_CHANTIERS = '/api/django/installations/chantiers/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_pret_a_poser.json').read_text(encoding='utf-8'))
#: Les profils qui lisent la fiche complète (le Commercial lit la forme « état »).
PROFILS = ('Directeur', 'Responsable', 'Technicien', 'Admin Ventes')


class DroitsDeLaFicheParProfilTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rejeu-t7', nom='Rejeu T7')
        call_command('init_roles', verbosity=0)
        self.comptes = {nom: self._compte(nom) for nom in PROFILS}
        self.lead = Lead.objects.create(company=self.company, nom='Opposée')
        self.client_fiche = Client.objects.create(
            company=self.company, nom='Opposée', telephone='0612345678')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-T7', client=self.client_fiche,
            lead=self.lead, created_by=self.comptes['Directeur'],
            technicien_responsable=self.comptes['Technicien'])

    def _compte(self, nom):
        return User.objects.create_user(
            username=f't7-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def _fiche(self, nom, suite=''):
        api = APIClient()
        api.force_authenticate(self.comptes[nom])
        r = api.get(f'{BASE_CHANTIERS}{self.inst.pk}/{suite}')
        self.assertEqual(r.status_code, 200, (nom, r.data))
        return r.data

    # ── P47-05 — un refus de droit n'est pas une liste vide ───────────────
    def test_sans_ticket_zero_pour_tous(self):
        for nom in PROFILS:
            self.assertEqual(self._fiche(nom)['tickets_sav'],
                             CONTRAT['exemple_vide']['tickets_sav'], nom)

    def test_ticket_compte_pour_tous_et_refus_dit(self):
        """Mutant : servir ``nombre`` = ``visibles`` ⇒ échec."""
        Ticket.objects.create(
            company=self.company, reference='SAV-T7-SECRET', client=self.client_fiche,
            installation=self.inst, type=Ticket.Type.CORRECTIF,
            description='Texte secret', created_by=self.comptes['Directeur'])
        servi = {nom: self._fiche(nom)['tickets_sav'] for nom in PROFILS}
        self.assertEqual(servi['Admin Ventes'], {
            'nombre': 1, 'visibles': 0, 'code': 'droit_manquant',
            'motif': '1 ticket — réservé au SAV'})
        self.assertEqual(
            servi['Technicien'],
            CONTRAT['exemple_technicien_sans_ventes']['tickets_sav'])
        self.assertEqual(servi['Directeur'], CONTRAT['exemple']['tickets_sav'])
        self.assertNotIn('SECRET', json.dumps(servi).upper())

    # ── P46-01 — l'opposition au contact, servie à tous les profils ───────
    def test_opposition_au_contact_servie_a_tous(self):
        """Mutant : lire l'opposition derrière un droit du CRM ⇒ échec."""
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        for nom in PROFILS:
            site = self._fiche(nom)['client_site']
            self.assertEqual((site['peut_appeler'], site['motif']), (True, None), nom)
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        for nom in PROFILS:
            site = self._fiche(nom)['client_site']
            self.assertEqual((site['peut_appeler'], site['motif']),
                             (False, MOTIF_CONTACT_REFUSE), nom)
        self.assertIsNone(self._fiche('Technicien')['client_site']['telephone'])

    # ── « Planifié » dit une seule fois au fil ────────────────────────────
    def test_passage_a_planifie_une_seule_ligne_au_fil(self):
        """Le vrai geste (``changer-statut``) écrit deux lignes au journal, le
        fil en sert une. Mutant : ne plus fondre la note ⇒ échec."""
        from apps.installations.activity import PASSAGE_A_PLANIFIE, log_note
        from apps.installations.services import changer_statut_chantier
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.MATERIEL_COMMANDE)
        self.inst.refresh_from_db()
        changer_statut_chantier(
            self.inst, Installation.Statut.PLANIFIE, self.comptes['Directeur'],
            verifier_gates=False)
        lignes = [e for e in self._fiche('Directeur', 'fil/')['entrees']
                  if 'Planifié' in e['titre']]
        self.assertEqual([(e['genre'], e['detail']) for e in lignes],
                         [('statut', 'Date de pose à fixer')])
        # Une note seule, sans changement de statut du même geste, reste.
        self.inst.activites.filter(field='statut').delete()
        log_note(self.inst, self.comptes['Directeur'], f'{PASSAGE_A_PLANIFIE}seule')
        self.assertIn(f'{PASSAGE_A_PLANIFIE}seule', [
            e['titre'] for e in self._fiche('Directeur', 'fil/')['entrees']])

    def test_sans_numero_pas_d_appel_et_pas_de_motif(self):
        Client.objects.filter(pk=self.client_fiche.pk).update(telephone=None)
        site = self._fiche('Directeur')['client_site']
        self.assertEqual((site['telephone'], site['peut_appeler'], site['motif']),
                         (None, False, None))
