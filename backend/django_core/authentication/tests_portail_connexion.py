"""Un compte client, fournisseur ou partenaire face au bureau : ce qu'il
atteint, ce qu'il peut faire d'un mot de passe de l'équipe, et ce qui reste de
sa séance quand le bureau ferme son accès.

Chaque compte se connecte par la vraie route. Un essai = une ligne du tableau
« Portail » de
``docs/audits/l5-parametres-portail/lots/rapports/l5-pp-roles-preuves.md`` ;
les trois sortes de compte y sont rejouées une à une (``subTest``)."""
from contextlib import contextmanager
from datetime import timedelta
from unittest import mock

from django.db import transaction
from django.utils import timezone

from apps.crm.models import Client, Partenaire
from apps.identity.models import TrustedDevice
from apps.portail.models import ComptePortailClient, InvitationPortail
from apps.stock.models import CompteFournisseurPortail, Fournisseur

from . import lien_mot_de_passe as liens
from .models import Company, CustomUser, LienMotDePasse
from .tests_matrice_acces import A, MATRICE, MDP, PORTAIL, _Societe

NEUF = 'Panneaux-du-toit-2028'
ACCUEIL = {'client': 'portail/client/tableau-de-bord/',
           'fournisseur': 'portail/fournisseur/tableau-de-bord/',
           'partenaire': 'portail/partenaire/tableau-de-bord/'}


