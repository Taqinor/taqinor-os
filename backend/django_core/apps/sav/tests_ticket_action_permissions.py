"""Verrouille la correspondance entre le kwarg ``permission_classes`` de chaque
``@action`` de ``TicketViewSet`` et le tier réellement appliqué par
``get_permissions()``.

Contexte du bug : ``TicketViewSet.get_permissions()`` est une surcharge qui
n'inspecte PAS ``self.permission_classes`` — elle branche sur ``self.action``
via des listes en dur. Toute ``@action`` décorée avec ``permission_classes=[…]``
mais ABSENTE de ces listes retombe silencieusement sur ``IsAdminRole`` (plus
restrictif que voulu — le kwarg du décorateur devient du code mort).

Le test central lit dynamiquement le ``permission_classes`` déclaré par chaque
``@action`` et vérifie que ``get_permissions()`` renvoie EXACTEMENT le même tier
— donc il attrape aussi toute future ``@action`` ajoutée sans mise à jour de
``get_permissions()``.
"""
import inspect
import itertools

from django.test import TestCase

from apps.sav.views import TicketViewSet


def _action_methods():
    """Toutes les méthodes ``@action`` de TicketViewSet (marquées par DRF avec
    un attribut ``mapping``) portant un ``permission_classes`` explicite."""
    out = {}
    for name, method in inspect.getmembers(TicketViewSet, inspect.isfunction):
        if not hasattr(method, 'mapping'):
            continue  # pas une @action
        declared = (getattr(method, 'kwargs', {}) or {}).get('permission_classes')
        if declared:
            out[name] = declared
    return out


def _nom(droit):
    """Nom du droit ; « A OU B » (``OperandHolder``) donne ses deux noms."""
    if hasattr(droit, 'op1'):
        return (_nom(droit.op1), type(droit).__name__, _nom(droit.op2))
    return type(droit).__name__


def _tiers(action):
    view = TicketViewSet()
    view.action = action
    return [type(p).__name__ for p in view.get_permissions()]


def _tier_name(action):
    # ACSV62 : le premier garde est le palier ``sav_*`` ; un droit métier
    # (``DroitDeLaGrille``) peut s'y ajouter derrière.
    perms = _tiers(action)
    assert perms, f"{action}: aucune permission"
    return perms[0]


