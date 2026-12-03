"""Passe-outre du directeur (règle fondateur du 03/12/2026) — le module commun.

Prouve la règle unique que toutes les gardes de gel réutilisent : qui est
Directeur, quand le passe-outre est accordé (en-tête ET Directeur), que le
refus est marqué pour un Directeur seulement, et que le geste accordé laisse
une ligne au journal d'activité.

Run :
    docker compose exec django_core python manage.py test \
        apps.audit.tests_passe_outre -v 2
"""
from itertools import count

from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.test import RequestFactory, TestCase

from authentication.models import Company
from core.conflit_etat import ConflitEtat
from apps.audit import passe_outre
from apps.audit.models import AuditLog

User = get_user_model()
_seq = count(1)


def _societe():
    societe, _ = Company.objects.get_or_create(
        slug='passe-outre-co', defaults={'nom': 'Passe-outre Co'})
    return societe


def _compte(societe, **champs):
    return User.objects.create_user(
        username=f'passe-outre-{next(_seq)}', password='x', company=societe,
        **champs)


def _avec_role(societe, permissions, nom):
    from apps.roles.models import Role
    role = Role.objects.create(
        company=societe, nom=f'{nom} {next(_seq)}', permissions=permissions)
    compte = _compte(societe)
    compte.role = role
    compte.save(update_fields=['role'])
    return compte


def _directeur(societe):
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    return _avec_role(societe, list(DIRECTEUR_PERMISSIONS), 'Directeur')


def _administrateur(societe):
    from apps.roles.permissions_registre import ADMIN_PERMISSIONS
    return _avec_role(societe, list(ADMIN_PERMISSIONS), 'Administrateur')


def _requete(compte, entete=None):
    extra = {} if entete is None else {'HTTP_X_TAQINOR_PASSE_OUTRE': entete}
    requete = RequestFactory().delete('/api/django/ventes/factures/1/', **extra)
    requete.user = compte
    return requete


class EstDirecteurTests(TestCase):
    def setUp(self):
        self.societe = _societe()

    def test_role_fin_directeur(self):
        self.assertTrue(passe_outre.est_directeur(_directeur(self.societe)))

    def test_administrateur_n_est_pas_directeur(self):
        # L'Administrateur porte ``roles_gerer`` mais pas le droit réservé au
        # Directeur : le passe-outre ne lui est pas ouvert.
        self.assertFalse(
            passe_outre.est_directeur(_administrateur(self.societe)))

    def test_responsable_herite_non(self):
        self.assertFalse(passe_outre.est_directeur(
            _compte(self.societe, role_legacy='responsable')))

    def test_proprietaire_herite_et_superuser(self):
        self.assertTrue(passe_outre.est_directeur(
            _compte(self.societe, role_legacy='admin')))
        self.assertTrue(passe_outre.est_directeur(
            _compte(self.societe, is_superuser=True)))

    def test_anonyme_et_absent(self):
        self.assertFalse(passe_outre.est_directeur(AnonymousUser()))
        self.assertFalse(passe_outre.est_directeur(None))


class AccordeTests(TestCase):
    def setUp(self):
        self.societe = _societe()
        self.directeur = _directeur(self.societe)
        self.responsable = _compte(self.societe, role_legacy='responsable')

    def test_sans_entete_le_gel_reste_la_regle_du_directeur(self):
        requete = _requete(self.directeur)
        self.assertFalse(passe_outre.demande(requete))
        self.assertFalse(passe_outre.accorde(requete))

    def test_entete_et_directeur(self):
        requete = _requete(self.directeur, 'directeur')
        self.assertTrue(passe_outre.demande(requete))
        self.assertTrue(passe_outre.accorde(requete))
        self.assertTrue(passe_outre.accorde(_requete(self.directeur, ' Directeur ')))

    def test_entete_sans_l_autorite(self):
        requete = _requete(self.responsable, 'directeur')
        self.assertTrue(passe_outre.demande(requete))
        self.assertFalse(passe_outre.accorde(requete))

    def test_autre_valeur_d_entete(self):
        for valeur in ('1', 'true', 'admin', ''):
            self.assertFalse(
                passe_outre.accorde(_requete(self.directeur, valeur)), valeur)

    def test_utilisateur_explicite_prime_sur_celui_de_la_requete(self):
        requete = _requete(self.responsable, 'directeur')
        self.assertTrue(passe_outre.accorde(requete, self.directeur))

    def test_sans_requete(self):
        self.assertFalse(passe_outre.accorde(None, self.directeur))


