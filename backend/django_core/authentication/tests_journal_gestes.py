"""Chaque geste de sécurité laisse une ligne au journal : qui, sur qui, quand.

Le geste passe par la vraie route ; la ligne est relue en base. Un essai = une
ligne du tableau « Journal » de
``docs/audits/l5-parametres-portail/lots/rapports/l5-pp-roles-preuves.md``."""
from datetime import timedelta
from io import StringIO
from unittest import mock

import pyotp
from django.core.management import call_command
from django.db import transaction
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from apps.crm.models import Client
from apps.identity.models import ScimToken, TrustedDevice
from apps.parametres.models import CompanyProfile, SettingsAuditLog
from apps.portail.models import ComptePortailClient, InvitationPortail
from apps.stock.models import CompteFournisseurPortail, Fournisseur

from . import lien_mot_de_passe as liens
from .models import CustomUser, UserSession
from .tests_matrice_acces import A, MDP, _Societe

NEUF = 'Panneaux-du-toit-2028'


class JournalDesGestesTests(_Societe):
    def setUp(self):
        super().setUp()
        self.chef = self._entrer(self.patron)
        self.debut, self.vu = timezone.now(), ''
        SettingsAuditLog.objects.all().delete()

    def _ligne(self, champ, cible, acteur, compte=1):
        """La ligne attendue : bon champ, bonne personne, bon auteur, datée."""
        lignes = list(SettingsAuditLog.objects.filter(field=f'user:{cible.username}:{champ}'))
        self.assertEqual(len(lignes), compte, SettingsAuditLog.objects.values_list('field', flat=True))
        ligne = lignes[0]
        self.assertEqual(
            (ligne.company_id, ligne.user_id, ligne.section),
            (self.co.pk, acteur and acteur.pk, 'utilisateurs'))
        self.assertGreaterEqual(ligne.timestamp, self.debut)
        self.assertTrue(ligne.field_label)
        self._sur_la_fiche(ligne, cible, acteur)
        return ligne

    def _sur_la_fiche(self, ligne, cible, acteur):
        """La même ligne, lue par le Directeur sur la fiche de la personne, puis
        dans le fichier qu'il emporte."""
        api = APIClient()
        api.force_authenticate(self.second)
        journal = f'{A}users/{cible.pk}/journal/'
        resp = api.get(journal)
        self.assertEqual(resp.status_code, 200, resp.data)
        lue = next(x for x in resp.data['lignes'] if x['id'] == ligne.pk)
        qui = (acteur.get_full_name() or acteur.username) if acteur else 'Automatique'
        self.assertEqual((lue['geste'], lue['qui']), (ligne.field_label, qui))
        fichier = api.get(journal + 'export/')
        self.assertEqual(fichier.status_code, 200)
        fichier = fichier.content.decode('utf-8-sig')
        self.assertIn(ligne.field_label.replace('"', '""'), fichier)
        self.vu = f'{resp.content.decode()} {fichier}'

    def _aucun_secret(self, *secrets):
        """Ni dans le journal des comptes, ni dans le journal d'activité."""
        texte = ' '.join(
            [str(v) for v in SettingsAuditLog.objects.values_list(
                'field', 'field_label', 'old_value', 'new_value')]
            + [str(v) for v in AuditLog.objects.values_list('detail', 'changes', 'object_repr')]
            + [self.vu])
        for secret in secrets:
            self.assertTrue(secret)
            self.assertNotIn(secret, texte)

    # ── Sur le compte d'un autre ─────────────────────────────────────────────
    @override_settings(ANYMAIL={'SENDINBLUE_API_KEY': 'cle-de-test'}, PUBLIC_BASE_URL='https://erp.exemple.ma')
    def test_les_gestes_d_un_gerant(self):
        magasin = self.ids['magasin']
        CustomUser.objects.filter(pk=self.cible.pk).update(
            email='cible@x.ma', totp_enabled=True, totp_secret='SECRETTOTP')
        fiche = f'users/{self.cible.pk}/'
        for champ, methode, adresse, corps, avant, apres in [
                ('role', 'patch', fiche, {'role': magasin, 'motif_role': 'congé'}, 'cible', 'Magasin'),
                ('motif_role', 'patch', fiche, {'role': magasin, 'motif_role': 'congé'}, '', 'congé'),
                ('actif', 'patch', fiche, {'is_active': False}, 'actif', 'désactivé'),
                ('courriel', 'patch', fiche, {'email': 'neuve@x.ma'}, 'cible@x.ma', 'neuve@x.ma'),
                ('superviseur', 'patch', fiche, {'supervisor': self.second.pk}, 'personne', 'second'),
                ('acces_jusquau', 'patch', fiche, {'acces_jusquau': '2099-01-31'}, 'sans fin', '31/01/2099'),
                ('lien_mot_de_passe', 'post', fiche + 'reinitialiser-mot-de-passe/', None,
                 '', 'cible@x.ma'),
                ('verrou', 'post', fiche + 'debloquer/', None, '', 'débloqué'),
                ('appareils', 'post', fiche + 'fermer-appareils/', None, '', '1'),
                ('double_verification', 'post', fiche + 'retirer-double-verification/', None,
                 '', 'retirée')]:
            with self.subTest(champ=champ):
                repere = transaction.savepoint()
                resp = getattr(self.chef, methode)(A + adresse, corps, format='json')
                self.assertEqual(resp.status_code, 200, resp.data)
                ligne = self._ligne(champ, self.cible, self.patron)
                self.assertEqual((ligne.old_value, ligne.new_value), (avant, apres))
                self.cible.refresh_from_db()
                self._aucun_secret(NEUF, self.cible.password, 'SECRETTOTP')
                transaction.savepoint_rollback(repere)
                self.cible.refresh_from_db()

    def test_acces_d_urgence_donne_puis_retire(self):
        CustomUser.objects.filter(pk=self.patron.pk).update(totp_enabled=True)
        resp = self.chef.post(f'{A}identity/break-glass/', {
            'user_id': self.cible.pk, 'motif': 'panne du soir'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        alertes = AuditLog.objects.filter(
            action=AuditLog.Action.SECURITY_ALERT, company=self.co).order_by('pk')
        donne = alertes.get()
        self.assertEqual(donne.user, self.patron)
        self.assertIn('compte cible', donne.detail)
        self.assertIn('panne du soir', donne.detail)
        self.assertGreaterEqual(donne.timestamp, self.debut)
        from apps.identity.breakglass import revoke_expired
        from apps.identity.models import BreakGlassGrant
        BreakGlassGrant.objects.update(active_jusqu_a=self.debut)
        self.assertEqual(revoke_expired(self.co), 1)
        fini = alertes.last()
        self.assertIsNone(fini.user)
        self.assertIn('révoqué (compte cible)', fini.detail)
        recente = self._ligne('acces_urgence', self.cible, None, compte=2)
        self.assertEqual(recente.field_label, "Accès d'urgence terminé")
        premiere = SettingsAuditLog.objects.filter(field='user:cible:acces_urgence').last()
        self.assertEqual((premiere.user, premiere.field_label), (self.patron, "Accès d'urgence donné"))
        self.assertIn('panne du soir', premiere.new_value)

    def test_invitation_envoyee_renvoyee_copiee_acceptee(self):
        resp = self.chef.post(f'{A}users/inviter/', {
            'email': 'neuf@x.ma', 'role': self.ids['magasin']}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        invitee = CustomUser.objects.get(pk=resp.data['compte']['id'])
        self.assertEqual(self._ligne('invitation', invitee, self.patron).field_label, 'Personne invitée')
        SettingsAuditLog.objects.all().delete()
        porte = f'{A}users/{invitee.pk}/invitation/'
        self.assertEqual(self.chef.post(porte).status_code, 200)
        self.assertEqual(self._ligne('invitation', invitee, self.patron).field_label, 'Invitation renvoyée')
        SettingsAuditLog.objects.all().delete()
        lien = self.chef.post(porte + 'lien/').data['lien']
        self._ligne('invitation', invitee, self.patron)
        jeton = lien.split('#')[1]
        SettingsAuditLog.objects.all().delete()
        self.assertEqual(self._entrer(self.second).post(f'{A}auth/mot-de-passe-oublie/choisir/', {
            'jeton': jeton, 'mot_de_passe': NEUF}, format='json').status_code, 200)
        self.assertEqual(self._ligne('invitation', invitee, invitee).new_value, 'acceptée')
        self._aucun_secret(jeton, NEUF)

    def test_compte_cree_a_la_main(self):
        resp = self.chef.post(f'{A}users/', {
            'username': 'lea', 'password': NEUF, 'role': self.ids['magasin']}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        ligne = SettingsAuditLog.objects.get(field='user:lea')
        self.assertEqual(ligne.field_label, 'Utilisateur créé')
        self._sur_la_fiche(ligne, CustomUser.objects.get(username='lea'), self.patron)
        self._aucun_secret(NEUF)

    def test_connexion_bloquee_apres_trop_d_essais(self):
        for _essai in range(10):
            APIClient().post(f'{A}token/', {'username': 'cible', 'password': 'faux'}, format='json')
        ligne = self._ligne('verrou', self.cible, None)
        self.assertEqual(ligne.field_label, 'Connexion bloquée')
        self.assertIn('10 échecs', ligne.new_value)

    # ── La fiche : à qui, et rien que cette personne ─────────────────────────
    def _journal(self, cible, api=None, suite=''):
        return (api or self.chef).get(f'{A}users/{cible.pk}/journal/{suite}')

    def test_un_identifiant_change_garde_son_histoire(self):
        fiche = f'{A}users/{self.cible.pk}/'
        self.chef.post(fiche + 'debloquer/')
        for nom in ('cible2', 'cible3'):
            self.assertEqual(self.chef.patch(fiche, {'username': nom}, format='json').status_code, 200)
        # L'ancien identifiant repris par une autre personne : deux histoires.
        autre = self._compte('cible', role=self.libre)
        self.chef.post(f'{A}users/{autre.pk}/fermer-appareils/')
        self.assertEqual(
            [(x['geste'], x['apres']) for x in self._journal(self.cible).data['lignes']],
            [("Nom d'utilisateur", 'cible3'), ("Nom d'utilisateur", 'cible2'), ('Compte débloqué', 'débloqué')])
        self.assertEqual([x['geste'] for x in self._journal(autre).data['lignes']], ['Appareils fermés'])

    def test_un_identifiant_voisin_ne_se_melange_pas(self):
        voisin = self._compte('cible.bis', role=self.libre)
        self.chef.post(f'{A}users/{voisin.pk}/debloquer/')
        self.assertEqual(self._journal(self.cible).data['lignes'], [])

    def test_une_page_apres_l_autre(self):
        SettingsAuditLog.objects.bulk_create([SettingsAuditLog(
            company=self.co, section='utilisateurs', field='user:cible:verrou', field_label=f'n{i}')
            for i in range(51)])
        premiere = self._journal(self.cible).data
        self.assertEqual((premiere['total'], premiere['suite'], len(premiere['lignes'])), (51, 50, 50))
        derniere = self._journal(self.cible, suite='?debut=50').data
        self.assertEqual((derniere['suite'], len(derniere['lignes'])), (None, 1))
        self.assertEqual(self._journal(self.cible, suite='?debut=-1').status_code, 400)
        fichier = self._journal(self.cible, suite='export/').content.decode('utf-8-sig')
        self.assertEqual(len(fichier.strip().splitlines()), 52)

    def test_l_export_laisse_une_trace(self):
        self._journal(self.cible, suite='export/')
        trace = AuditLog.objects.get(action=AuditLog.Action.EXPORT)
        self.assertEqual((trace.user, trace.company), (self.patron, self.co))
        self.assertIn('cible', trace.detail)

    def test_qui_lit_l_histoire_d_un_compte(self):
        """Gérer les comptes ne suffit pas : il faut aussi le droit du journal."""
        gerant = self._compte('gerant', ['roles_gerer', 'users_gerer'])
        lecteur = self._compte('lecteur', ['journal_activite_voir'])
        voisin = self._compte('voisin', role=self._role(
            'Directeur', self.patron.role.permissions, company=self.ailleurs), company=self.ailleurs)
        for acteur, attendu in ((gerant, 403), (lecteur, 403), (voisin, 404), (self.second, 200)):
            api = self._entrer(acteur)
            for suite in ('', 'export/'):
                with self.subTest(acteur=acteur.username, suite=suite):
                    self.assertEqual(self._journal(self.cible, api, suite).status_code, attendu)

    def test_acces_du_portail_ferme_et_rouvert_par_le_bureau(self):
        client = Client.objects.create(company=self.co, nom='Alami', email='a@x.ma')
        four = Fournisseur.objects.create(company=self.co, nom='Grossiste')
        du_client = self._compte('du_client', ['portail_client_acces'], portee='portail_client',
                                 portail_client_id=client.pk)
        du_four = self._compte('du_four', ['portail_fournisseur_acces'], portee='portail_fournisseur',
                               portail_fournisseur_id=four.pk)
        espace = ComptePortailClient.objects.create(company=self.co, client=client, token_acces='jeton-espace')
        CompteFournisseurPortail.objects.create(company=self.co, fournisseur=four, utilisateur=du_four)
        porte = f'{A}portail/comptes-portail/{espace.pk}/'
        for cible, adresse, corps, attendu in [
                (du_client, porte, {'actif': False}, ('actif', 'désactivé')),
                (du_client, porte, {'actif': True}, ('désactivé', 'actif')),
                (du_four, f'{A}stock/fournisseurs/{four.pk}/revoquer-acces/', None, ('actif', 'désactivé'))]:
            with self.subTest(cible=cible.username, attendu=attendu):
                SettingsAuditLog.objects.all().delete()
                resp = (self.chef.patch if corps else self.chef.post)(adresse, corps, format='json')
                self.assertEqual(resp.status_code, 200, resp.data)
                ligne = self._ligne('actif', cible, self.patron)
                self.assertEqual((ligne.old_value, ligne.new_value), attendu)
        with mock.patch('apps.portail.services._envoyer_identifiants_portail', return_value=True) as envoi:
            self.assertEqual(self.chef.post(porte + 'renvoyer-identifiants/').status_code, 200)
        self._ligne('mot_de_passe', du_client, self.patron)
        self._aucun_secret(envoi.call_args.args[1], 'jeton-espace')

    def test_membre_retire_par_le_client(self):
        client = Client.objects.create(company=self.co, nom='Alami', email='a@x.ma')
        titulaire, membre = (self._compte(
            nom, ['portail_client_acces'], portee='portail_client', portail_client_id=client.pk)
            for nom in ('titulaire', 'membre'))
        espace = ComptePortailClient.objects.create(company=self.co, client=client, token_acces='t')
        invitation = InvitationPortail.objects.create(
            company=self.co, compte_portail_client=espace, email='m@x.ma', token_invitation='inv',
            statut=InvitationPortail.Statut.ACCEPTEE, utilisateur_cree=membre,
            role=InvitationPortail.Role.ECRITURE, expire_le=self.debut + timedelta(days=7))
        self.assertEqual(self._entrer(titulaire).post(
            f'{A}portail/mon-equipe/{invitation.pk}/revoquer/').status_code, 200)
        self._ligne('actif', membre, titulaire)

    # ── Sur son propre compte ────────────────────────────────────────────────
    def test_mon_mot_de_passe(self):
        api = self._entrer(self.cible)
        self.assertEqual(api.post(f'{A}auth/change-password/', {
            'current_password': MDP, 'new_password': NEUF}, format='json').status_code, 200)
        self._ligne('mot_de_passe', self.cible, self.cible)
        self.cible.refresh_from_db()
        self._aucun_secret(MDP, NEUF, self.cible.password)

    def test_mon_mot_de_passe_par_un_lien(self):
        CustomUser.objects.filter(pk=self.cible.pk).update(email='c@x.ma')
        self.cible.refresh_from_db()
        jeton = liens.creer_lien(self.cible)
        self.assertEqual(self._entrer(self.second).post(f'{A}auth/mot-de-passe-oublie/choisir/', {
            'jeton': jeton, 'mot_de_passe': NEUF}, format='json').status_code, 200)
        self._ligne('mot_de_passe', self.cible, self.cible)
        self._aucun_secret(NEUF, jeton)

    def test_ma_double_verification(self):
        api = self._entrer(self.cible)
        secret = pyotp.random_base32()
        CustomUser.objects.filter(pk=self.cible.pk).update(totp_secret=secret)
        code = pyotp.TOTP(secret).now()
        resp = api.post(f'{A}auth/2fa/enable/', {'code': code}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._ligne('double_verification', self.cible, self.cible).new_value, 'activée')
        self._aucun_secret(secret, *resp.data['recovery_codes'])
        SettingsAuditLog.objects.all().delete()
        self.assertEqual(api.post(
            f'{A}auth/2fa/disable/', {'password': MDP}, format='json').status_code, 200)
        self.assertEqual(self._ligne('double_verification', self.cible, self.cible).new_value,
                         'retirée par la personne')
        self._aucun_secret(secret, MDP)

    def test_mes_appareils(self):
        api = self._entrer(self.cible)
        self.assertEqual(
            api.post(f'{A}auth/sessions/{self.ids["seance"]}/revoke/').status_code, 200)
        self.assertEqual(self._ligne('appareils', self.cible, self.cible).field_label, 'Appareil fermé')
        SettingsAuditLog.objects.all().delete()
        UserSession.objects.create(user=self.cible, company=self.co, jti='autre-tel')
        self.assertEqual(api.post(f'{A}auth/mes-appareils/fermer-les-autres/').status_code, 200)
        self.assertEqual(self._ligne('appareils', self.cible, self.cible).new_value, '1')
        SettingsAuditLog.objects.all().delete()
        retenu = TrustedDevice.objects.create(
            user=self.cible, company=self.co, device_fingerprint='empreinte-du-poste',
            approuve_le=self.debut, expire_le=self.debut + timedelta(days=30))
        self.assertEqual(
            api.delete(f'{A}identity/trusted-devices/{retenu.pk}/').status_code, 204)
        self.assertEqual(self._ligne('appareils', self.cible, self.cible).field_label,
                         'Appareil retenu oublié')
        self._aucun_secret('empreinte-du-poste', 'autre-tel')

    # ── Sans personne : l'annuaire, la tâche de nuit, le serveur ─────────────
    def test_l_annuaire_de_la_societe(self):
        _, jeton = ScimToken.issue(company=self.co)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {jeton}')
        racine = f'{A}identity/scim/v2/{self.co.slug}/'
        compte = f'{racine}Users/{self.cible.pk}'
        for actif, apres in ((False, 'désactivé'), (True, 'actif')):
            SettingsAuditLog.objects.all().delete()
            self.assertEqual(api.patch(compte, {'active': actif}, format='json').status_code, 200)
            ligne = self._ligne('actif', self.cible, None)
            self.assertEqual(ligne.new_value, apres)
            self.assertEqual(ligne.field_label, "Accès au compte, changé par l'annuaire de la société")
        # Redit la même chose : rien n'a changé, aucune ligne de plus.
        api.patch(compte, {'active': True}, format='json')
        self._ligne('actif', self.cible, None)
        self.assertEqual(api.post(f'{racine}Groups', {
            'displayName': 'Dépôt', 'roleId': self.ids['magasin'],
            'members': [{'value': str(self.cible.pk)}]}, format='json').status_code, 201)
        ligne = self._ligne('role', self.cible, None)
        self.assertEqual((ligne.old_value, ligne.new_value), ('cible', 'Magasin'))
        self._aucun_secret(jeton)

    def test_la_fermeture_des_comptes_dormants(self):
        CompanyProfile.objects.update_or_create(company=self.co, defaults={'dormant_days': 30})
        UserSession.objects.filter(user=self.cible).update(last_seen_at=self.debut - timedelta(days=90))
        call_command('desactiver_comptes_dormants', stdout=StringIO())
        ligne = self._ligne('actif', self.cible, None)
        self.assertIn('sans connexion depuis 30 jours', ligne.field_label)
        self.assertEqual(ligne.new_value, 'désactivé')

    def test_le_proprietaire_retabli_depuis_le_serveur(self):
        sortie = StringIO()
        call_command('recover_owner', username='patron', stdout=sortie)
        self._ligne('mot_de_passe', self.patron, None)
        self._aucun_secret(sortie.getvalue().split('MAINTENANT) : ')[1].split()[0])

    def test_une_ligne_perdue_ne_bloque_pas_le_geste(self):
        with mock.patch.object(SettingsAuditLog, 'log_change', side_effect=RuntimeError), \
                self.assertLogs('authentication.journal_comptes', 'ERROR'):
            self.assertEqual(self.chef.post(
                f'{A}users/{self.cible.pk}/fermer-appareils/').status_code, 200)
        self.assertFalse(UserSession.objects.filter(user=self.cible, revoked=False).exists())