class TicketActionPermissionTierTests(TestCase):
    def test_get_permissions_honors_every_action_decorator(self):
        """Chaque @action doit obtenir, via get_permissions(), le MÊME tier que
        son décorateur permission_classes déclare (jamais un IsAdminRole subi)."""
        decorated = _action_methods()
        self.assertTrue(decorated, "aucune @action détectée — test cassé ?")
        for name, declared in decorated.items():
            with self.subTest(action=name):
                # ex. [HasPermissionOrLegacy_sav_gerer] ; ASEC50 : la garde
                # de la grille s'ajoute (reaffecter-equipe → sav_reassign).
                expected = [c.__name__ for c in declared]
                actual = _tiers(name)
                self.assertEqual(
                    actual, expected,
                    f"@action '{name}' déclare {expected} mais get_permissions() "
                    f"renvoie {actual} — ajoute '{name}' au bon bucket de "
                    f"TicketViewSet.get_permissions().")

    def test_chaque_action_du_sav_applique_son_droit_declare(self):
        """Même règle pour TOUS les viewsets du SAV : le droit atteint est
        celui que l'action déclare."""
        from apps.sav import maintenance, views
        vues = [v for module in (views, maintenance)
                for _, v in inspect.getmembers(module, inspect.isclass)
                if v.__module__ == module.__name__ and hasattr(v, 'get_extra_actions')]
        vus = set()
        for vue in vues:
            for action in vue.get_extra_actions():
                declare = action.kwargs.get('permission_classes')
                if not declare:
                    continue
                instance = vue()
                instance.action = action.__name__
                with self.subTest(vue=vue.__name__, action=action.__name__):
                    declares = [_nom(c()) for c in declare]
                    atteints = [_nom(p) for p in instance.get_permissions()]
                    self.assertEqual(atteints[:len(declares)], declares)
                    # Seul ajout admis : un droit de la grille, plus strict.
                    for ajout in atteints[len(declares):]:
                        self.assertTrue(str(ajout).startswith('DroitDeLaGrille_'), ajout)
                vus.add((vue.__name__, action.__name__))
        for attendu in (('ContratMaintenanceViewSet', 'rapport_pdf'),
                        ('EquipementViewSet', 'downtime'),
                        ('EquipementViewSet', 'cloturer_downtime'),
                        ('EquipementViewSet', 'releves_compteur')):
            self.assertIn(attendu, vus)

    def test_alarme_resolue_exige_sav_gerer(self):
        from rest_framework.test import APIClient
        from apps.roles.models import Role
        from authentication.models import Company, CustomUser
        from apps.sav.models import AlarmeOnduleur
        company = Company.objects.create(nom='Alarme D9', slug='alarme-d9')
        alarme = AlarmeOnduleur.objects.create(company=company, code='E07')
        codes = {}
        for nom, droits in (
                ('sans', ['sav_voir', 'sav_probleme_gerer']),
                ('avec', ['sav_voir', 'sav_probleme_gerer', 'sav_gerer'])):
            user = CustomUser.objects.create_user(
                username=f'd9_{nom}', password='x', company=company,
                role_legacy='responsable', role=Role.objects.create(
                    company=company, nom=f'D9 {nom}', permissions=droits))
            api = APIClient()
            api.force_authenticate(user)
            codes[nom] = api.post(
                f'/api/django/sav/alarmes-onduleur/{alarme.pk}/resoudre/').status_code
        self.assertEqual(codes, {'sans': 403, 'avec': 200})

    def test_no_ticket_action_falls_through_to_admin(self):
        """Aucune @action de TicketViewSet n'est censée être admin-only : une
        qui retombe sur IsAdminRole trahit un oubli dans get_permissions()."""
        for name in _action_methods():
            with self.subTest(action=name):
                self.assertNotIn(
                    'IsAdminRole', _tiers(name),
                    f"@action '{name}' retombe sur IsAdminRole (oubli dans "
                    f"get_permissions()).")

    def test_previously_broken_actions_regression(self):
        """Régression explicite : ces endpoints déclaraient sav_gerer/sav_voir
        mais exigeaient IsAdminRole avant le correctif."""
        gerer = ['pieces_compatibles', 'premier_reponse', 'pieces',
                 'supprimer_piece', 'pieces_retirees', 'generer_facture',
                 'prets_equipement', 'retourner_pret', 'creer_lead', 'checklist']
        for name in gerer:
            with self.subTest(action=name):
                self.assertEqual(_tier_name(name), 'HasPermissionOrLegacy_sav_gerer')
        self.assertEqual(_tier_name('triage_ia'), 'HasPermissionOrLegacy_sav_voir')

    def test_destroy_stays_admin_only(self):
        self.assertEqual(_tier_name('destroy'), 'IsAdminRole')

    def test_delete_ticket_et_contrat_refuse_405(self):
        """ASUP21 — un ticket numéroté et un contrat de maintenance ne se
        suppriment plus (405, rien n'est détruit) ; le DELETE de l'action
        ``suivre`` (se désabonner) reste servi."""
        import datetime
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from apps.crm.models import Client
        from apps.roles import permissions_registre as registre
        from apps.roles.models import Role
        from apps.sav.models import ContratMaintenance, Ticket, TicketActivity
        from authentication.models import Company
        societe = Company.objects.create(nom='ASUP21', slug='asup21')
        role = Role.objects.create(company=societe, nom='Directeur',
                                   permissions=registre.DIRECTEUR_PERMISSIONS)
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='asup21-dir', password='x', company=societe, role=role))
        client = Client.objects.create(company=societe, nom='C')
        ticket = Ticket.objects.create(company=societe, reference='SAV-ASUP21',
                                       client=client, statut='resolu')
        TicketActivity.objects.create(company=societe, ticket=ticket,
                                      kind='note', body='Réglé')
        activites = TicketActivity.objects.filter(ticket=ticket).count()
        contrat = ContratMaintenance.objects.create(
            company=societe, client=client, date_debut=datetime.date(2026, 1, 1))
        r = api.delete(f'/api/django/sav/contrats-maintenance/{contrat.pk}/')
        self.assertEqual(r.status_code, 405)
        # Passe-outre du directeur (03/12/2026) : sans l'en-tête, son refus
        # devient un 409 marqué — et rien n'est détruit non plus.
        r = api.delete(f'/api/django/sav/tickets/{ticket.pk}/')
        self.assertEqual(r.status_code, 409, r.content[:200])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertTrue(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertEqual(
            TicketActivity.objects.filter(ticket=ticket).count(), activites)
        self.assertTrue(ContratMaintenance.objects.filter(pk=contrat.pk).exists())
        r = api.delete(f'/api/django/sav/tickets/{ticket.pk}/suivre/')
        self.assertEqual(r.status_code, 200, r.content[:200])

    def test_reads_stay_sav_voir(self):
        for name in ['historique', 'rapport_pdf', 'lien_client', 'similaires']:
            with self.subTest(action=name):
                self.assertEqual(_tier_name(name), 'HasPermissionOrLegacy_sav_voir')

    def test_lectures_sav_bornees_au_module(self):
        """APFS107 (C-APFS-080, D-APFS-4) — balai du routeur ``sav`` : la
        lecture ``list`` de CHAQUE vue est refusée à Admin RH et Commercial
        terrain (aucun code sav) ; Technicien, Commercial et Directeur
        (``sav_voir``) et le compte hérité lisent les 14 vues ouvertes."""
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        from apps.roles import permissions_registre as registre
        from apps.roles.models import Role
        from apps.sav.urls import router
        from authentication.models import Company
        from authentication.tests_asec11_responsable_module import (
            lectures_acceptees,
        )

        societe = Company.objects.create(nom='APFS107', slug='apfs107')
        User = get_user_model()

        def compte(nom, permissions):
            role = Role.objects.create(company=societe, nom=nom,
                                       permissions=list(permissions),
                                       est_systeme=False)
            return User.objects.create_user(
                username=f'apfs107-{nom}', password='x', company=societe,
                role=role, role_legacy='responsable')
        refuses = {nom: compte(nom, perms) for nom, perms in (
            ('admin_rh', registre.ADMIN_RH_PERMISSIONS),
            ('commercial_terrain', registre.COMMERCIAL_TERRAIN_PERMISSIONS))}
        admis = {nom: compte(nom, perms) for nom, perms in (
            ('technicien', registre.TECHNICIEN_PERMISSIONS),
            ('commercial', registre.COMMERCIAL_PERMISSIONS),
            ('directeur', registre.DIRECTEUR_PERMISSIONS))}
        admis['herite'] = User.objects.create_user(
            username='apfs107-herite', password='x', company=societe,
            role_legacy='responsable')
        vues = [vs for _prefixe, vs, _nom in router.registry]
        deja_fermees = {'TicketViewSet', 'EquipementViewSet', 'ProblemeViewSet'}
        ouvertes = [vs for vs in vues if vs.__name__ not in deja_fermees]
        self.assertEqual(len(ouvertes), 14, [vs.__name__ for vs in ouvertes])
        for (vue, nom), accepte in lectures_acceptees(vues, refuses).items():
            self.assertFalse(accepte, f'{vue} : lecture ouverte à {nom}')
        for (vue, nom), accepte in lectures_acceptees(ouvertes, admis).items():
            self.assertTrue(accepte, f'{vue} : lecture refusée à {nom}')
        for user, attendu in ((refuses['admin_rh'], 403),
                              (admis['technicien'], 200)):
            api = APIClient()
            api.force_authenticate(user)
            r = api.get('/api/django/sav/warranty-claims/')
            self.assertEqual(r.status_code, attendu, r.content[:200])

    def test_gestes_ventes_et_stock_exigent_leur_droit(self):
        """ACSV62 / D-ACSV-3 : en plus de ``sav_gerer``, facturer / devis exigent
        ``ventes_creer`` et tout mouvement de stock d'un ticket
        ``stock_mouvement`` (403 nommé, rien d'écrit)."""
        from decimal import Decimal

        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.crm.models import Client
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        from apps.sav.models import PieceConsommee, Ticket
        from apps.stock.models import Produit
        from authentication.models import Company

        User = get_user_model()
        societe = Company.objects.create(nom='ACSV62', slug='acsv62')
        client = Client.objects.create(company=societe, nom='C')
        ticket = Ticket.objects.create(
            company=societe, reference='SAV-ACSV62', client=client,
            couverture='facturable')
        produit = Produit.objects.create(
            company=societe, nom='Onduleur', sku='OND-ACSV62',
            prix_vente=Decimal('5000'), quantite_stock=Decimal('5'))

        def _api(nom, permissions):
            # Le test porte sur les DROITS, pas sur la portée : le marqueur
            # « records_scope_equipe » du Technicien masquerait le ticket (404).
            role = Role.objects.create(
                company=societe, nom=nom, permissions=[
                    p for p in permissions if not p.startswith('records_scope_')])
            user = User.objects.create_user(
                username=f'acsv62_{nom}', password='x', company=societe,
                role=role)
            api = APIClient()
            api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
            return api

        base = f'/api/django/sav/tickets/{ticket.pk}'
        technicien = _api('Technicien', [
            p for p in TECHNICIEN_PERMISSIONS if p != 'ventes_creer'])
        commercial = _api('Commercial', [
            p for p in TECHNICIEN_PERMISSIONS if p != 'stock_mouvement'
        ] + ['ventes_creer'])
        for porte in ('facturer', 'generer-facture', 'creer-devis'):
            r = _api_post(technicien, f'{base}/{porte}/', {})
            self.assertEqual(r.status_code, 403, (porte, r.data))
            self.assertEqual(r.data['code'], 'droit_manquant')
        r = _api_post(commercial, f'{base}/pieces/', {
            'produit': produit.pk, 'quantite': '1', 'decrement': True})
        self.assertEqual(r.status_code, 403, r.data)
        r = _api_post(commercial, f'{base}/pieces-retirees/', {
            'produit': produit.pk, 'quantite': '1',
            'destination': 'stock_occasion'})
        self.assertEqual(r.status_code, 403, r.data)
        r = _api_post(commercial, f'{base}/prets-equipement/', {
            'produit': produit.pk})
        self.assertEqual(r.status_code, 403, r.data)
        produit.refresh_from_db()
        self.assertEqual(produit.quantite_stock, Decimal('5'))
        r = _api_post(commercial, f'{base}/pieces/', {
            'produit': produit.pk, 'quantite': '1', 'decrement': False})
        self.assertEqual(r.status_code, 201, r.data)
        r = _api_post(technicien, f'{base}/pieces/', {
            'produit': produit.pk, 'quantite': '1', 'decrement': True})
        self.assertEqual(r.status_code, 201, r.data)
        piece = PieceConsommee.objects.get(ticket=ticket, stock_decremente=True)
        r = commercial.delete(f'{base}/pieces/{piece.pk}/')
        self.assertEqual(r.status_code, 403, r.data)
        produit.refresh_from_db()
        self.assertEqual(produit.quantite_stock, Decimal('4'))


def _api_post(api, url, corps):
    return api.post(url, corps, format='json')


# ── Le directeur peut tout (règle fondateur du 03/12/2026) ─────────────────
# ASUP21 reste la règle de l'équipe (405, mot pour mot). Le Directeur reçoit
# un 409 marqué et, avec l'en-tête, supprime le ticket ; une facture générée,
# une pièce sortie du stock (…) le retiennent pour tous.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


class SuppressionTicketPasseOutreTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        from apps.crm.models import Client
        from apps.roles import permissions_registre as registre
        from apps.roles.models import Role
        from authentication.models import Company
        self.societe = Company.objects.create(nom='PO-SAV', slug='po-sav')
        User = get_user_model()

        def compte(nom, permissions):
            role = Role.objects.create(company=self.societe, nom=nom,
                                       est_systeme=True,
                                       permissions=list(permissions))
            return User.objects.create_user(
                username=f'po-sav-{nom}', password='x', company=self.societe,
                role=role)
        self.directeur = compte('Directeur', registre.DIRECTEUR_PERMISSIONS)
        self.administrateur = compte('Administrateur',
                                     registre.ADMIN_PERMISSIONS)
        self.client_crm = Client.objects.create(company=self.societe, nom='C')
        self._numeros = itertools.count(1)

    def _api(self, user):
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _ticket(self, **champs):
        from apps.sav.models import Ticket, TicketActivity
        ticket = Ticket.objects.create(
            company=self.societe, client=self.client_crm,
            reference=f'SAV-PO-{next(self._numeros)}',
            statut='resolu', **champs)
        TicketActivity.objects.create(company=self.societe, ticket=ticket,
                                      kind='note', body='Réglé')
        return ticket

    @staticmethod
    def _lignes():
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def test_sans_entete_409_marque_pour_le_directeur_405_pour_les_autres(self):
        from apps.sav.models import Ticket
        ticket = self._ticket()
        url = f'/api/django/sav/tickets/{ticket.pk}/'
        r = self._api(self.directeur).delete(url)
        self.assertEqual(r.status_code, 409, r.content[:300])
        self.assertEqual(
            r.data['detail'],
            'Un ticket ne se supprime pas : clôturez-le ou annulez-le.')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn(ticket.reference, r.data['passe_outre_effet'])
        self.assertIn("du fil d'activité", r.data['passe_outre_effet'])
        r = self._api(self.administrateur).delete(url)
        self.assertEqual(r.status_code, 405, r.content[:300])
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertFalse(self._lignes().exists())

    def test_jeton_refuse_401_jamais_500(self):
        """Un jeton invalide ou expiré répond 401 sur toute route des tickets
        (liste, fiche, suppression, sous-route). DRF compose l'en-tête
        ``Allow`` AVANT d'authentifier, hors de son ``try`` : y lire
        l'utilisateur changeait ce 401 en 500 (fuzz de la file, 04/12/2026)."""
        from rest_framework.test import APIClient
        ticket = self._ticket()
        api = APIClient()
        api.raise_request_exception = False
        api.credentials(HTTP_AUTHORIZATION='Bearer pas-un-jeton')
        base = '/api/django/sav/tickets/'
        for methode, url in (('get', base), ('get', f'{base}{ticket.pk}/'),
                             ('delete', f'{base}{ticket.pk}/'),
                             ('get', f'{base}{ticket.pk}/historique/')):
            with self.subTest(methode=methode, url=url):
                r = getattr(api, methode)(url)
                self.assertEqual(r.status_code, 401, r.content[:200])

    def test_entete_et_directeur_supprime_et_journalise(self):
        from decimal import Decimal
        from apps.sav.models import (
            PieceConsommee, Ticket, TicketActivity, TicketFollower,
        )
        from apps.stock.models import Produit
        ticket = self._ticket()
        TicketFollower.objects.get_or_create(
            ticket=ticket, user=self.administrateur,
            defaults={'company': self.societe})
        produit = Produit.objects.create(
            company=self.societe, nom='Fusible', sku='FUS-PO-SAV',
            prix_vente=Decimal('10'), quantite_stock=Decimal('3'))
        prevue = PieceConsommee.objects.create(
            company=self.societe, ticket=ticket, produit=produit,
            quantite=Decimal('1'), stock_decremente=False)
        r = self._api(self.directeur).delete(
            f'/api/django/sav/tickets/{ticket.pk}/', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertFalse(TicketActivity.objects.filter(ticket_id=ticket.pk).exists())
        self.assertFalse(TicketFollower.objects.filter(ticket_id=ticket.pk).exists())
        self.assertFalse(PieceConsommee.objects.filter(pk=prevue.pk).exists())
        produit.refresh_from_db()
        self.assertEqual(produit.quantite_stock, Decimal('3'))
        ligne = self._lignes().get()
        self.assertIn(ticket.reference, ligne.detail)
        self.assertEqual(ligne.action, 'delete')
        self.assertEqual(ligne.user, self.directeur)

    def test_entete_et_autre_role_toujours_405(self):
        from apps.sav.models import Ticket
        ticket = self._ticket()
        r = self._api(self.administrateur).delete(
            f'/api/django/sav/tickets/{ticket.pk}/', **ENTETE)
        self.assertEqual(r.status_code, 405, r.content[:300])
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertFalse(self._lignes().exists())

    def test_facture_generee_retient_le_ticket_pour_tous(self):
        from apps.sav.models import Ticket
        ticket = self._ticket(facture_id_ext=987654)
        for entetes in ({}, ENTETE):
            r = self._api(self.directeur).delete(
                f'/api/django/sav/tickets/{ticket.pk}/', **entetes)
            self.assertEqual(r.status_code, 409, r.content[:300])
            self.assertNotIn('passe_outre', r.data)
            self.assertTrue(r.data['detail'].startswith(
                'Un ticket ne se supprime pas : clôturez-le ou annulez-le. '
                'Passe-outre impossible tant que ceci en dépend : '))
            self.assertIn('la facture n°987654', r.data['detail'])
        self.assertTrue(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertFalse(self._lignes().exists())

    def test_piece_sortie_du_stock_retient_le_ticket_pour_tous(self):
        from decimal import Decimal
        from apps.sav.models import PieceConsommee, Ticket
        from apps.stock.models import Produit
        ticket = self._ticket()
        produit = Produit.objects.create(
            company=self.societe, nom='Onduleur', sku='OND-PO-SAV',
            prix_vente=Decimal('5000'), quantite_stock=Decimal('4'))
        sortie = PieceConsommee.objects.create(
            company=self.societe, ticket=ticket, produit=produit,
            quantite=Decimal('1'), stock_decremente=True)
        r = self._api(self.directeur).delete(
            f'/api/django/sav/tickets/{ticket.pk}/', **ENTETE)
        self.assertEqual(r.status_code, 409, r.content[:300])
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('1 pièce sortie du stock', r.data['detail'])
        self.assertTrue(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertTrue(PieceConsommee.objects.filter(pk=sortie.pk).exists())
        self.assertFalse(self._lignes().exists())