class PortailFaceAuBureauTests(_Societe):
    def setUp(self):
        super().setUp()
        self.chef = self._entrer(self.patron)
        client = Client.objects.create(company=self.co, nom='Alami', email='alami@x.ma')
        fournisseur = Fournisseur.objects.create(company=self.co, nom='Grossiste')
        partenaire = Partenaire.objects.create(company=self.co, nom='Apporteur')
        self.fiches = {'client': client, 'fournisseur': fournisseur, 'partenaire': partenaire}
        self.externes = {
            sorte: self._compte(
                f'ext_{sorte}', [f'portail_{sorte}_acces'], nom=f'Portail {sorte}',
                portee=f'portail_{sorte}', email=f'{sorte}@x.ma',
                **{f'portail_{sorte}_id': fiche.pk})
            for sorte, fiche in self.fiches.items()}
        self.espace = ComptePortailClient.objects.create(
            company=self.co, client=client, token_acces='jeton-client')
        CompteFournisseurPortail.objects.create(
            company=self.co, fournisseur=fournisseur, utilisateur=self.externes['fournisseur'])

    @contextmanager
    def _neuf(self, sorte):
        """Une sorte de compte à la fois, sur une base remise à neuf."""
        with self.subTest(sorte=sorte):
            repere = transaction.savepoint()
            try:
                yield self.externes[sorte]
            finally:
                transaction.savepoint_rollback(repere)
                self.externes[sorte].refresh_from_db()

    def _bureau(self, api):
        """Les 28 routes de la matrice, plus les réinitialisations et la pub."""
        codes = {}
        for nom, methode, adresse, corps, _ in MATRICE + [
                ('réinitialiser', 'post', 'users/{cible}/reinitialiser-mot-de-passe/',
                 {'password': NEUF}, ()),
                ('adresse', 'patch', 'users/{cible}/', {'email': 'pirate@x.ma'}, ()),
                ('donner un accès d\'urgence', 'post', 'identity/break-glass/',
                 {'user_id': self.cible.pk, 'motif': 'x'}, ()),
                ('leads', 'get', 'crm/leads/', None, ()),
                ('devis', 'get', 'ventes/devis/', None, ()),
                ('journal', 'get', 'audit/', None, ()),
                ('photo d\'un collègue', 'get', 'users/avatar-image/?key=avatars/x.png', None, ()),
                ('nouveautés', 'get', 'core/changelog/', None, ()),
                ('travaux prévus', 'get', 'core/maintenance-windows/actives/', None, ()),
                ('annonces', 'get', 'adminops/annonces/', None, ()),
                ('état des services', 'get', 'core/status/', None, ()),
                ('premiers pas', 'get', 'onboarding/progress/', None, ()),
                ('historique d\'une fiche', 'get',
                 'audit/objets/authentication.customuser/{cible}/history/', None, ())]:
            corps = {c: self.ids['magasin'] if v == '{magasin}' else v
                     for c, v in corps.items()} if corps else None
            codes[nom] = getattr(api, methode)(
                A + adresse.format(**self.ids), corps, format='json').status_code
        codes['carte de l\'API'] = api.get('/api/schema/').status_code
        return codes

    def _attendu(self):
        voulu = {nom: attendus[PORTAIL] for nom, _, _, _, attendus in MATRICE}
        return lambda codes: {nom: voulu.get(nom, 403) for nom in codes}

    def test_aucune_route_du_bureau(self):
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                codes = self._bureau(self._entrer(compte))
                self.assertEqual(codes, self._attendu()(codes))

    def test_un_role_du_bureau_pose_dessus_n_ouvre_rien(self):
        """Même écrit hors de l'écran, même sans rôle avec l'ancien palier."""
        def role_du_directeur(compte):
            CustomUser.objects.filter(pk=compte.pk).update(role=self.patron.role)

        def ancien_palier(compte):
            CustomUser.objects.filter(pk=compte.pk).update(role=None, role_legacy='admin')
        for geste in (role_du_directeur, ancien_palier):
            for sorte in ACCUEIL:
                with self._neuf(sorte) as compte:
                    geste(compte)
                    codes = self._bureau(self._entrer(compte))
                    self.assertEqual(codes, self._attendu()(codes), geste.__name__)
                    compte.refresh_from_db()
                    self.assertNotIn(compte, CustomUser.admins_actifs_qs(self.co))

    def test_l_ecran_refuse_de_donner_un_role_du_bureau(self):
        """Fiche du compte et accès d'urgence ; son rôle de portail reste accepté."""
        CustomUser.objects.filter(pk=self.patron.pk).update(totp_enabled=True)
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                fiche = f'{A}users/{compte.pk}/'
                for role in (self.patron.role, self.libre):
                    refus = self.chef.patch(fiche, {'role': role.pk}, format='json')
                    self.assertEqual(refus.status_code, 400, refus.data)
                    self.assertIn('role', refus.data)
                self.assertEqual(self.chef.patch(
                    fiche, {'role': compte.role_id}, format='json').status_code, 200)
                self.assertEqual(self.chef.post(f'{A}identity/break-glass/', {
                    'user_id': compte.pk, 'motif': 'panne'}, format='json').status_code, 400)
                avant = compte.role_id
                compte.refresh_from_db()
                self.assertEqual(compte.role_id, avant)

    def test_aucun_detour_n_en_fait_un_collegue(self):
        """Sans rôle, rôle vide, fonction, annuaire, revue des accès, remise à
        niveau des rôles : le compte garde son rôle du portail."""
        from django.core.management import call_command

        from apps.accessreview.models import AccessReviewCampaign, AccessReviewItem
        from apps.roles.models import Poste
        from apps.roles.services import apply_role_to_user, remove_role_from_user

        poste = Poste.objects.create(company=self.co, intitule='Commerciale', role=self.libre)
        vide = self._role('Vide', [])
        campagne = AccessReviewCampaign.objects.create(company=self.co, nom='Revue')
        for sorte in self.externes:
            with self._neuf(sorte) as compte:
                role, adresse = compte.role_id, f'{A}users/{compte.pk}/'
                for corps, champ in (({'role': None}, 'role'), ({'role': vide.pk}, 'role'),
                                     ({'role': self.patron.role_id}, 'role'),
                                     ({'fonction': poste.pk}, 'fonction')):
                    resp = self.chef.patch(adresse, corps, format='json')
                    self.assertEqual(resp.status_code, 400, corps)
                    self.assertIn(champ, resp.data)
                self.assertFalse(apply_role_to_user(compte, self.libre.pk))
                self.assertFalse(remove_role_from_user(compte, role))
                constat = AccessReviewItem.objects.create(
                    company=self.co, campagne=campagne, user=compte, role_snapshot={'role_id': role})
                self.assertEqual(self.chef.post(
                    f'{A}accessreview/campaigns/{campagne.pk}/attester/',
                    {'item': constat.pk, 'decision': 'revoque'}, format='json').status_code, 403)
                compte.refresh_from_db()
                self.assertEqual((compte.role_id, compte.fonction_id), (role, None))
                # La fiche s'enregistre toujours : le rôle déjà porté est admis.
                self.assertEqual(self.chef.patch(
                    adresse, {'role': role, 'fonction': None}, format='json').status_code, 200)
                CustomUser.objects.filter(pk=compte.pk).update(role=None, role_legacy='admin')
                call_command('init_roles', verbosity=0)
                compte.refresh_from_db()
                self.assertIsNone(compte.role_id)

    def test_il_n_entre_ni_dans_une_equipe_ni_a_sa_tete(self):
        from apps.roles.models import EquipeOrg
        for sorte in self.externes:
            with self._neuf(sorte) as compte:
                equipe = EquipeOrg.objects.create(company=self.co, nom='Bureau')
                fiche = f'{A}roles/equipes/{equipe.pk}/'
                for methode, adresse, corps, champ in (
                        ('patch', fiche, {'chef': compte.pk}, 'chef'),
                        ('patch', fiche, {'membres': [self.cible.pk, compte.pk]}, 'membres'),
                        ('post', f'{A}roles/departements/',
                         {'nom': 'Achats', 'responsable': compte.pk}, 'responsable'),
                        ('patch', f'{A}users/{self.cible.pk}/',
                         {'supervisor': compte.pk}, 'supervisor')):
                    resp = getattr(self.chef, methode)(adresse, corps, format='json')
                    self.assertEqual(resp.status_code, 400, (champ, resp.data))
                    self.assertIn(champ, resp.data)
                # Déjà membre : il n'empêche pas de renommer l'équipe ni de l'en retirer.
                equipe.membres.add(compte)
                self.assertEqual(self.chef.patch(
                    fiche, {'nom': 'Siège', 'membres': [compte.pk]}, format='json').status_code, 200)
                self.assertEqual(self.chef.patch(
                    fiche, {'membres': [self.cible.pk]}, format='json').status_code, 200)

    def test_le_portail_d_un_autre_reste_ferme(self):
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                api = self._entrer(compte)
                self.assertEqual(
                    {nom: api.get(A + adresse).status_code for nom, adresse in ACCUEIL.items()},
                    {nom: 200 if nom == sorte else 403 for nom in ACCUEIL})

    def test_le_mot_de_passe_de_l_equipe_reste_hors_de_portee(self):
        """Ni réinitialisé, ni par un lien reçu, ni par son propre changement."""
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                api = self._entrer(compte)
                self._bureau(api)
                avec_le_sien = liens.creer_lien(compte)
                self.assertEqual(api.post(f'{A}auth/mot-de-passe-oublie/choisir/', {
                    'jeton': avec_le_sien, 'mot_de_passe': NEUF, 'identifiant': 'cible',
                    'user': self.cible.pk}, format='json').status_code, 200)
                self.assertEqual(self._entrer_avec(compte, NEUF).post(f'{A}auth/change-password/', {
                    'current_password': NEUF, 'new_password': MDP, 'user': self.cible.pk,
                    'username': 'cible'}, format='json').status_code, 200)
                self.cible.refresh_from_db()
                self.assertTrue(self.cible.check_password(MDP))
                self.assertEqual(self.cible.email, '')

    def _entrer_avec(self, compte, mdp, code=200):
        from rest_framework.test import APIClient
        api = APIClient()
        self.assertEqual(api.post(f'{A}token/', {
            'username': compte.username, 'password': mdp}, format='json').status_code, code)
        return api

    def _fermer(self, sorte):
        """Le geste réel du bureau pour cette sorte de compte."""
        geste = {
            'client': lambda: self.chef.patch(
                f'{A}portail/comptes-portail/{self.espace.pk}/', {'actif': False}, format='json'),
            'fournisseur': lambda: self.chef.post(
                f'{A}stock/fournisseurs/{self.fiches[sorte].pk}/revoquer-acces/'),
            'partenaire': lambda: self.chef.patch(
                f'{A}users/{self.externes[sorte].pk}/', {'is_active': False}, format='json')}
        resp = geste[sorte]()
        self.assertEqual(resp.status_code, 200, resp.data)

    def _rouvrir(self, sorte):
        from apps.portail.services import reactiver_acces_client
        from apps.stock.services import reactiver_acces_compte_fournisseur
        if sorte == 'client':
            reactiver_acces_client(self.co, self.fiches[sorte].pk)
        elif sorte == 'fournisseur':
            reactiver_acces_compte_fournisseur(self.co, self.fiches[sorte].pk)
        else:
            self.assertEqual(self.chef.patch(f'{A}users/{self.externes[sorte].pk}/', {
                'is_active': True}, format='json').status_code, 200)

    def _codes(self, api, sorte):
        return (api.get(A + ACCUEIL[sorte]).status_code, api.get(f'{A}auth/me/').status_code,
                api.post(f'{A}auth/token/refresh/').status_code)

    def test_fermer_l_acces_ferme_la_seance_et_rien_ne_la_rouvre(self):
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                api = self._entrer(compte)
                self.assertEqual(api.get(A + ACCUEIL[sorte]).status_code, 200)
                TrustedDevice.objects.create(
                    user=compte, company=self.co, device_fingerprint='poste',
                    approuve_le=timezone.now(), expire_le=timezone.now() + timedelta(days=30))
                jeton = liens.creer_lien(compte)
                self._fermer(sorte)
                self.assertEqual(self._codes(api, sorte), (401, 401, 401))
                self._entrer_avec(compte, MDP, code=401)
                self._rouvrir(sorte)
                compte.refresh_from_db()
                self.assertEqual(self._codes(api, sorte), (401, 401, 401))
                self.assertFalse(TrustedDevice.is_trusted(compte, 'poste'))
                self.assertEqual(api.post(f'{A}auth/mot-de-passe-oublie/choisir/', {
                    'jeton': jeton, 'mot_de_passe': NEUF}, format='json').status_code, 404)
                self._entrer_avec(compte, MDP)

    def test_acces_termine_ou_societe_suspendue(self):
        for sorte in ACCUEIL:
            with self._neuf(sorte) as compte:
                api = self._entrer(compte)
                CustomUser.objects.filter(pk=compte.pk).update(
                    acces_jusquau=timezone.localdate() - timedelta(days=1))
                self.assertEqual(self._codes(api, sorte), (401, 401, 401))
                CustomUser.objects.filter(pk=compte.pk).update(acces_jusquau=None)
                api = self._entrer(compte)
                Company.objects.filter(pk=self.co.pk).update(statut=Company.STATUT_SUSPENDU)
                self.assertEqual(self._codes(api, sorte), (403, 200, 403))

    def test_un_collegue_du_client_retire_de_l_equipe(self):
        """Retiré par le client lui-même : même effet, lien compris."""
        collegue = self._compte('collegue', ['portail_client_acces'], portee='portail_client',
                                portail_client_id=self.fiches['client'].pk, email='col@x.ma')
        invitation = InvitationPortail.objects.create(
            company=self.co, compte_portail_client=self.espace, email=collegue.email,
            token_invitation='inv', statut=InvitationPortail.Statut.ACCEPTEE,
            utilisateur_cree=collegue, role=InvitationPortail.Role.ECRITURE,
            expire_le=timezone.now() + timedelta(days=7))
        api = self._entrer(collegue)
        liens.creer_lien(collegue)
        self.assertEqual(self._entrer(self.externes['client']).post(
            f'{A}portail/mon-equipe/{invitation.pk}/revoquer/').status_code, 200)
        self.assertEqual(self._codes(api, 'client'), (401, 401, 401))
        self.assertFalse(LienMotDePasse.objects.filter(
            user=collegue, utilise_le=None, expire_le__gt=timezone.now()).exists())

    def test_de_nouveaux_identifiants_ferment_les_anciens(self):
        """« Renvoyer les identifiants » : séance et lien d'avant finis."""
        api = self._entrer(self.externes['client'])
        jeton = liens.creer_lien(self.externes['client'])
        with mock.patch('apps.portail.services._envoyer_identifiants_portail', return_value=True):
            resp = self.chef.post(
                f'{A}portail/comptes-portail/{self.espace.pk}/renvoyer-identifiants/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._codes(api, 'client'), (401, 401, 401))
        self._entrer_avec(self.externes['client'], MDP, code=401)
        self.assertEqual(api.post(f'{A}auth/mot-de-passe-oublie/choisir/', {
            'jeton': jeton, 'mot_de_passe': NEUF}, format='json').status_code, 404)
