"""PEM4 — un geste se coche sur preuve, et sur rien d'autre (contrat K6, K11).

Le registre est factice et son signal aussi : on prouve ici la règle, chaque
app prouve ses propres gestes dans ses propres tests.
"""
import logging
from dataclasses import replace
from datetime import timedelta
from types import SimpleNamespace
from unittest import mock

import django.dispatch
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from apps.onboarding import preuves_prise_en_main as preuves
from apps.onboarding import receivers
from apps.onboarding import registre_gestes as registre
from apps.onboarding.models import (
    PriseEnMainAccord, PriseEnMainAvancement, PriseEnMainReglages,
)
from apps.onboarding.tests.test_prise_en_main_contrat import echantillon
from apps.roles.models import Role
from authentication.models import Company
from core import events
from core.models import ModuleToggle

User = get_user_model()
SIGNAL = 'signal_d_essai_pem4'


def gestes_du_contrat(lire=None, evenement=None):
    """Le registre de l'échantillon, avec les vraies classes du registre."""
    gestes = {}
    for ligne in echantillon('registre')['exemple']['gestes']:
        champs = {k: v for k, v in ligne.items()
                  if k not in ('en_service', 'masque', 'essentiel')}
        if evenement and champs['preuve'].startswith(registre.EVENEMENT):
            champs['preuve'] = registre.EVENEMENT + evenement
        if champs['preuve'] != registre.OUVERTURE:
            champs['lire'] = lire or (lambda *a, **k: None)
        gestes[champs['cle']] = registre.GestePriseEnMain(**champs)
    return gestes


class SocleTestCase(TestCase):
    """Une société allumée, un Commercial accordé hier, un registre factice."""

    def setUp(self):
        self.societe = self.creer_societe('Société A', 'pem-a')
        self.gestes = gestes_du_contrat(evenement=SIGNAL)
        self.employe = self.creer_compte('yasmine', self.societe)
        self.collegue = self.creer_compte('collegue', self.societe)
        self.accord = self.accorder(self.employe)
        for remplace in (
                mock.patch.object(
                    registre, 'collecter_gestes', lambda: self.gestes),
                mock.patch.object(
                    events, SIGNAL, django.dispatch.Signal(), create=True)):
            remplace.start()
            self.addCleanup(remplace.stop)
        receivers.abonner_les_gestes()

    def creer_societe(self, nom, slug, allumee=True):
        societe = Company.objects.create(nom=nom, slug=slug)
        ModuleToggle.objects.create(
            company=societe, module=preuves.INTERRUPTEUR, actif=allumee)
        return societe

    def creer_compte(self, nom, societe, role='Commercial', droits=None, **k):
        if droits is None:
            droits = sorted({
                ligne['droit']
                for ligne in echantillon('registre')['exemple']['gestes']})
        ligne, _ = Role.objects.get_or_create(
            company=societe, nom=role, defaults={'permissions': droits})
        return User.objects.create_user(
            username=nom, password='mot-de-passe-pem', company=societe,
            role=ligne, **k)

    def accorder(self, user, **champs):
        return PriseEnMainAccord.objects.create(**{
            'company': user.company, 'user': user, 'accorde': True,
            'accorde_le': timezone.now() - timedelta(days=1), **champs})

    def prouver(self, cle, auteur, le=None, texte='M. Bennis (Casablanca)'):
        """Fait exister en base la preuve « fait » de CE geste seulement."""
        self.gestes[cle] = replace(
            self.gestes[cle], preuve='fait',
            lire=lambda user, depuis: (auteur, le or timezone.now(), texte))

    def etats(self, user=None, masques=()):
        user = user or self.employe
        accord = preuves.accord_de(user)
        preuves.relire_les_faits(accord)
        return {g['cle']: g for p in preuves.prise_en_main_de(
            accord, set(masques))['paliers'] for g in p['gestes']}

    def lignes(self, **filtre):
        return PriseEnMainAvancement.objects.filter(
            etat__in=preuves.REGLES, **filtre)


