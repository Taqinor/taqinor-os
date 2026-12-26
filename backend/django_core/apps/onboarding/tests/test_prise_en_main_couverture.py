"""PEM7 — chaque droit a son geste ou son exemption, chaque preuve est réelle.

Contrat K8 et K9. Les trois contrôles sont des fonctions, pour être montrés
rouges sur un cas fabriqué puis verts sur le dépôt.
"""
import inspect
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.dispatch import Signal
from django.test import TestCase
from django.utils import timezone

from apps.onboarding import registre_gestes as registre
from apps.onboarding.exemptions_prise_en_main import EXEMPTIONS, PLAFOND
from apps.roles import permissions_registre as droits
from authentication.models import Company
from core import events

ROLES = {
    'Commercial': droits.COMMERCIAL_PERMISSIONS,
    'Technicien': droits.TECHNICIEN_PERMISSIONS}
AJOUTEZ = 'ajoutez un geste dans `apps/<app>/prise_en_main.py`'


def exemptes(role, exemptions):
    return [d for codes in exemptions.get(role, {}).values()
            for d in codes.split()]


def droits_sans_geste(roles, gestes, exemptions):
    couverts = {(g.role, g.droit) for g in gestes}
    return [
        f'{role} : le droit « {droit} » n\'a aucun geste ; {AJOUTEZ}.'
        for role, codes in roles.items() for droit in codes
        if (role, droit) not in couverts
        and droit not in exemptes(role, exemptions)]


def exemptions_perimees(roles, gestes, exemptions):
    couverts = {(g.role, g.droit) for g in gestes}
    return [
        f'{role} : exemption périmée « {droit} » (un geste le couvre, ou le '
        'rôle ne l\'a plus) ; retirez-la et baissez PLAFOND dans '
        'apps/onboarding/exemptions_prise_en_main.py.'
        for role in exemptions for droit in exemptes(role, exemptions)
        if (role, droit) in couverts or droit not in roles.get(role, ())]


def preuves_mortes(gestes, user):
    """Événement absent de ``core.events``, ``lire`` absent ou qui casse."""
    erreurs = []
    for geste in gestes:
        for nom in geste.evenements:
            if not isinstance(getattr(events, nom, None), Signal):
                erreurs.append(
                    f'{geste.cle} : l\'événement « {nom} » n\'existe pas '
                    'dans core.events.')
        if geste.preuve == registre.OUVERTURE:
            continue
        if not callable(geste.lire):
            erreurs.append(f'{geste.cle} : `lire` manque.')
            continue
        try:
            if geste.evenements:
                # Un abonné reçoit des arguments nommés qu'il ne choisit pas.
                if not any(p.kind == p.VAR_KEYWORD for p in inspect.signature(
                        geste.lire).parameters.values()):
                    raise TypeError('`lire` doit accepter **kwargs')
            else:
                # Base vide : la requête se construit, donc ses champs.
                fait = geste.lire(user, timezone.now())
                if fait is not None and len(fait) != 3:
                    raise TypeError('`lire` rend (auteur, le, texte) ou None')
        except Exception as exc:
            erreurs.append(f'{geste.cle} : la preuve ne se lit pas ({exc}).')
    return erreurs


def factice(**champs):
    base = {'cle': 'factice', 'role': 'Commercial', 'droit': 'crm_voir',
            'preuve': 'fait', 'evenements': (), 'lire': None}
    return SimpleNamespace(**{**base, **champs})


class CouvertureTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        societe = Company.objects.create(nom='Garde PEM', slug='garde-pem')
        cls.employe = get_user_model().objects.create_user(
            username='garde-pem', password='x', company=societe)
        cls.gestes = list(registre.collecter_gestes().values())

    def _vide(self, erreurs):
        self.assertFalse(erreurs, '\n' + '\n'.join(erreurs))

    def test_tout_droit_a_un_geste_ou_une_exemption(self):
        self._vide(droits_sans_geste(ROLES, self.gestes, EXEMPTIONS))

    def test_aucune_exemption_perimee(self):
        self._vide(exemptions_perimees(ROLES, self.gestes, EXEMPTIONS))

    def test_la_liste_ne_peut_que_retrecir(self):
        for role in ROLES:
            codes = exemptes(role, EXEMPTIONS)
            self.assertEqual(len(codes), len(set(codes)), role)
            self.assertEqual(
                len(codes), PLAFOND[role],
                f'{role} : la liste d\'exemptions ne grandit pas ; {AJOUTEZ}. '
                'Si elle a rétréci, baissez PLAFOND.')

    def test_les_preuves_se_resolvent(self):
        self._vide(preuves_mortes(self.gestes, self.employe))

    def test_droit_factice_refuse(self):
        roles = {'Commercial': ['droit_factice']}
        [erreur] = droits_sans_geste(roles, self.gestes, EXEMPTIONS)
        self.assertIn('droit_factice', erreur)
        self.assertIn('prise_en_main.py', erreur)
        geste = factice(droit='droit_factice')
        self.assertEqual(droits_sans_geste(roles, [geste], {}), [])

    def test_exemption_perimee_refusee(self):
        roles = {'Commercial': ['crm_voir']}
        liste = {'Commercial': {'raison': 'crm_voir parti'}}
        erreurs = exemptions_perimees(roles, [factice()], liste)
        self.assertEqual(len(erreurs), 2, erreurs)  # couvert, puis disparu

    def test_evenement_inconnu_refuse(self):
        geste = factice(
            preuve='evenement:rien', evenements=('rien',),
            lire=lambda **kwargs: None)
        [erreur] = preuves_mortes([geste], self.employe)
        self.assertIn('« rien » n\'existe pas', erreur)

    def test_lire_absent_ou_champ_inconnu_refuse(self):
        def champ_inconnu(user, depuis):
            return Company.objects.filter(champ_qui_n_existe_pas=1)

        erreurs = preuves_mortes(
            [factice(), factice(lire=champ_inconnu)], self.employe)
        self.assertEqual(len(erreurs), 2, erreurs)
        self.assertIn('`lire` manque', erreurs[0])
        self.assertIn('champ_qui_n_existe_pas', erreurs[1])
