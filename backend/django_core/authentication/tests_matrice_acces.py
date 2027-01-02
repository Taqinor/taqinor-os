"""Qui obtient quoi, route par route, sur la surface « Rôles et connexion ».

Chaque appelant se connecte par la VRAIE route (cookies, jetons signés), puis
son état change (compte fermé, société suspendue, rôle réduit) et il rejoue ses
appels avec les jetons qu'il avait déjà. Une ligne de ``MATRICE`` = une route ;
un essai = une colonne du tableau
``docs/audits/l5-parametres-portail/lots/rapports/l5-pp-roles-preuves.md``.
"""
from datetime import timedelta
from unittest import mock

import pyotp
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.contrib.auth.hashers import get_hasher, make_password
from django.core.cache import cache
from django.db import transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.identity.models import TrustedDevice
from apps.parametres.models import CompanyProfile, SettingsAuditLog
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication import invitations, lien_mot_de_passe as liens
from authentication.device import DUREE_CONFIANCE_JOURS
from authentication.models import Company, LienMotDePasse, UserSession
from authentication.selectors import (
    basculer_acces_comptes, peut_se_connecter, peuvent_se_connecter,
)

User = get_user_model()

MDP = 'Toiture-solaire-2027'
A = '/api/django/'

# (nom, méthode, adresse, corps, (directeur, autre société, portail,
#  société suspendue, rôle réduit)). Sans connexion, compte désactivé ou accès
# terminé : 401 partout, sans exception.
MATRICE = [
    ('qui ouvre un droit', 'get', 'auth/qui-ouvre/', None, (200, 200, 403, 403, 200)),
    ('mes appareils', 'get', 'auth/mes-appareils/', None, (200, 200, 403, 200, 200)),
    ('fermer mes autres appareils', 'post', 'auth/mes-appareils/fermer-les-autres/', None,
     (200, 200, 403, 200, 200)),
    ('mes séances', 'get', 'auth/sessions/', None, (200, 200, 200, 200, 200)),
    ('fermer la séance d\'un autre', 'post', 'auth/sessions/{seance}/revoke/', None,
     (404, 404, 404, 404, 404)),
    ('mes appareils retenus', 'get', 'identity/trusted-devices/', None, (200, 200, 200, 403, 200)),
    ('oublier l\'appareil d\'un autre', 'delete', 'identity/trusted-devices/{retenu}/', None,
     (404, 404, 404, 403, 404)),
    ('lire les comptes', 'get', 'users/', None, (200, 200, 403, 403, 403)),
    ('lire un compte', 'get', 'users/{cible}/', None, (200, 404, 403, 403, 403)),
    ('fin d\'accès', 'patch', 'users/{cible}/', {'acces_jusquau': '2099-01-31'},
     (200, 404, 403, 403, 403)),
    ('changer le rôle', 'patch', 'users/{cible}/', {'role': '{magasin}', 'motif_role': 'congé'},
     (200, 404, 403, 403, 403)),
    ('débloquer', 'post', 'users/{cible}/debloquer/', None, (200, 404, 403, 403, 403)),
    ('fermer ses appareils', 'post', 'users/{cible}/fermer-appareils/', None,
     (200, 404, 403, 403, 403)),
    ('retirer sa double vérification', 'post', 'users/{cible}/retirer-double-verification/', None,
     (200, 404, 403, 403, 403)),
    ('inviter', 'post', 'users/inviter/', {'email': 'neuf@x.ma', 'role': '{magasin}'},
     (201, 400, 403, 403, 403)),
    ('renvoyer l\'invitation', 'post', 'users/{invitee}/invitation/', None,
     (200, 404, 403, 403, 403)),
    ('copier le lien', 'post', 'users/{invitee}/invitation/lien/', None, (200, 404, 403, 403, 403)),
    ('annuler l\'invitation', 'delete', 'users/{invitee}/invitation/', None,
     (204, 404, 403, 403, 403)),
    ('supprimer un compte', 'delete', 'users/{vierge}/', None, (204, 404, 403, 403, 403)),
    ('lire les rôles', 'get', 'roles/', None, (200, 200, 403, 403, 403)),
    ('lire un rôle', 'get', 'roles/{magasin}/', None, (200, 404, 403, 403, 403)),
    ('droits connus', 'get', 'roles/permissions-disponibles/', None, (200, 200, 403, 403, 403)),
    ('créer un rôle', 'post', 'roles/', {'nom': 'Neuf', 'permissions': ['crm_voir']},
     (201, 201, 403, 403, 403)),
    ('modifier un rôle', 'patch', 'roles/{magasin}/', {'permissions': ['crm_voir']},
     (200, 404, 403, 403, 403)),
    ('supprimer un rôle', 'delete', 'roles/{jetable}/', None, (204, 404, 403, 403, 403)),
    ('constats : lire', 'get', 'accessreview/constats/', None, (200, 200, 403, 403, 403)),
    ('constats : revus', 'post', 'accessreview/constats/', None, (200, 200, 403, 403, 403)),
    ('accès d\'urgence donnés', 'get', 'identity/break-glass/', None, (200, 200, 403, 403, 403)),
]
DIRECTEUR, AUTRE_SOCIETE, PORTAIL, SUSPENDUE, REDUIT = range(5)