class PreuvesTests(SocleTestCase):
    def emettre(self, auteur, societe=None, **extra):
        self.gestes['envoyer_devis'] = replace(
            self.gestes['envoyer_devis'],
            lire=lambda devis, user, **k: (user, None, 'M. Bennis'))
        getattr(events, SIGNAL).send(
            sender=object, user=auteur,
            devis=SimpleNamespace(company_id=(societe or self.societe).pk),
            **extra)

    def test_sans_preuve_non_coche(self):
        etats = self.etats()
        self.assertEqual(len(etats), 11)
        for cle, geste in etats.items():
            with self.subTest(geste=cle):
                self.assertEqual(
                    (geste['etat'], geste['fait_le'], geste['preuve']),
                    ('a_faire', None, None))
        # Ouvrir l'écran d'un geste qui demande un fait ne le coche pas.
        preuves.noter_ouverture(self.accord, self.gestes['noter_appel'])
        self.assertEqual(self.etats()['noter_appel']['etat'], 'a_faire')
        self.assertFalse(self.lignes().exists())

    def test_chaque_geste_se_coche_une_fois_avec_sa_preuve(self):
        for role, user in (
                ('Commercial', self.employe),
                ('Technicien', self.creer_compte(
                    'anas', self.societe, role='Technicien'))):
            accord = preuves.accord_de(user) or self.accorder(user)
            for cle, geste in list(self.gestes.items()):
                if geste.role != role:
                    continue
                with self.subTest(geste=cle):
                    if geste.preuve == registre.OUVERTURE:
                        preuves.noter_ouverture(accord, geste)
                    else:
                        self.prouver(cle, user)
                    self.assertEqual(self.etats(user)[cle]['etat'], 'fait')
                    self.assertEqual(
                        self.lignes(user=user, cle=cle).count(), 1)

    def test_fait_du_collegue_ignore(self):
        self.prouver('noter_appel', self.collegue)
        self.emettre(self.collegue)
        etats = self.etats()
        self.assertEqual(etats['noter_appel']['etat'], 'a_faire')
        self.assertEqual(etats['envoyer_devis']['etat'], 'a_faire')
        self.assertFalse(self.lignes().exists())

    def test_fait_d_une_autre_societe_ignore(self):
        self.emettre(self.employe, self.creer_societe('Société B', 'pem-b'))
        self.assertFalse(self.lignes().exists())

    def test_fait_anterieur_a_l_accord_ignore(self):
        self.prouver('noter_appel', self.employe,
                     le=self.accord.accorde_le - timedelta(minutes=1))
        self.assertEqual(self.etats()['noter_appel']['etat'], 'a_faire')

    def test_une_seule_fois(self):
        self.prouver('noter_appel', self.employe)
        premier = self.etats()['noter_appel']
        self.assertEqual(premier['etat'], 'fait')
        self.assertEqual(premier['preuve'], 'M. Bennis (Casablanca)')
        self.prouver('noter_appel', self.employe, texte='Un autre client')
        self.assertEqual(self.etats()['noter_appel'], premier)
        self.emettre(self.employe)
        evenement = self.etats()['envoyer_devis']
        self.assertEqual(evenement['etat'], 'fait')
        self.assertIsNotNone(evenement['fait_le'])
        self.emettre(self.employe)
        self.assertEqual(self.etats()['envoyer_devis'], evenement)
        self.assertEqual(self.lignes(user=self.employe).count(), 2)

    def test_version_montee_garde_la_coche(self):
        self.prouver('noter_appel', self.employe)
        fait_le = self.etats()['noter_appel']['fait_le']
        self.gestes['noter_appel'] = replace(
            self.gestes['noter_appel'], version=2)
        self.assertEqual(self.etats()['noter_appel']['etat'], 'nouveau')
        self.assertTrue(self.lignes(cle='noter_appel', etat='fait').exists())
        # Vue une fois, la nouveauté reste vue, à sa date d'origine (K23).
        preuves.noter_ouverture(self.accord, self.gestes['noter_appel'])
        vu = self.etats()['noter_appel']
        self.assertEqual((vu['etat'], vu['fait_le']), ('fait', fait_le))

    def test_geste_neuf_apres_pret_est_nouveau_puis_vu(self):
        self.accord.pret_le = timezone.now()
        self.accord.save()
        self.assertEqual(self.etats()['noter_appel']['etat'], 'nouveau')
        preuves.noter_ouverture(self.accord, self.gestes['noter_appel'])
        self.assertEqual(self.etats()['noter_appel']['etat'], 'a_faire')

    def test_droit_absent_ni_montre_ni_compte(self):
        role = self.employe.role
        role.permissions = ['crm_voir']
        role.save()
        self.employe = User.objects.get(pk=self.employe.pk)
        self.emettre(self.employe)
        self.assertEqual(
            {self.gestes[cle].droit for cle in self.etats()}, {'crm_voir'})
        self.assertFalse(self.lignes().exists())

    def test_role_de_la_meme_famille_a_les_gestes(self):
        for role, attendu in (('Commercial terrain', 11),
                              ('Commercial responsable', 11),
                              ('Commerciale externe', 0)):
            with self.subTest(role=role):
                user = self.creer_compte(role.replace(' ', '-'),
                                         self.societe, role=role)
                self.accorder(user)
                self.assertEqual(len(self.etats(user)), attendu)

    def test_geste_masque_disparait_puis_revient_coche(self):
        PriseEnMainReglages.objects.create(
            company=self.societe, gestes_masques=['noter_appel'])
        self.prouver('noter_appel', self.employe)
        masques = preuves.masques_de(self.societe)
        self.assertNotIn('noter_appel', self.etats(masques=masques))
        self.assertEqual(self.etats()['noter_appel']['etat'], 'fait')

    def test_interrupteur_eteint_ou_non_accorde_rien_ne_se_note(self):
        PriseEnMainAccord.objects.update(accorde=False)
        self.emettre(self.employe)
        PriseEnMainAccord.objects.update(accorde=True)
        ModuleToggle.objects.update(actif=False)
        self.emettre(self.employe)
        self.assertIsNone(preuves.accord_de(self.employe))
        self.assertFalse(PriseEnMainAvancement.objects.exists())

    def test_un_lecteur_casse_n_arrete_ni_les_autres_ni_l_emetteur(self):
        self.prouver('noter_appel', self.employe)
        for cle, preuve in (('creer_devis', 'fait'),
                            ('voir_pdf_devis', f'evenement:{SIGNAL}')):
            self.gestes[cle] = replace(
                self.gestes[cle], preuve=preuve, lire=lambda *a, **k: 1 / 0)
        with self.assertLogs('core.events', logging.ERROR):
            self.emettre(self.employe)
            etats = self.etats()
        self.assertEqual(etats['noter_appel']['etat'], 'fait')
        self.assertEqual(etats['envoyer_devis']['etat'], 'fait')
        self.assertEqual(etats['creer_devis']['etat'], 'a_faire')

    def test_evenement_inconnu_refuse_au_demarrage(self):
        self.gestes['envoyer_devis'] = replace(
            self.gestes['envoyer_devis'], preuve='evenement:n_existe_pas')
        with self.assertRaisesRegex(
                registre.RegistreGestesError, 'envoyer_devis.*n_existe_pas'):
            receivers.abonner_les_gestes()
