"""ACRM50 — lien WhatsApp vers le client d'un chantier, derrière la garde de
contact : ``GET chantiers/{id}/lien-whatsapp/?message=`` et la clé ``wa_url``
de ``GET interventions/{id}/lien-rapport/`` (module ``whatsapp_client.py``).

Client opposé (``ne_plus_contacter``) ⇒ 409 et aucun lien ; chantier d'une
autre société ⇒ 404 ; technicien sans droit de gestion ⇒ 403 ; message vide ⇒
lien sans texte ; numéro exploitable ⇒ ``wa.me/<e164>`` ; aucun numéro ⇒ aucun
lien, motif en clair (409).

Nouveau fichier car : module neuf ``whatsapp_client.py`` sans test serveur.

Run :
    python manage.py test apps.installations.tests_lien_whatsapp -v2
"""
import itertools
from datetime import date, time, timedelta
from decimal import Decimal
from urllib.parse import quote, unquote

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.crm.selectors import MOTIF_CONTACT_REFUSE
from apps.installations.models import Installation, Intervention, Reserve
from apps.installations.services import create_installation_from_devis
from apps.installations.whatsapp_client import LONGUEUR_MAX_MESSAGE, MOTIF_SANS_NUMERO
from apps.roles.models import Role
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
INTERVENTIONS = '/api/django/installations/interventions/'


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    company = Company.objects.create(slug=f'acrm50-wa-{n}', nom=f'ACRM50 WA {n}')
    call_command('init_roles', verbosity=0)  # rôles semés par société existante
    return company


class LienWhatsappTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.directeur = self._user(self.company, 'Directeur')
        self.technicien = self._user(self.company, 'Technicien')
        self.inst, self.lead = self._chantier(self.company, self.directeur)

    def _user(self, company, role):
        n = next(_seq)
        return User.objects.create_user(
            username=f'acrm50-wa-{role.lower()}-{n}', password='x',
            company=company, role=Role.objects.get(company=company, nom=role))

    def _chantier(self, company, auteur, telephone=None):
        n = next(_seq)
        client = Client.objects.create(
            company=company, nom='Alaoui', prenom='Nadia',
            email=f'acrm50-wa-{n}@example.invalid')
        lead = Lead.objects.create(company=company, nom='Alaoui', prenom='Nadia')
        devis = Devis.objects.create(
            company=company, reference=f'DEV-WA-{n}', client=client, lead=lead,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'), created_by=auteur)
        inst, _ = create_installation_from_devis(devis, auteur, company)
        Installation.objects.filter(pk=inst.pk).update(contact_site_telephone=telephone)
        inst.refresh_from_db()
        return inst, lead

    def _lien(self, user, inst, message=None):
        url = f'{BASE}{inst.pk}/lien-whatsapp/'
        if message is not None:
            url += f'?message={quote(message)}'
        return _auth(user).get(url)

    def _opposer(self):
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)

    # ── chantiers/{id}/lien-whatsapp/ ───────────────────────────────────────
    def _telephone_de_la_fiche(self, inst):
        """Le numéro que la fiche du chantier affiche au bureau."""
        r = _auth(self.directeur).get(f'{BASE}{inst.pk}/')
        self.assertEqual(r.status_code, 200, r.content)
        return (r.json()['client_site'] or {}).get('telephone')

    def test_numero_du_client_le_meme_que_la_fiche(self):
        """« Demander l'acompte » (Omar Tazi) ouvrait WhatsApp sans
        destinataire alors que la fiche affichait le numéro du client. Échoue
        sans la correction : seul ``contact_site_telephone`` était lu, le lien
        servi était ``https://wa.me/?text=…``."""
        Client.objects.filter(pk=self.inst.client_id).update(telephone='0661234567')
        r = self._lien(self.directeur, self.inst, 'Bonjour')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {'wa_url': 'https://wa.me/212661234567?text=Bonjour'})
        self.assertEqual(self._telephone_de_la_fiche(self.inst), '0661234567')

    def test_numero_sur_le_lead_seulement_whatsapp_puis_telephone(self):
        """Ni contact de site ni téléphone du client : le numéro du lead sert,
        au lien comme à la fiche. Échoue sans la correction : lien sans
        destinataire, fiche sans numéro."""
        for attendu, champs in (('0662000001', {}), ('0663000002', {'whatsapp': '0663000002'})):
            Lead.objects.filter(pk=self.lead.pk).update(telephone='0662000001', **champs)
            r = self._lien(self.directeur, self.inst, 'Bonjour')
            self.assertEqual(r.status_code, 200, r.content)
            self.assertEqual(r.json()['wa_url'],
                             f'https://wa.me/212{attendu[1:]}?text=Bonjour')
            self.assertEqual(self._telephone_de_la_fiche(self.inst), attendu)

    def test_aucun_numero_aucun_lien_et_le_motif(self):
        """Échoue sans la correction : 200 avec ``https://wa.me/?text=…``."""
        r = self._lien(self.directeur, self.inst, 'Bonjour, la pose est lundi')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertNotIn('wa_url', r.json())
        self.assertNotIn('wa.me', r.content.decode())
        self.assertIn(MOTIF_SANS_NUMERO, str(r.json()))
        self.assertIsNone(self._telephone_de_la_fiche(self.inst))

    def test_message_vide_ou_absent_rend_un_lien_sans_texte(self):
        inst, _ = self._chantier(self.company, self.directeur, telephone='0612345678')
        for message in ('', None):
            r = self._lien(self.directeur, inst, message)
            self.assertEqual(r.status_code, 200, (message, r.content))
            self.assertEqual(r.json(), {'wa_url': 'https://wa.me/212612345678?text='}, message)

    def test_numero_du_contact_site_mene_au_destinataire_e164(self):
        inst, _ = self._chantier(self.company, self.directeur, telephone='0612345678')
        r = self._lien(self.directeur, inst, 'Salut')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {'wa_url': 'https://wa.me/212612345678?text=Salut'})

    def test_message_trop_long_tronque(self):
        inst, _ = self._chantier(self.company, self.directeur, telephone='0612345678')
        r = self._lien(self.directeur, inst, 'a' * (LONGUEUR_MAX_MESSAGE + 50))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['wa_url'],
                         'https://wa.me/212612345678?text=' + 'a' * LONGUEUR_MAX_MESSAGE)

    def test_client_oppose_409_et_aucun_lien(self):
        """Même avec un numéro sur la fiche : le motif du refus, aucun lien."""
        Client.objects.filter(pk=self.inst.client_id).update(telephone='0661234567')
        self._opposer()
        r = self._lien(self.directeur, self.inst, 'Bonjour')
        self.assertEqual(r.status_code, 409, r.content)
        corps = r.json()
        self.assertNotIn('wa_url', corps)
        self.assertIn(MOTIF_CONTACT_REFUSE, str(corps))

    def test_chantier_d_une_autre_societe_404(self):
        autre = _company()
        auteur = self._user(autre, 'Directeur')
        etranger, _ = self._chantier(autre, auteur, telephone='0612345678')
        r = self._lien(self.directeur, etranger, 'Bonjour')
        self.assertEqual(r.status_code, 404, r.content)
        self.assertNotIn('wa_url', r.json())

    def test_technicien_sans_droit_de_contact_403(self):
        r = self._lien(self.technicien, self.inst, 'Bonjour')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertNotIn('wa_url', r.json())

    # ── interventions/{id}/lien-rapport/ ────────────────────────────────────
    def _intervention(self, **champs):
        return Intervention.objects.create(**{**dict(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=date.today() + timedelta(days=2),
            fenetre_debut=time(9, 0), fenetre_fin=time(12, 0)), **champs})

    def _terminee(self):
        """P48-02 — seul un compte rendu que la page publique ouvre a un lien."""
        return self._intervention(statut=Intervention.Statut.TERMINEE)

    def test_lien_rapport_rend_wa_url_vers_la_page_du_rapport(self):
        Installation.objects.filter(pk=self.inst.pk).update(
            contact_site_telephone='0612345678')
        iv = self._terminee()
        r = _auth(self.directeur).get(f'{INTERVENTIONS}{iv.pk}/lien-rapport/')
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        iv.refresh_from_db()
        self.assertEqual(corps['token'], iv.lien_rapport_token)
        self.assertEqual(corps['path'], f'/intervention-rapport/{iv.lien_rapport_token}')
        self.assertTrue(corps['url'].endswith(corps['path']), corps)
        attendu = 'Bonjour, voici le compte rendu de notre intervention : ' + corps['url']
        self.assertEqual(corps['wa_url'], f'https://wa.me/212612345678?text={quote(attendu)}')

    def test_lien_rapport_sans_numero_garde_la_page_sans_lien_whatsapp(self):
        """Sans numéro, l'adresse du compte rendu reste à copier : ``wa_url``
        nul et motif. Échoue sans la correction : lien sans destinataire."""
        iv = self._terminee()
        r = _auth(self.directeur).get(f'{INTERVENTIONS}{iv.pk}/lien-rapport/')
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertTrue(corps['url'].endswith(corps['path']), corps)
        self.assertIsNone(corps['wa_url'])
        self.assertEqual(corps['motif'], MOTIF_SANS_NUMERO)

    # ── ACHT1906 / D-CHL5-15 — le technicien note, le lien reste au bureau ──
    def test_technicien_de_l_intervention_ecrit_une_note(self):
        iv = self._intervention()
        r = _auth(self.technicien).post(
            f'{INTERVENTIONS}{iv.pk}/noter/', {'body': 'Tuile fêlée côté nord.'},
            format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()['body'], 'Tuile fêlée côté nord.')

    def test_technicien_d_un_autre_chantier_ne_note_pas_cette_intervention(self):
        """Critique du lot 3 : seul le technicien de l'intervention (ou son
        équipe) y écrit ; un autre technicien de la société est refusé."""
        from apps.installations.models import InterventionActivity
        iv = self._intervention()
        autre = self._user(self.company, 'Technicien')
        avant = InterventionActivity.objects.filter(intervention=iv).count()
        r = _auth(autre).post(
            f'{INTERVENTIONS}{iv.pk}/noter/', {'body': 'Note hors équipe.'}, format='json')
        self.assertIn(r.status_code, (403, 404), r.content)
        self.assertEqual(InterventionActivity.objects.filter(intervention=iv).count(), avant)

    def test_lien_rapport_refuse_au_technicien_403_en_clair(self):
        from apps.installations.views.intervention_liens import (
            MESSAGE_LIEN_RAPPORT_AU_BUREAU)
        Installation.objects.filter(pk=self.inst.pk).update(
            contact_site_telephone='0612345678')
        iv = self._intervention()
        r = _auth(self.technicien).get(f'{INTERVENTIONS}{iv.pk}/lien-rapport/')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(r.json()['detail'], MESSAGE_LIEN_RAPPORT_AU_BUREAU)
        self.assertNotIn('wa_url', r.json())
        self.assertNotIn('token', r.json())

    def test_couper_le_lien_rapport_refuse_au_technicien_403(self):
        iv = self._intervention()
        iv.ensure_lien_rapport_token()
        iv.refresh_from_db()
        jeton = iv.lien_rapport_token
        r = _auth(self.technicien).post(f'{INTERVENTIONS}{iv.pk}/couper-lien-rapport/')
        self.assertEqual(r.status_code, 403, r.content)
        iv.refresh_from_db()
        self.assertEqual(iv.lien_rapport_token, jeton)  # rien de coupé

    # ── Rejeu P4 n° 1 / D-CHL5-19 — le technicien coche et relève, il ne
    #    modifie, ne valide, n'annule ni ne supprime une intervention ──────
    def _refus_bureau(self, reponse, geste):
        """ACHT1979 — le refus nomme le geste essayé."""
        from apps.installations.droits_intervention import GESTES_AU_BUREAU
        self.assertEqual(reponse.status_code, 403, reponse.content)
        self.assertEqual(reponse.json()['detail'], GESTES_AU_BUREAU[geste])

    def test_technicien_ne_valide_pas_une_intervention_403(self):
        iv = self._intervention()
        avant = iv.statut
        self._refus_bureau(_auth(self.technicien).patch(
            f'{INTERVENTIONS}{iv.pk}/', {'statut': 'validee'}, format='json'), 'valider')
        iv.refresh_from_db()
        self.assertEqual(iv.statut, avant)

    def test_technicien_ne_modifie_pas_une_intervention_403(self):
        iv = self._intervention()
        avant = iv.date_prevue
        self._refus_bureau(_auth(self.technicien).patch(
            f'{INTERVENTIONS}{iv.pk}/',
            {'statut': 'en_route', 'date_prevue': '2031-01-15'}, format='json'), 'redater')
        iv.refresh_from_db()
        self.assertEqual(iv.date_prevue, avant)

    def test_technicien_n_annule_pas_une_intervention_403(self):
        iv = self._intervention()
        self._refus_bureau(_auth(self.technicien).post(
            f'{INTERVENTIONS}{iv.pk}/annuler/', {'motif': 'Erreur'}, format='json'), 'annuler')
        iv.refresh_from_db()
        self.assertFalse(iv.annulee)

    def test_technicien_ne_supprime_pas_une_intervention_403(self):
        iv = self._intervention()
        self._refus_bureau(_auth(self.technicien).delete(f'{INTERVENTIONS}{iv.pk}/'), 'supprimer')
        self.assertTrue(type(iv).objects.filter(pk=iv.pk).exists())

    # ── ACHT1529 — valider, annuler, redater : réservés au bureau ─────────
    def test_technicien_ne_redate_pas_par_confirmer_rdv_403(self):
        iv = self._intervention()
        avant = iv.date_prevue
        self._refus_bureau(_auth(self.technicien).post(
            f'{INTERVENTIONS}{iv.pk}/confirmer-rdv/',
            {'confirme': True, 'date_prevue': '2031-01-15'}, format='json'), 'redater')
        iv.refresh_from_db()
        self.assertEqual(iv.date_prevue, avant)

    def test_technicien_ne_replanifie_pas_en_masse_403(self):
        iv = self._intervention()
        avant = iv.date_prevue
        self._refus_bureau(_auth(self.technicien).post(
            f'{INTERVENTIONS}replanifier-en-masse/',
            {'jour': str(avant), 'intervention_ids': [iv.pk]}, format='json'), 'redater')
        iv.refresh_from_db()
        self.assertEqual(iv.date_prevue, avant)

    def test_technicien_ne_valide_pas_par_la_synchro_hors_ligne(self):
        import uuid

        from apps.installations.droits_intervention import GESTES_AU_BUREAU
        iv = self._intervention()
        Intervention.objects.filter(pk=iv.pk).update(statut=Intervention.Statut.TERMINEE)
        r = _auth(self.technicien).post(
            '/api/django/installations/sync/',
            {'ops': [{'client_op_id': str(uuid.uuid4()), 'op_type': 'intervention.terminer',
                      'payload': {'intervention': iv.pk, 'statut': 'validee'}}]}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        # ACHT1979 — le geste refusé seul est nommé, et la phrase dit à qui s'adresser.
        phrase = GESTES_AU_BUREAU['valider']
        self.assertIn('demandez à votre responsable ou au Directeur', phrase)
        self.assertIn(phrase, r.content.decode())
        iv.refresh_from_db()
        self.assertEqual(iv.statut, Intervention.Statut.TERMINEE)

    def test_le_bureau_n_est_pas_refuse_sur_ces_gestes(self):
        """Profil bureau (Directeur) : aucun de ces chemins ne rend le refus
        réservé au Technicien (la machine à états peut répondre autre chose)."""
        iv = self._intervention()
        api = _auth(self.directeur)
        reponses = [
            api.patch(f'{INTERVENTIONS}{iv.pk}/', {'statut': 'validee'}, format='json'),
            api.post(f'{INTERVENTIONS}{iv.pk}/confirmer-rdv/',
                     {'confirme': True, 'date_prevue': '2031-01-15'}, format='json'),
            api.post(f'{INTERVENTIONS}{iv.pk}/annuler/', {'motif': 'Client absent'}, format='json'),
        ]
        for r in reponses:
            self.assertNotIn('est réservé au', r.content.decode())
        self.assertEqual(reponses[1].status_code, 200, reponses[1].content)
        self.assertEqual(reponses[2].status_code, 200, reponses[2].content)

    def test_cles_de_droit_servies_par_profil(self):
        """``peut_valider``, ``peut_annuler``, ``peut_redater`` et (P47-07)
        ``peut_partager_rapport`` : faux pour le Technicien, vrais pour le
        bureau, sur la fiche et sur la liste."""
        iv = self._intervention()
        for user, attendu in ((self.technicien, False), (self.directeur, True)):
            fiche = _auth(user).get(f'{INTERVENTIONS}{iv.pk}/').json()
            liste = _auth(user).get(INTERVENTIONS).json()
            lignes = liste['results'] if isinstance(liste, dict) else liste
            ligne = next(x for x in lignes if x['id'] == iv.pk)
            for cle in ('peut_valider', 'peut_annuler', 'peut_redater', 'peut_partager_rapport'):
                self.assertIs(fiche[cle], attendu, (user.username, cle))
                self.assertIs(ligne[cle], attendu, (user.username, cle))

    def test_technicien_change_le_statut_du_terrain(self):
        """Le geste du terrain reste ouvert : la garde ne le refuse pas (la
        machine à états peut encore répondre autre chose qu'un 403)."""
        iv = self._intervention()
        r = _auth(self.technicien).patch(
            f'{INTERVENTIONS}{iv.pk}/', {'statut': 'en_route'}, format='json')
        self.assertNotEqual(r.status_code, 403, r.content)

    def test_lien_rapport_client_oppose_409(self):
        iv = self._terminee()
        self._opposer()
        r = _auth(self.directeur).get(f'{INTERVENTIONS}{iv.pk}/lien-rapport/')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(MOTIF_CONTACT_REFUSE, r.content.decode())
        self.assertNotIn('wa_url', r.json())

    # ── chantiers/{id}/reception/ : messages prêts (D-CHL5-43) ───────────────
    def _messages(self, user):
        r = _auth(user).get(f'{BASE}{self.inst.pk}/reception/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()['messages_client']

    def test_reserve_levee_un_message_pret_pour_le_bureau_seul(self):
        Client.objects.filter(pk=self.inst.client_id).update(telephone='0661234567')
        Reserve.objects.create(company=self.company, installation=self.inst, description='Ouverte')
        levee = Reserve.objects.create(
            company=self.company, installation=self.inst, description='Goulotte à refixer',
            statut=Reserve.Statut.RESOLUE)
        lu = self._messages(self.directeur)
        self.assertEqual([m['reserve'] for m in lu['reserves_levees']], [levee.pk])
        self.assertIn('Goulotte à refixer', unquote(lu['reserves_levees'][0]['wa_url']))
        self.assertIsNone(lu['dossier'])  # réception non signée
        self._intervention()  # le chantier n'est lu que par qui y intervient
        self.assertIsNone(self._messages(self.technicien))
        self._opposer()
        lu = self._messages(self.directeur)
        self.assertEqual((lu['motif'], lu['reserves_levees']), (MOTIF_CONTACT_REFUSE, []))

    def test_acces_portail_actif_retire_ou_jamais_cree(self):
        """D-CHL5-44 — la lecture qui choisit le lien donné au client."""
        from apps.portail.selectors import acces_portail_client
        from apps.portail.services import (
            provisionner_compte_portail_client, revoquer_acces_client)
        ids = (self.company.pk, self.inst.client_id)
        self.assertIsNone(acces_portail_client(*ids))
        provisionner_compte_portail_client(self.company, self.inst.client_id)
        self.assertIs(acces_portail_client(*ids), True)
        self.assertIsNone(acces_portail_client(_company().pk, self.inst.client_id))
        revoquer_acces_client(self.company, self.inst.client_id)
        self.assertIs(acces_portail_client(*ids), False)

    def test_creer_l_acces_du_client_depuis_la_reception(self):
        """D-CHL5-46 — administrateur seul, une fois, dans sa société."""
        url = f'{BASE}{self.inst.pk}/acces-client/'
        self.assertEqual(_auth(self.technicien).post(url).status_code, 403)
        ailleurs = self._user(_company(), 'Directeur')
        self.assertEqual(_auth(ailleurs).post(url).status_code, 404)
        lu = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/reception/').json()
        self.assertEqual(lu['acces_client'], {'etat': 'absent', 'peut_creer': True})
        for cree in (True, False):
            r = _auth(self.directeur).post(url)
            self.assertEqual(r.status_code, 200, r.content)
            self.assertIs(r.json()['cree'], cree)
            self.assertEqual(r.json()['acces_client'], {'etat': 'actif', 'peut_creer': False})
        self._intervention()  # le chantier n'est lu que par qui y intervient
        lu = _auth(self.technicien).get(f'{BASE}{self.inst.pk}/reception/').json()
        self.assertIsNone(lu['acces_client'])