@override_settings(PUBLIC_BASE_URL='https://erp.exemple.ma')
class _Societe(TestCase):
    """Une société, une voisine, et la vraie connexion."""
    maxDiff = None

    def setUp(self):
        cache.clear()
        self.debit = mock.patch('authentication.throttles.LoginRateThrottle.allow_request',
                                return_value=True)
        self.debit.start()
        self.addCleanup(self.debit.stop)
        self.co = Company.objects.create(nom='Matrice', slug='matrice')
        self.ailleurs = Company.objects.create(nom='Ailleurs', slug='ailleurs')
        self.patron = self._compte('patron', DIRECTEUR_PERMISSIONS, nom='Directeur')
        self.second = self._compte('second', role=self.patron.role)
        self.cible = self._compte('cible', ['crm_voir'])
        magasin = self._role('Magasin', ['stock_voir'])
        self.libre = self._role('Libre', ['stock_voir'])
        invitee = User.objects.create_user(
            username='invitee', email='invitee@x.ma', company=self.co, role=magasin)
        LienMotDePasse.objects.create(
            company=self.co, user=invitee, token_hash='x', nature=LienMotDePasse.INVITATION,
            adresse=invitee.email, role=magasin, expire_le=timezone.now() + timedelta(days=7))
        seance = UserSession.objects.create(user=self.cible, company=self.co, jti='cible-tel')
        retenu = TrustedDevice.objects.create(
            user=self.cible, company=self.co, device_fingerprint='cible-retenu',
            approuve_le=timezone.now(), expire_le=timezone.now() + timedelta(days=30))
        vierge = self._compte('vierge', role=self.libre)
        self.ids = {'vierge': vierge.pk, 'cible': self.cible.pk, 'invitee': invitee.pk, 'magasin': magasin.pk,
                    'jetable': self._role('Jetable', ['stock_voir']).pk, 'seance': seance.pk, 'retenu': retenu.pk}

    def _role(self, nom, codes, company=None):
        return Role.objects.create(
            company=company or self.co, nom=nom, permissions=list(codes))

    def _compte(self, username, codes=(), nom=None, company=None, role=None, **plus):
        return User.objects.create_user(
            username=username, password=MDP, company=company or self.co,
            role=role or self._role(nom or username, codes, company), **plus)

    def _entrer(self, compte):
        api = APIClient()
        resp = api.post('/api/django/token/', {
            'username': compte.username, 'password': MDP}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return api


class MatriceAccesTests(_Societe):
    def _jouer(self, api, attendus, apres=None):
        """Rejoue toutes les routes ; chacune repart de la même base."""
        obtenus, voulus = {}, {}
        for (nom, methode, adresse, corps, _), attendu in zip(MATRICE, attendus):
            corps = {c: self.ids['magasin'] if v == '{magasin}' else v
                     for c, v in corps.items()} if corps else None
            repere = transaction.savepoint()
            resp = getattr(api, methode)(
                A + adresse.format(**self.ids), corps, format='json')
            obtenus[nom], voulus[nom] = resp.status_code, attendu
            if apres is not None:
                apres(nom, resp)
            transaction.savepoint_rollback(repere)
        self.assertEqual(obtenus, voulus)

    def _colonne(self, rang):
        return [ligne[4][rang] for ligne in MATRICE]

    def _partout(self, code):
        return [code] * len(MATRICE)

    def test_directeur_de_la_societe(self):
        self._jouer(self._entrer(self.patron), self._colonne(DIRECTEUR))

    def test_sans_connexion(self):
        self._jouer(APIClient(), self._partout(401))

    def test_directeur_d_une_autre_societe(self):
        """Il n'atteint aucun objet d'ici, et rien d'ici n'est nommé."""
        voisin = self._compte('voisin', DIRECTEUR_PERMISSIONS, nom='Directeur',
                              company=self.ailleurs)

        def rien_d_ici(nom, resp):
            for texte in ('cible', 'invitee', 'Magasin', 'patron'):
                self.assertNotIn(texte, resp.content.decode(), nom)
        self._jouer(self._entrer(voisin), self._colonne(AUTRE_SOCIETE), rien_d_ici)

    def test_compte_portail(self):
        client = self._compte('client_portail', ['portail_client_acces'], portee='portail_client')
        self._jouer(self._entrer(client), self._colonne(PORTAIL))

    def test_compte_desactive_apres_la_connexion(self):
        api = self._entrer(self.patron)
        resp = self._entrer(self.second).patch(
            f'{A}users/{self.patron.pk}/', {'is_active': False}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self._jouer(api, self._partout(401))

    def test_acces_termine_apres_la_connexion(self):
        api = self._entrer(self.patron)
        User.objects.filter(pk=self.patron.pk).update(
            acces_jusquau=timezone.localdate() - timedelta(days=1))
        self._jouer(api, self._partout(401))

    def test_societe_suspendue_apres_la_connexion(self):
        """Seuls ses propres appareils restent lisibles et fermables."""
        api = self._entrer(self.patron)
        self.co.statut = Company.STATUT_SUSPENDU
        self.co.save()
        self._jouer(api, self._colonne(SUSPENDUE))

    def test_role_reduit_apres_la_connexion(self):
        """Un autre rôle donné, ou son propre rôle vidé : l'effet est immédiat."""
        def autre_role():
            return f'{A}users/{self.patron.pk}/', {'role': self.libre.pk}

        def role_reduit():
            return f'{A}roles/{self.patron.role_id}/', {'permissions': ['crm_voir']}
        api, second = self._entrer(self.patron), self._entrer(self.second)
        for geste in (autre_role, role_reduit):
            with self.subTest(geste=geste.__name__):
                if geste is role_reduit:
                    # ``second`` garde le sien : le dernier Directeur est gardé.
                    User.objects.filter(pk=self.second.pk).update(
                        role=self._role('Direction', DIRECTEUR_PERMISSIONS))
                repere = transaction.savepoint()
                resp = second.patch(*geste(), format='json')
                self.assertEqual(resp.status_code, 200, resp.data)
                self._jouer(api, self._colonne(REDUIT))
                transaction.savepoint_rollback(repere)

    def test_rien_ne_s_ecrit_chez_l_autre_societe(self):
        """Les gestes permis au voisin restent dans SA société."""
        voisin = self._compte('voisin', DIRECTEUR_PERMISSIONS, nom='Directeur',
                              company=self.ailleurs)
        api = self._entrer(voisin)
        role = api.post(f'{A}roles/', {'nom': 'Neuf', 'permissions': ['crm_voir'],
                                       'company': self.co.pk}, format='json')
        self.assertIn(role.status_code, (201, 400), role.data)
        self.assertFalse(Role.objects.filter(company=self.co, nom='Neuf').exists())
        self.assertEqual(api.post(f'{A}accessreview/constats/').status_code, 200)
        self.assertFalse(SettingsAuditLog.objects.filter(
            company=self.co, field='constats:revus').exists())

    def test_la_double_verification_d_autrui_se_lit_avec_le_droit_de_gerer(self):
        User.objects.filter(pk=self.cible.pk).update(totp_enabled=True)
        lecteur = self._compte('lecteur', ['users_voir', 'crm_voir'], role_legacy='responsable')
        gerant = self._compte('gerant', ['users_voir', 'users_gerer', 'crm_voir'],
                              role_legacy='responsable')
        for compte, vu in ((lecteur, None), (gerant, True)):
            with self.subTest(compte=compte.username):
                fiche = self._entrer(compte).get(f'{A}users/{self.cible.pk}/')
                self.assertEqual((fiche.status_code, fiche.data['totp_enabled']), (200, vu))


class JetonsEtLiensTests(_Societe):
    """Durée, usage unique et fin de chaque jeton ou lien remis à une personne."""

    OUBLI = f'{A}auth/mot-de-passe-oublie/'
    NEUF = 'Panneaux-du-toit-2028'

    def _moi(self, api):
        return api.get(f'{A}auth/me/').status_code

    def _rafraichir(self, api):
        return api.post(f'{A}auth/token/refresh/').status_code

    def _lien(self, compte, nature=LienMotDePasse.OUBLI, duree=liens.DUREE):
        return liens.creer_lien(compte, nature, duree)

    def _etat(self, jeton):
        return APIClient().post(
            f'{self.OUBLI}lien/', {'jeton': jeton}, format='json').data['etat']

    def _choisir(self, jeton):
        return APIClient().post(f'{self.OUBLI}choisir/', {
            'jeton': jeton, 'mot_de_passe': self.NEUF}, format='json').status_code

    def _modifier(self, compte, **champs):
        resp = self.chef.patch(f'{A}users/{compte.pk}/', champs, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def setUp(self):
        super().setUp()
        self.chef = self._entrer(self.patron)
        User.objects.filter(pk=self.cible.pk).update(email='cible@x.ma')
        self.cible.refresh_from_db()

    def test_duree_des_jetons_de_seance(self):
        """Accès 30 minutes ; séance 7 jours depuis la connexion, sans prolongation."""
        api = self._entrer(self.cible)
        acces = AccessToken(api.cookies['access_token'].value)
        suite = RefreshToken(api.cookies['refresh_token'].value)
        self.assertEqual(acces['exp'] - acces['iat'], 30 * 60)
        self.assertEqual(suite['exp'] - suite['iat'], 7 * 24 * 3600)
        self.assertEqual(self._rafraichir(api), 200)
        self.assertEqual(
            RefreshToken(api.cookies['refresh_token'].value)['exp'], suite['exp'])
        for cookie, jeton, appel in (
                ('access_token', acces, self._moi), ('refresh_token', suite, self._rafraichir)):
            jeton.set_exp(lifetime=-timedelta(seconds=1))
            api.cookies[cookie] = str(jeton)
            self.assertEqual(appel(api), 401, cookie)

    def test_les_jetons_de_seance_finissent_avec_le_mot_de_passe_ou_le_compte(self):
        """Gérant qui réinitialise, lien utilisé, compte désactivé puis rouvert."""
        def reinitialise():
            self.assertEqual(self.chef.post(
                f'{A}users/{self.cible.pk}/reinitialiser-mot-de-passe/',
                {'password': self.NEUF}, format='json').status_code, 200)

        def par_lien():
            self.assertEqual(self._choisir(self._lien(self.cible)), 200)

        def desactive_puis_rouvert():
            for actif in (False, True):
                self._modifier(self.cible, is_active=actif)
        for geste in (reinitialise, par_lien, desactive_puis_rouvert):
            with self.subTest(geste=geste.__name__):
                repere = transaction.savepoint()
                api = self._entrer(self.cible)
                self.assertEqual(self._moi(api), 200)
                geste()
                self.assertEqual((self._moi(api), self._rafraichir(api)), (401, 401))
                transaction.savepoint_rollback(repere)

    def test_un_changement_de_role_garde_la_seance_avec_les_nouveaux_droits(self):
        api = self._entrer(self.cible)
        self._modifier(self.cible, role=self.libre.pk)
        for _ in range(2):  # le jeton en main, puis le jeton rafraîchi
            self.assertEqual(api.get(f'{A}auth/me/').data['permissions'], ['stock_voir'])
            self.assertEqual(self._rafraichir(api), 200)

    def test_duree_et_usage_unique_des_liens(self):
        for nature, duree in ((LienMotDePasse.OUBLI, liens.DUREE),
                              (LienMotDePasse.INVITATION, invitations.DUREE)):
            with self.subTest(nature=nature):
                repere = transaction.savepoint()
                jeton = self._lien(self.cible, nature, duree)
                for ecart, etat in ((-60, 'valide'), (60, 'expire')):
                    with mock.patch('authentication.lien_mot_de_passe.timezone.now',
                                    return_value=timezone.now() + duree + timedelta(seconds=ecart)):
                        self.assertEqual(self._etat(jeton), etat)
                self.assertEqual([self._choisir(jeton), self._choisir(jeton)], [200, 404])
                self.assertEqual(self._etat(jeton), 'utilise')
                transaction.savepoint_rollback(repere)
        self.assertEqual((liens.DUREE, invitations.DUREE),
                         (timedelta(minutes=30), timedelta(days=7)))

    def test_ce_qui_ferme_un_lien_de_mot_de_passe(self):
        """Par les vraies routes ; « inconnu » ne nomme même plus le compte."""
        def change_par_la_personne():
            self.assertEqual(self._entrer(self.cible).post(
                f'{A}auth/change-password/',
                {'current_password': MDP, 'new_password': self.NEUF},
                format='json').status_code, 200)

        def reinitialise_par_un_gerant():
            self.assertEqual(self.chef.post(
                f'{A}users/{self.cible.pk}/reinitialiser-mot-de-passe/',
                {'password': self.NEUF}, format='json').status_code, 200)

        def autre_lien_utilise():
            self.assertEqual(self._choisir(self._lien(self.cible)), 200)

        def adresse_changee():
            self._modifier(self.cible, email='autre@x.ma')

        def desactive():
            self._modifier(self.cible, is_active=False)

        def desactive_puis_rouvert():
            for actif in (False, True):
                self._modifier(self.cible, is_active=actif)

        def ferme_hors_de_l_ecran():
            # Portail, annuaire, comptes dormants, /admin/ : même fonction.
            for actif in (False, True):
                basculer_acces_comptes(actif, company=self.co, pk=self.cible.pk)

        def acces_termine():
            User.objects.filter(pk=self.cible.pk).update(
                acces_jusquau=timezone.localdate() - timedelta(days=1))

        def devenu_directeur():
            self._modifier(self.cible, role=self.patron.role_id)

        def societe_suspendue():
            self.co.statut = Company.STATUT_SUSPENDU
            self.co.save()
        for geste, oubli, invitation in (
                (change_par_la_personne, 'expire', 'expire'),
                (reinitialise_par_un_gerant, 'expire', 'expire'),
                (autre_lien_utilise, 'expire', 'expire'), (adresse_changee, 'expire', 'expire'),
                (desactive, 'inconnu', 'inconnu'), (desactive_puis_rouvert, 'expire', 'expire'),
                (ferme_hors_de_l_ecran, 'expire', 'expire'),
                (acces_termine, 'inconnu', 'inconnu'),
                # Le rôle a changé : l'invitation est finie pour tout nouveau rôle.
                (devenu_directeur, 'inconnu', 'expire'),
                (societe_suspendue, 'inconnu', 'inconnu')):
            for nature, etat in ((LienMotDePasse.OUBLI, oubli),
                                 (LienMotDePasse.INVITATION, invitation)):
                with self.subTest(geste=geste.__name__, nature=nature):
                    cache.clear()  # la limite par adresse a son propre essai
                    repere = transaction.savepoint()
                    self.cible.refresh_from_db()
                    jeton = self._lien(self.cible, nature)
                    self.assertEqual(self._etat(jeton), 'valide')
                    geste()
                    self.assertEqual((self._etat(jeton), self._choisir(jeton)), (etat, 404))
                    transaction.savepoint_rollback(repere)
                    self.co.refresh_from_db()

    def test_un_appareil_retenu_dure_trente_jours_et_finit_avec_le_mot_de_passe(self):
        """L'appareil en main reste retenu quand la personne change le sien."""
        def retenir(nom):
            TrustedDevice.objects.create(
                user=self.cible, company=self.co, device_fingerprint=nom,
                approuve_le=timezone.now(), expire_le=timezone.now() + timedelta(days=30))

        def retenus():
            return [nom for nom in ('ici', 'ailleurs')
                    if TrustedDevice.is_trusted(self.cible, nom)]

        def par_la_personne():
            api = self._entrer(self.cible)
            api.cookies['device_trust_id'] = 'ici'
            self.assertEqual(api.post(
                f'{A}auth/change-password/',
                {'current_password': MDP, 'new_password': self.NEUF},
                format='json').status_code, 200)

        def par_un_gerant():
            self.assertEqual(self.chef.post(
                f'{A}users/{self.cible.pk}/reinitialiser-mot-de-passe/',
                {'password': self.NEUF}, format='json').status_code, 200)

        def par_un_lien():
            self.assertEqual(self._choisir(self._lien(self.cible)), 200)

        def appareils_fermes():
            self.assertEqual(self.chef.post(
                f'{A}users/{self.cible.pk}/fermer-appareils/').status_code, 200)

        def desactive():
            self._modifier(self.cible, is_active=False)
        self.assertEqual(DUREE_CONFIANCE_JOURS, 30)
        for geste, restants in ((par_la_personne, ['ici']), (par_un_gerant, []), (par_un_lien, []),
                                (appareils_fermes, []), (desactive, [])):
            with self.subTest(geste=geste.__name__):
                repere = transaction.savepoint()
                retenir('ici')
                retenir('ailleurs')
                self.assertEqual(retenus(), ['ici', 'ailleurs'])
                geste()
                self.assertEqual(retenus(), restants)
                transaction.savepoint_rollback(repere)

    def test_codes_de_secours_et_appareil_retenu_suivent_la_personne(self):
        """Ni un rôle ni un mot de passe ne les change ; ils n'ouvrent rien
        seuls, et rien du tout sur un compte fermé."""
        secret, codes = pyotp.random_base32(), ['SECOURS-1', 'SECOURS-2']
        CompanyProfile.objects.update_or_create(
            company=self.co, defaults={'allow_device_trust': True})
        User.objects.filter(pk=self.cible.pk).update(
            totp_enabled=True, totp_secret=secret,
            totp_recovery_codes=[make_password(c) for c in codes])

        def entrer(mdp, code=None, cookie=None):
            api = APIClient()
            if cookie:
                api.cookies['device_trust_id'] = cookie
            corps = {'username': 'cible', 'password': mdp, **({'otp': code} if code else {})}
            return api.post(f'{A}token/', corps, format='json').status_code
        self._modifier(self.cible, role=self.libre.pk)
        self.assertEqual(entrer(MDP, cookie='cible-retenu'), 200)
        self.assertEqual((entrer(MDP), entrer('faux', codes[0])), (401, 401))
        self.cible.refresh_from_db()
        self.cible.set_password(self.NEUF)
        self.cible.save()
        self.assertEqual(entrer(self.NEUF, codes[0]), 200)
        User.objects.filter(pk=self.cible.pk).update(is_active=False)
        self.assertEqual(entrer(self.NEUF, codes[1]), 401)


class EntreeSelonLEtatTests(_Societe):
    """Entrer, prolonger sa séance, lire son profil : selon l'état du compte."""

    PROLONGER = ('auth/token/refresh/', 'token/refresh/')

    def _reponses(self, compte, apres=None, api=None):
        """(connexion, prolongation par cookie, par corps, profil)."""
        if compte is not None:
            api = self._entrer(compte)
        jeton = api.cookies['refresh_token'].value if compte is not None else 'x'
        if apres is not None:
            apres()
        profil = api.get(f'{A}auth/me/').status_code
        corps = APIClient().post(
            f'{A}token/refresh/', {'refresh': jeton}, format='json').status_code
        # Une séance à part pour le cookie : chaque jeton ne tourne qu'une fois.
        api.cookies['refresh_token'] = self.second_jeton if compte is not None else 'x'
        cookie = api.post(f'{A}auth/token/refresh/').status_code
        connexion = APIClient().post(f'{A}token/', {
            'username': getattr(compte, 'username', 'personne'), 'password': MDP},
            format='json').status_code
        return connexion, cookie, corps, profil

    def _pour(self, compte, apres=None):
        self.second_jeton = self._entrer(compte).cookies['refresh_token'].value
        return self._reponses(compte, apres)

    def test_sans_connexion(self):
        self.assertEqual(self._reponses(None, api=APIClient()), (401, 401, 401, 401))

    def test_compte_portail(self):
        client = self._compte('client_portail', ['portail_client_acces'], portee='portail_client')
        self.assertEqual(self._pour(client), (200, 200, 200, 200))

    def test_compte_desactive(self):
        def desactive():
            User.objects.filter(pk=self.cible.pk).update(is_active=False)
        self.assertEqual(self._pour(self.cible, desactive), (401, 401, 401, 401))

    def test_acces_termine(self):
        def termine():
            User.objects.filter(pk=self.cible.pk).update(
                acces_jusquau=timezone.localdate() - timedelta(days=1))
        self.assertEqual(self._pour(self.cible, termine), (401, 401, 401, 401))

    def test_societe_suspendue(self):
        """Le profil reste lisible : c'est lui qui dit pourquoi tout s'arrête."""
        def suspendue():
            self.co.statut = Company.STATUT_SUSPENDU
            self.co.save()
        self.assertEqual(self._pour(self.cible, suspendue), (400, 403, 403, 200))

    def test_un_voisin_ne_lit_que_son_profil(self):
        voisin = self._compte('voisin', ['crm_voir'], company=self.ailleurs)
        self.assertEqual(self._pour(voisin), (200, 200, 200, 200))
        self.assertEqual(self._entrer(voisin).get(f'{A}auth/me/').data['username'], 'voisin')


class DebitEtDiscretionTests(_Societe):
    """Les routes ouvertes à tous : combien d'essais, et rien sur les comptes."""

    OUBLI = f'{A}auth/mot-de-passe-oublie/'

    def _poster(self, chemin, corps, ip='10.1.0.1'):
        return APIClient().post(A + chemin, corps, format='json', REMOTE_ADDR=ip)

    def test_connexion_au_plus_cinq_essais_par_minute_et_par_adresse(self):
        self.debit.stop()
        codes = [self._poster('token/', {'username': nom, 'password': 'faux'}).status_code
                 for nom in ('cible', 'personne', 'cible', 'x', 'y', 'cible', 'personne')]
        ailleurs = self._poster('token/', {'username': 'cible', 'password': MDP}, '10.1.0.2')
        self.assertEqual(codes, [401] * 5 + [429] * 2)
        refus = self._poster('token/', {'username': 'cible', 'password': MDP})
        self.assertEqual(refus.status_code, 429)
        self.assertTrue(1 <= int(refus['Retry-After']) <= 60, refus['Retry-After'])
        self.assertEqual(ailleurs.status_code, 200)

    def test_oubli_et_invitation_trente_appels_par_heure_et_par_adresse(self):
        """Le lien d'une invitation s'accepte par la même route : une seule limite."""
        jeton = liens.creer_lien(self.cible, LienMotDePasse.INVITATION, invitations.DUREE)
        appels = [
            ('auth/mot-de-passe-oublie/', {'identifiant': 'cible'}),
            ('auth/mot-de-passe-oublie/lien/', {'jeton': 'essai'}),
            ('auth/mot-de-passe-oublie/choisir/', {'jeton': 'essai', 'mot_de_passe': MDP}),
        ]
        with mock.patch('authentication.tasks.envoyer_lien_mot_de_passe_task.delay'):
            codes = [self._poster(*appels[n % 3]).status_code for n in range(30)]
            self.assertNotIn(429, codes)
            for chemin, corps in appels + [
                    ('auth/mot-de-passe-oublie/choisir/', {'jeton': jeton, 'mot_de_passe': MDP})]:
                refus = self._poster(chemin, corps)
                self.assertEqual(refus.status_code, 429, chemin)
                # L'attente que l'écran dit : au plus l'heure de la limite.
                self.assertTrue(1 <= int(refus['Retry-After']) <= 3600, chemin)
            self.assertEqual(self._poster(*appels[0], ip='10.1.0.2').status_code, 200)

    @staticmethod
    def _lisible(resp):
        """Tout ce que l'appelant reçoit, sauf le numéro tiré au sort de l'appel."""
        corps = resp.json()
        corps.get('error', {}).pop('request_id', None)
        return resp.status_code, corps, sorted(resp.cookies)

    def _comptes_de_toutes_sortes(self):
        """Un identifiant inconnu d'abord, puis chaque état qu'un compte peut avoir."""
        self._compte('ferme', role=self.libre, email='f@x.ma', is_active=False)
        self._compte('fini', role=self.libre, email='g@x.ma',
                     acces_jusquau=timezone.localdate() - timedelta(days=1))
        self._compte('verrouille', role=self.libre, email='h@x.ma',
                     locked_until=timezone.now() + timedelta(hours=1))
        self._compte('voisin', ['crm_voir'], company=self.ailleurs, email='i@x.ma')
        self.ailleurs.statut = Company.STATUT_SUSPENDU
        self.ailleurs.save()
        return ['personne', 'cible', 'invitee', 'patron', 'ferme', 'fini', 'verrouille', 'voisin']

    def test_un_mauvais_mot_de_passe_ne_dit_rien_du_compte(self):
        reponses = {nom: self._poster('token/', {'username': nom, 'password': 'faux'})
                    for nom in self._comptes_de_toutes_sortes()}
        attendu = self._lisible(reponses['personne'])
        self.assertEqual(attendu[0], 401)
        for nom, resp in reponses.items():
            self.assertEqual(self._lisible(resp), attendu, nom)

    def test_un_compte_verrouille_repond_dans_le_meme_temps(self):
        """Un seul calcul de mot de passe, verrouillé ou non : la durée ne dit rien."""
        for nom in self._comptes_de_toutes_sortes():
            with self.subTest(nom=nom), mock.patch.object(
                    type(get_hasher()), 'encode', autospec=True,
                    side_effect=type(get_hasher()).encode) as calcul:
                self._poster('token/', {'username': nom, 'password': 'faux'})
                self.assertEqual(calcul.call_count, 1)

    def test_la_demande_de_lien_ne_dit_rien_du_compte(self):
        with mock.patch('authentication.tasks.envoyer_lien_mot_de_passe_task.delay'):
            reponses = [self._poster('auth/mot-de-passe-oublie/', {'identifiant': nom})
                        for nom in self._comptes_de_toutes_sortes()]
        self.assertEqual(reponses[0].status_code, 200)
        for resp in reponses:
            self.assertEqual(self._lisible(resp), self._lisible(reponses[0]))

    def test_inviter_une_adresse_d_une_autre_societe_ne_le_dit_pas(self):
        self._compte('voisin', ['crm_voir'], company=self.ailleurs, email='partagee@x.ma')
        api = self._entrer(self.patron)
        reponses = [api.post(f'{A}users/inviter/', {
            'email': adresse, 'role': self.libre.pk}, format='json')
            for adresse in ('partagee@x.ma', 'jamais-vue@x.ma')]
        self.assertEqual([r.status_code for r in reponses], [201, 201])
        self.assertNotIn('voisin', reponses[0].content.decode())


class PeutSeConnecterTests(_Societe):
    """La règle publique, état par état : sur un compte, et en requête."""

    def _dit(self, compte, attendu):
        compte = User.objects.get(pk=compte.pk)
        self.assertIs(peut_se_connecter(compte), attendu)
        self.assertIs(peuvent_se_connecter().filter(pk=compte.pk).exists(), attendu)
        de_la_societe = peuvent_se_connecter(User.objects.filter(company=self.co))
        self.assertIs(de_la_societe.filter(pk=compte.pk).exists(), attendu)

    def _cible(self, **champs):
        User.objects.filter(pk=self.cible.pk).update(**champs)
        return self.cible

    def test_compte_actif(self):
        self._dit(self.cible, True)

    def test_compte_desactive(self):
        self._dit(self._cible(is_active=False), False)

    def test_acces_termine_hier(self):
        self._dit(self._cible(acces_jusquau=timezone.localdate() - timedelta(days=1)), False)

    def test_dernier_jour_d_acces(self):
        self._dit(self._cible(acces_jusquau=timezone.localdate()), True)

    def test_acces_qui_finit_demain(self):
        self._dit(self._cible(acces_jusquau=timezone.localdate() + timedelta(days=1)), True)

    def test_desactive_avec_un_acces_encore_ouvert(self):
        self._dit(self._cible(
            is_active=False, acces_jusquau=timezone.localdate() + timedelta(days=1)), False)

    def test_bloque_pour_quinze_minutes(self):
        """Le blocage finit seul : la personne garde son travail et ses messages."""
        self._dit(self._cible(locked_until=timezone.now() + timedelta(minutes=15)), True)

    def test_invite_sans_mot_de_passe(self):
        self._dit(User.objects.get(pk=self.ids['invitee']), True)

    def test_personne(self):
        self.assertIs(peut_se_connecter(None), False)
        self.assertIs(peut_se_connecter(AnonymousUser()), False)

    def test_un_administrateur_a_l_acces_termine_n_est_plus_propose(self):
        """Ceux que l'application prévient ou nomme comme administrateurs."""
        self.assertIn(self.second, User.admins_actifs_qs(self.co))
        User.objects.filter(pk=self.second.pk).update(
            acces_jusquau=timezone.localdate() - timedelta(days=1))
        self.assertNotIn(self.second, User.admins_actifs_qs(self.co))

    def test_l_organigramme_ne_montre_plus_un_acces_termine(self):
        from apps.roles.selectors import organisation_societe

        def montre():
            return 'second' in str(organisation_societe(self.co))
        self.assertTrue(montre())
        User.objects.filter(pk=self.second.pk).update(
            acces_jusquau=timezone.localdate() - timedelta(days=1))
        self.assertFalse(montre())