class RefusEtFranchirTests(TestCase):
    def setUp(self):
        self.societe = _societe()
        self.directeur = _directeur(self.societe)
        self.responsable = _compte(self.societe, role_legacy='responsable')

    def test_refus_marque_pour_le_directeur_seulement(self):
        corps = {'detail': 'Document figé.', 'code': 'fige'}
        pour_directeur = passe_outre.marquer(corps, _requete(self.directeur))
        self.assertEqual(pour_directeur['passe_outre'], 'directeur')
        self.assertEqual(pour_directeur['code'], 'fige')
        self.assertNotIn(
            'passe_outre', passe_outre.marquer(corps, _requete(self.responsable)))
        # Le corps reçu n'est jamais modifié en place.
        self.assertNotIn('passe_outre', corps)

    def test_effet_annonce_au_directeur_seulement(self):
        corps = {'detail': 'Cet acte est émis.'}
        effet = 'Le contrat sera réémis en version 3.'
        marque = passe_outre.marquer(corps, _requete(self.directeur), effet=effet)
        self.assertEqual(marque['passe_outre_effet'], effet)
        self.assertEqual(marque['detail'], 'Cet acte est émis.')
        equipe = passe_outre.marquer(corps, _requete(self.responsable), effet=effet)
        self.assertEqual(equipe, corps)
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir(corps, request=_requete(self.directeur),
                                 objet=self.societe, geste='Essai', effet=effet)
        self.assertEqual(
            str(refus.exception.detail['passe_outre_effet']), effet)

    def test_refus_d_un_texte_seul(self):
        exc = passe_outre.refus('Document figé.', _requete(self.directeur))
        self.assertIsInstance(exc, ConflitEtat)
        self.assertEqual(exc.status_code, 409)
        self.assertEqual(str(exc.detail['detail']), 'Document figé.')
        self.assertEqual(str(exc.detail['passe_outre']), 'directeur')

    def test_franchir_refuse_sans_entete(self):
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir({'detail': 'Document figé.'},
                                 request=_requete(self.directeur),
                                 objet=self.societe, geste='Essai')
        self.assertEqual(str(refus.exception.detail['passe_outre']), 'directeur')
        self.assertFalse(AuditLog.objects.filter(
            detail__startswith=passe_outre.PREFIXE_JOURNAL).exists())

    def test_franchir_refuse_un_responsable_meme_avec_l_entete(self):
        with self.assertRaises(ConflitEtat) as refus:
            passe_outre.franchir({'detail': 'Document figé.'},
                                 request=_requete(self.responsable, 'directeur'),
                                 objet=self.societe, geste='Essai')
        self.assertNotIn('passe_outre', refus.exception.detail)

    def test_franchir_accorde_trace_au_journal(self):
        requete = _requete(self.directeur, 'directeur')
        self.assertTrue(passe_outre.franchir(
            {'detail': 'Document figé.'}, request=requete, objet=self.societe,
            geste="Suppression d'une facture émise", action='delete',
            changes=[{'field': 'statut', 'old': 'emise', 'new': None}]))
        ligne = AuditLog.objects.get(
            detail__startswith=passe_outre.PREFIXE_JOURNAL)
        self.assertEqual(
            ligne.detail,
            "Passe-outre du directeur : Suppression d'une facture émise")
        self.assertEqual(ligne.action, 'delete')
        self.assertEqual(ligne.user, self.directeur)
        self.assertEqual(ligne.company, self.societe)
        self.assertEqual(ligne.object_id, str(self.societe.pk))
        self.assertEqual(ligne.changes[0]['old'], 'emise')

    def test_tracer_depuis_un_service_sans_requete(self):
        passe_outre.tracer(self.societe, 'Acte signé rouvert',
                           user=self.directeur)
        ligne = AuditLog.objects.get(
            detail__startswith=passe_outre.PREFIXE_JOURNAL)
        self.assertEqual(ligne.user, self.directeur)
