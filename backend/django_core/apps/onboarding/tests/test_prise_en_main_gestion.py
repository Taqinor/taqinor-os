"""PEM6 — le Directeur accorde et règle, le référent nommé valide « Prêt »."""
from datetime import datetime, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Lead
from apps.crm.services import creer_exemple
from apps.notifications.models import Notification
from apps.onboarding import preuves_prise_en_main as preuves
from apps.onboarding import registre_gestes as registre
from apps.onboarding import views_prise_en_main as vues
from apps.onboarding.models import (
    PriseEnMainAccord, PriseEnMainAvancement, PriseEnMainOuverture,
    PriseEnMainReglages,
)
from apps.onboarding.tests.test_prise_en_main_api import (
    ApiTestCase, instants,
)
from apps.onboarding.tests.test_prise_en_main_contrat import echantillon
from apps.onboarding.tests.test_prise_en_main_preuves import (
    gestes_du_contrat,
)
from apps.roles.permissions_registre import (
    COMMERCIAL_RESP_PERMISSIONS, COMMERCIAL_TERRAIN_PERMISSIONS,
    TECHNICIEN_RESP_PERMISSIONS,
)
from apps.visites.models import VisiteTerrain
from apps.visites.prise_en_main import GESTES as GESTES_DES_VISITES
from core.models import ModuleToggle

DROITS_DIRECTEUR = ['users_gerer', 'users_voir', 'roles_gerer']
RAISON = "Il reste 4 gestes à faire aujourd'hui et 5 cette semaine."


class SocleGestion(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.directeur = self.creer_directeur('reda', self.societe)
        self.referent = self.creer_compte(
            'salma', self.societe, first_name='Salma')
        self.accord.referent = self.referent
        self.accord.save()

    def creer_directeur(self, nom, societe):
        return self.creer_compte(
            nom, societe, role='Directeur', droits=DROITS_DIRECTEUR,
            first_name=nom.capitalize())

    def agir(self, action, corps, user, cible=None):
        cible = cible or self.employe
        return self.appeler(f'employes/{cible.pk}/{action}', corps, user=user)

    def repondre(self, decision, user, cible=None, **corps):
        return self.agir(
            'validation', {'decision': decision, **corps}, user, cible)

    def tout_regler(self, sauf=()):
        for geste in self.gestes.values():
            if geste.role == 'Commercial' and geste.palier != 'ensuite' \
                    and geste.cle not in sauf:
                PriseEnMainAvancement.objects.create(
                    company=self.societe, user=self.employe, cle=geste.cle,
                    etat='fait', fait_le=timezone.now(), preuve='M. Bennis')

    def actions(self):
        return (
            ('sait-deja', {'cle': 'noter_appel'}), ('mot', {'mot': 'Bravo'}),
            ('relance', {'cle': 'noter_appel'}),
            ('validation', {'decision': 'vu_faire'}),
            ('validation', {'decision': 'pas_encore'}),
            ('validation', {'decision': 'moi_meme'}))

    def relu(self):
        self.accord.refresh_from_db()
        return self.accord


class GestionTests(SocleGestion):
    # ── Qui a le droit ────────────────────────────────────────────────────
    def test_employe_ne_se_valide_pas(self):
        self.tout_regler()
        # Même nommé référent de lui-même par erreur, et même Directeur.
        PriseEnMainAccord.objects.update(referent=self.employe)
        sien = self.accorder(self.directeur, referent=self.directeur)
        for user in (self.employe, self.directeur):
            for action, corps in (*self.actions(), (
                    'accord', {'accorde': True})):
                with self.subTest(user=user.username, action=action):
                    self.assertEqual(self.agir(
                        action, corps, user, cible=user).status_code, 403)
        self.assertIsNone(self.relu().pret_le)
        sien.refresh_from_db()
        self.assertIsNone(sien.pret_le)

    def test_referent_nomme_seulement(self):
        self.tout_regler()
        for action, corps in self.actions():
            with self.subTest(action=action):
                self.assertEqual(self.agir(
                    action, corps, self.collegue).status_code, 403)
        self.assertEqual(
            self.appeler('suivi', user=self.collegue).status_code, 403)
        # Le référent d'un AUTRE employé n'est rien ici.
        self.accorder(self.collegue, referent=self.directeur)
        self.assertEqual(self.agir(
            'mot', {'mot': 'x'}, self.referent,
            cible=self.collegue).status_code, 403)
        # Le Directeur ne répond pas « vu faire » à la place du référent.
        self.assertEqual(
            self.repondre('vu_faire', self.directeur).status_code, 403)
        self.assertIsNone(self.relu().pret_le)
        reponse = self.repondre('vu_faire', self.referent, mot='Bravo')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        rendu = reponse.json()
        self.assertEqual(rendu['situation'], 'terminee')
        self.assertEqual(rendu['pret']['par'], 'Salma')
        self.assertFalse(rendu['pret']['valide_soi_meme'])
        self.assertEqual(rendu['reponse_referent']['reponse'], 'vu_faire')
        self.assertEqual(rendu['mot']['texte'], 'Bravo')
        self.assertEqual(
            self.repondre('vu_faire', self.referent).status_code, 400)

    def test_directeur_seul_accorde_et_regle(self):
        for user in (self.referent, self.collegue, self.employe):
            with self.subTest(user=user.username):
                self.assertEqual(self.agir(
                    'accord', {'accorde': False}, user).status_code, 403)
                self.assertEqual(
                    self.appeler('registre', user=user).status_code, 403)
                for corps in ({'cle': 'noter_appel', 'masque': True},
                              {'proposer_nouveaux_comptes': True}):
                    self.assertEqual(self.appeler(
                        'registre', corps, user=user,
                        methode='patch').status_code, 403)
        self.assertTrue(self.relu().accorde)
        self.assertFalse(PriseEnMainReglages.objects.exists())

    def test_eteint_tout_repond_404(self):
        ModuleToggle.objects.update(actif=False)
        for action, corps in (*self.actions(), ('accord', {'accorde': True})):
            for user in (self.directeur, self.referent, self.collegue):
                with self.subTest(action=action, user=user.username):
                    self.assertEqual(
                        self.agir(action, corps, user).status_code, 404)
        for route in ('suivi', 'registre'):
            for user in (self.directeur, self.collegue):
                self.assertEqual(
                    self.appeler(route, user=user).status_code, 404)

    def test_societe_forcee(self):
        autre = self.creer_societe('Société B', 'pem-b')
        etranger = self.creer_compte('etranger', autre)
        reponse = self.agir('accord', {
            'accorde': True, 'company': autre.pk, 'company_id': autre.pk,
        }, self.directeur, cible=self.collegue)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(
            self.collegue.prise_en_main.company_id, self.societe.pk)
        self.appeler('registre', {
            'cle': 'noter_appel', 'masque': True, 'company': autre.pk,
        }, user=self.directeur, methode='patch')
        self.assertEqual(
            list(PriseEnMainReglages.objects.values_list(
                'company_id', flat=True)), [self.societe.pk])
        self.accorder(etranger, referent=self.referent)
        for action, corps, user in (
                *((*a, self.directeur) for a in self.actions()),
                *((*a, self.referent) for a in self.actions()),
                ('accord', {'accorde': True}, self.directeur)):
            with self.subTest(action=action, user=user.username):
                self.assertEqual(self.agir(
                    action, corps, user, cible=etranger).status_code, 404)
        noms = [e['employe']['nom'] for e in self.appeler(
            'suivi', user=self.directeur).json()['employes']]
        self.assertNotIn('etranger', noms)

    # ── Accorder ──────────────────────────────────────────────────────────
    def test_accorder_avec_referent_et_sait_deja(self):
        reponse = self.agir('accord', {
            'accorde': True, 'profil': 'metier', 'referent': self.referent.pk,
            'sait_deja': ['fixer_rappel'], 'mot': 'Bienvenue',
        }, self.directeur, cible=self.collegue)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        rendu = reponse.json()
        self.assertEqual(
            (rendu['situation'], rendu['profil'], rendu['referent']['nom'],
             rendu['mot']['auteur']),
            ('en_cours', 'metier', 'Salma', 'Reda'))
        geste = rendu['paliers'][0]['gestes'][3]
        self.assertEqual(
            (geste['etat'], geste['preuve'], geste['fait_le']),
            ('sait_deja', "Coché par Reda, à l'accord", None))
        self.assertEqual(self.lignes(
            user=self.collegue).get().sait_deja_par, self.directeur)
        accord = self.collegue.prise_en_main
        self.assertEqual(accord.accorde_par, self.directeur)
        # Changer un champ ne redate pas l'accord et ne vide pas le reste.
        self.agir('accord', {'accorde': True, 'profil': 'debute'},
                  self.directeur, cible=self.collegue)
        date = accord.accorde_le
        accord.refresh_from_db()
        self.assertEqual((accord.accorde_le, accord.referent, accord.mot),
                         (date, self.referent, 'Bienvenue'))
        # Retirer l'accord : plus rien chez l'employé, rien d'effacé.
        self.agir('accord', {'accorde': False}, self.directeur,
                  cible=self.collegue)
        self.assertFalse(
            self.appeler('moi', user=self.collegue).json()['accorde'])
        self.assertTrue(self.lignes(user=self.collegue).exists())

    def test_referent_doit_pouvoir_encadrer(self):
        autre = self.creer_societe('Société B', 'pem-b')
        inactif = self.creer_compte('parti', self.societe, is_active=False)
        chef = self.creer_compte(
            'chef', self.societe, role='Commercial responsable',
            droits=['users_voir'])
        chef_technique = self.creer_compte(
            'chef-t', self.societe, role='Technicien responsable',
            droits=['users_voir'])
        for refuse in (
                self.creer_compte('ali', self.societe, role='Technicien'),
                self.creer_compte('jean', self.societe, role='Comptable'),
                self.creer_compte('lointain', autre), inactif,
                chef_technique, self.employe):
            with self.subTest(refuse=refuse.username):
                reponse = self.agir('accord', {
                    'accorde': True, 'referent': refuse.pk}, self.directeur)
                self.assertEqual(reponse.status_code, 400)
                self.assertIn('referent', reponse.json())
        self.assertEqual(self.relu().referent, self.referent)
        for admis in (self.collegue, chef, self.directeur):
            with self.subTest(admis=admis.username):
                self.assertEqual(self.agir('accord', {
                    'accorde': True, 'referent': admis.pk,
                }, self.directeur).status_code, 200)

    def test_la_liste_des_referents_est_la_regle_du_refus(self):
        # D-03 / C-07 : ce que la liste propose passe, tout le reste est refusé.
        autre = self.creer_societe('Société C', 'pem-c')
        self.creer_compte('lointain', autre)
        self.creer_compte('parti', self.societe, is_active=False)
        self.creer_compte('client', self.societe, portee='client')
        self.creer_compte('ali', self.societe, role='Technicien')
        self.creer_compte('jean', self.societe, role='Comptable')
        self.creer_compte('chef', self.societe, role='Commercial responsable',
                          droits=['users_voir'])
        for jumeau in ('sami-1', 'sami-2'):
            self.creer_compte(jumeau, self.societe, first_name='Sami')

        def demander(question, user=self.directeur):
            return self.appeler(
                'referents', question, user=user, methode='get')

        def liste(question):
            reponse = demander(question)
            self.assertEqual(reponse.status_code, 200, reponse.content)
            return reponse.json()['referents']

        proposes = liste({'employe': self.employe.pk})
        ids = {c['id'] for c in proposes}
        self.assertIn(self.collegue.pk, ids)
        for compte in get_user_model().objects.all():
            with self.subTest(compte=compte.username):
                statut = self.agir('accord', {
                    'accorde': True, 'referent': compte.pk},
                    self.directeur).status_code
                self.assertEqual(statut == 200, compte.pk in ids)
        # Le rôle à côté du nom, et deux homonymes ne se confondent pas.
        paires = [(c['nom'], c['role']) for c in proposes]
        self.assertEqual(len(paires), len(set(paires)))
        self.assertIn(('Sami · sami-1', 'Commercial'), paires)
        # Avant que le compte existe : la même liste, depuis le rôle choisi.
        a_creer = liste({'role': self.employe.role_id})
        self.assertEqual({c['id'] for c in a_creer} - {self.employe.pk}, ids)
        # La liste est au Directeur seul, et à sa société.
        self.assertEqual(demander(
            {'employe': self.employe.pk}, self.collegue).status_code, 403)
        ailleurs = get_user_model().objects.get(username='lointain')
        for question, statut in (
                ({}, 400), ({'employe': ailleurs.pk}, 404),
                ({'role': ailleurs.role_id}, 404)):
            self.assertEqual(
                demander(question).status_code, statut, question)

    def test_changer_de_referent_efface_sa_reponse(self):
        self.repondre('pas_encore', self.referent)
        rendu = self.agir('accord', {
            'accorde': True, 'referent': self.collegue.pk},
            self.directeur).json()
        self.assertIsNone(rendu['reponse_referent'])
        self.assertEqual(self.agir(
            'mot', {'mot': 'x'}, self.referent).status_code, 403)

    # ── « Sait déjà », mot, relance ───────────────────────────────────────
    def test_sait_deja_trace_reversible_sans_toucher_une_preuve(self):
        self.agir('sait-deja', {'cle': 'noter_appel'}, self.referent)
        ligne = self.lignes(cle='noter_appel').get()
        self.assertEqual((ligne.sait_deja_par, ligne.preuve),
                         (self.referent, 'Coché par Salma'))
        self.agir('sait-deja', {'cle': 'noter_appel', 'sait_deja': False},
                  self.directeur)
        self.assertFalse(self.lignes().exists())
        self.tout_regler(sauf=('noter_appel',))
        for vrai in (True, False):
            self.agir('sait-deja', {'cle': 'creer_devis', 'sait_deja': vrai},
                      self.directeur)
            self.assertEqual(
                self.lignes(cle='creer_devis').get().etat, 'fait')
        for cle in ('inconnu', 'ouvrir_ma_journee', ''):
            with self.subTest(cle=cle):
                self.assertEqual(self.agir(
                    'sait-deja', {'cle': cle}, self.directeur).status_code,
                    400)

    def test_la_fiche_garde_la_trace_de_la_relance(self):
        def relancer():
            return self.agir(
                'relance', {'cle': 'noter_appel'}, self.referent).json()

        def lue():
            suivi = self.appeler('suivi', user=self.directeur).json()
            return next(e for e in suivi['employes']
                        if e['employe']['id'] == self.employe.pk)

        self.assertEqual(lue()['relances'], [])
        premiere = relancer()['relances']
        self.assertEqual([r['geste'] for r in premiere], ['noter_appel'])
        seconde = relancer()['relances']
        # Une ligne par geste, à l'heure du dernier envoi, relue de la base.
        self.assertEqual([r['geste'] for r in seconde], ['noter_appel'])
        self.assertGreater(instants(seconde[0]['le']),
                           instants(premiere[0]['le']))
        self.assertEqual(lue()['relances'], seconde)

    def test_la_relance_se_voit_chez_l_employe_tant_qu_elle_a_un_objet(self):
        def chez_lui():
            return self.appeler('moi', user=self.employe).json()['relances']

        self.assertEqual(chez_lui(), [])
        self.agir('relance', {'cle': 'noter_appel'}, self.referent)
        self.assertEqual(
            [(r['geste'], r['auteur']) for r in chez_lui()],
            [('noter_appel', 'Salma')])
        self.agir('sait-deja', {'cle': 'noter_appel'}, self.referent)
        self.assertEqual(chez_lui(), [])

    def test_rien_a_relancer_apres_la_validation(self):
        self.tout_regler()
        self.repondre('vu_faire', self.referent)
        self.assertEqual(self.agir(
            'relance', {'cle': 'noter_decision'}, self.directeur
        ).status_code, 400)

    def test_a_deja_du_metier_ne_montre_que_l_essentiel(self):
        def fiche(profil):
            return self.agir(
                'accord', {'accorde': True, 'profil': profil},
                self.directeur).json()

        def cles(rendu):
            return [g['cle'] for p in rendu['paliers'] for g in p['gestes']]

        debute, metier = fiche('debute'), fiche('metier')
        ensuite = [g['cle'] for p in debute['paliers']
                   if p['cle'] == 'ensuite' for g in p['gestes']]
        self.assertTrue(ensuite)
        self.assertEqual(
            cles(metier), [c for c in cles(debute) if c not in ensuite])
        self.assertEqual([p['cle'] for p in metier['paliers']],
                         ['aujourd_hui', 'cette_semaine'])
        # L'employé voit la même chose, et ce qui est caché lui est refusé.
        self.assertEqual(cles(self.appeler('moi').json()), cles(metier))
        self.assertEqual(self.appeler(
            'ouvertures', {'cle': ensuite[0]}).status_code, 400)
        self.assertEqual(cles(fiche('debute')), cles(debute))

    def test_mot_et_relance(self):
        rendu = self.agir('mot', {'mot': 'Courage'}, self.referent).json()
        self.assertEqual((rendu['mot']['texte'], rendu['mot']['auteur']),
                         ('Courage', 'Salma'))
        self.assertIsNone(
            self.agir('mot', {'mot': ''}, self.referent).json()['mot'])
        self.assertEqual(self.agir(
            'relance', {'cle': 'noter_appel'}, self.referent).status_code,
            200)
        rappel = Notification.objects.get(recipient=self.employe)
        geste = self.gestes['noter_appel']
        self.assertEqual((rappel.title, rappel.link),
                         (f'À faire : {geste.titre}', geste.chemin))
        self.assertIn('Salma', rappel.body)
        self.tout_regler()
        self.assertEqual(self.agir(
            'relance', {'cle': 'noter_appel'}, self.referent).status_code,
            400)

    def test_mots_en_historique_aucun_perdu(self):
        # Z10 N-07 : le mot du référent n'écrase pas celui du Directeur.
        def lus(rendu):
            tete = rendu['mot'] and rendu['mot']['texte']
            self.assertEqual(
                tete, rendu['mots'][0]['texte'] if rendu['mots'] else None)
            return [(m['texte'], m['auteur']) for m in rendu['mots']]

        self.agir('mot', {'mot': 'Du Directeur'}, self.directeur)
        rendu = self.agir('mot', {'mot': 'Du référent'}, self.referent).json()
        attendu = [('Du référent', 'Salma'), ('Du Directeur', 'Reda')]
        self.assertEqual(lus(rendu), attendu)
        self.assertEqual(lus(self.appeler('moi').json()), attendu)
        self.assertTrue(all(m['le'] for m in rendu['mots']))
        # La raison jointe à « pas encore » s'ajoute, elle ne remplace pas.
        rendu = self.repondre(
            'pas_encore', self.referent, mot='Encore un devis').json()
        attendu = [('Encore un devis', 'Salma')] + attendu
        self.assertEqual(lus(rendu), attendu)
        # « Retirer le mot » ne retire que le dernier.
        rendu = self.agir('mot', {'mot': ''}, self.directeur).json()
        self.assertEqual(lus(rendu), attendu[1:])
        self.assertEqual(lus(self.appeler('moi').json()), attendu[1:])

    def test_un_mot_refuse_ne_va_pas_au_journal(self):
        # N-12 + Z10 N-07 : le refus passe avant la ligne du journal.
        rachid = self.creer_compte(
            'rachid', self.societe, role='Commercial responsable',
            droits=list(COMMERCIAL_RESP_PERMISSIONS))
        for action, corps in (
                ('mot', {'mot': 'Interdit'}), ('mot', {'mot': ''}),
                ('accord', {'accorde': True, 'mot': 'Interdit'}),
                ('validation', {'decision': 'moi_meme', 'mot': 'Interdit'})):
            self.assertEqual(
                self.agir(action, corps, rachid).status_code, 403, corps)
        self.assertEqual(
            list(preuves.journal_de(self.relu(), 'update')), [])
        self.assertEqual(self.appeler('moi').json()['mots'], [])
        # L'historique ne se lit qu'avec la fiche : un collègue n'a rien.
        self.agir('mot', {'mot': 'Pour elle'}, self.directeur)
        self.assertEqual(self.appeler(
            'suivi', user=self.collegue, methode='get').status_code, 403)

    # ── Valider « Prêt » ──────────────────────────────────────────────────
    def test_pret_refuse_si_un_geste_manque(self):
        reponse = self.repondre('vu_faire', self.referent)
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(reponse.json()['detail'], RAISON)
        self.tout_regler(sauf=('creer_devis',))
        reponse = self.repondre('vu_faire', self.referent)
        self.assertEqual(reponse.json()['detail'],
                         'Il reste 1 geste à faire cette semaine.')
        self.assertIsNone(self.relu().pret_le)
        self.assertEqual(self.accord.reponse_referent, '')
        # K6 : un « sait déjà » tracé compte comme réglé.
        rendu = self.agir(
            'sait-deja', {'cle': 'creer_devis'}, self.directeur).json()
        self.assertTrue(rendu['validation_possible'])
        self.assertIsNone(rendu['validation_raison'])
        self.assertEqual(
            self.repondre('vu_faire', self.referent).status_code, 200)

    def test_le_referent_apprend_qu_on_l_attend_une_seule_fois(self):
        # B5-05 — rien n'attend tant qu'il reste un geste.
        def recues():
            return Notification.objects.filter(recipient=self.referent)

        self.tout_regler(sauf=('creer_devis',))
        rendu = self.appeler(
            'suivi', user=self.referent, methode='get').json()
        self.assertEqual((rendu['a_valider'], recues().count()), (0, 0))
        self.agir('sait-deja', {'cle': 'creer_devis'}, self.directeur)
        rappel = recues().get()
        self.assertEqual(rappel.link,
                         f'/prise-en-main/suivi/{self.employe.pk}')
        self.assertIn(preuves.nom_de(self.employe), rappel.title)
        # Ni une relecture, ni une coche refaite ne la renvoient.
        self.agir('sait-deja', {'cle': 'creer_devis', 'sait_deja': False},
                  self.directeur)
        self.agir('sait-deja', {'cle': 'creer_devis'}, self.directeur)
        self.appeler('moi')
        self.assertEqual(recues().count(), 1)

    def test_le_fait_qui_complete_le_parcours_previent_le_referent(self):
        # B5-05 — la coche par un fait, pas seulement par « sait déjà ».
        ouverture = 'ouvrir_file_du_jour'
        self.tout_regler(sauf=(ouverture,))
        self.assertEqual(
            self.appeler('ouvertures', {'cle': ouverture}).status_code, 200)
        self.assertEqual(
            Notification.objects.filter(recipient=self.referent).count(), 1)

    def test_qui_attend_remonte_en_tete_et_se_compte(self):
        # Elle passe après l'autre dans l'ordre alphabétique.
        autre = self.creer_compte('aya', self.societe, first_name='Aaa')
        self.accorder(autre, referent=self.referent)
        self.tout_regler()
        rendu = self.appeler(
            'suivi', user=self.referent, methode='get').json()
        self.assertEqual(rendu['a_valider'], 1)
        self.assertEqual(
            [e['employe']['id'] for e in rendu['employes']],
            [self.employe.pk, autre.pk])

    def test_pas_encore_ne_valide_pas(self):
        self.tout_regler()
        rendu = self.repondre('pas_encore', self.referent).json()
        self.assertEqual(rendu['situation'], 'en_cours')
        self.assertIsNone(rendu['pret'])
        self.assertEqual(rendu['reponse_referent']['reponse'], 'pas_encore')
        self.assertIsNotNone(rendu['reponse_referent']['le'])
        # Neutre et réversible : la validation reste possible ensuite.
        self.assertTrue(rendu['validation_possible'])
        self.assertEqual(self.repondre(
            'vu_faire', self.referent).json()['situation'], 'terminee')

    def test_valider_moi_meme_trace(self):
        self.assertEqual(
            self.repondre('moi_meme', self.referent).status_code, 403)
        rendu = self.repondre('moi_meme', self.directeur).json()
        self.assertEqual(rendu['situation'], 'terminee')
        self.assertEqual(
            (rendu['pret']['par'], rendu['pret']['valide_soi_meme']),
            ('Reda', True))
        self.assertIsNone(rendu['reponse_referent'])
        # Valider ne coche rien : les gestes gardent leur vrai état.
        self.assertFalse(self.lignes().exists())
        self.assertEqual(
            {g['etat'] for p in rendu['paliers'] for g in p['gestes']},
            {'a_faire'})

    def test_geste_ajoute_apres_pret_est_nouveau(self):
        ajoute = self.gestes.pop('encaisser_paiement')
        self.repondre('moi_meme', self.directeur)
        self.gestes['encaisser_paiement'] = ajoute
        etats = self.etats()
        self.assertEqual(etats['encaisser_paiement']['etat'], 'nouveau')
        self.assertEqual(etats['noter_decision']['etat'], 'a_faire')

    def test_le_schema_dit_toutes_les_cles_du_contrat(self):
        suivi = echantillon('suivi')['exemple']
        registre_attendu = echantillon('registre')['exemple']
        for forme, bloc in (
                (vues.REFERENTS, echantillon('referents')['exemple']),
                (vues.MOI, echantillon('moi')['exemple']),
                (vues.SUIVI, suivi),
                (vues.SUIVI_EMPLOYE, suivi['employes'][0]),
                (vues.REGISTRE, registre_attendu),
                (vues.REGISTRE.fields['gestes'].child,
                 registre_attendu['gestes'][0])):
            with self.subTest(forme=type(forme).__name__):
                self.assertEqual(set(forme.fields), set(bloc))

    # ── Suivi et registre ─────────────────────────────────────────────────
    def test_suivi_forme_du_contrat(self):
        attendu = echantillon('suivi')['exemple']
        PriseEnMainAccord.objects.all().delete()
        for compte in (self.employe, self.collegue, self.referent):
            compte.is_active = False
            compte.save()
        for rang, bloc in enumerate(attendu['employes']):
            fiche = bloc['employe']
            prenom, nom = fiche['nom'].split(' ', 1)
            user = self.creer_compte(
                f'suivi-{rang}', self.societe, role=fiche['role'],
                first_name=prenom, last_name=nom,
                phone_number=fiche['telephone'],
                date_joined=datetime.fromisoformat(
                    f"{fiche['arrive_le']}T12:00:00+00:00"))
            fiche['id'] = user.pk
            if not bloc['accorde']:
                continue
            accord = self.accorder(user)
            self.remplir(bloc, accord, nom_referent=bloc['referent']['nom'],
                         role_referent=bloc['referent']['role'],
                         accorde_le=f"{fiche['arrive_le']}T07:00:00+00:00")
            bloc['referent']['id'] = accord.referent_id
            if bloc['blocage']:
                PriseEnMainOuverture.objects.create(
                    company=self.societe, user=user,
                    cle=bloc['blocage']['geste'],
                    nombre=bloc['blocage']['ouvertures'],
                    premiere_le=datetime.fromisoformat(
                        '2027-01-01T09:00:00+00:00'))
        with mock.patch.object(
                timezone, 'localdate', self.le_quatre_janvier):
            rendu = self.appeler('suivi', user=self.directeur).json()
        par_id = {e['employe']['id']: e for e in rendu['employes']}
        for bloc in attendu['employes']:
            with self.subTest(employe=bloc['employe']['nom']):
                self.assertEqual(
                    instants(par_id[bloc['employe']['id']]), instants(bloc))
        self.assertEqual((rendu['en_cours'], rendu['a_aider']),
                         (attendu['en_cours'], attendu['a_aider']))

    @staticmethod
    def le_quatre_janvier(instant=None):
        return (instant or datetime.fromisoformat(
            '2027-01-04T12:00:00+00:00')).date()

    def test_referent_ne_voit_que_ses_employes(self):
        self.accorder(self.collegue, referent=self.directeur)
        rendu = self.appeler('suivi', user=self.referent).json()
        self.assertEqual(
            [e['employe']['id'] for e in rendu['employes']],
            [self.employe.pk])
        self.assertEqual(rendu['employes'][0]['validation_raison'], RAISON)

    def test_a_aider_vient_des_faits(self):
        self.accord.accorde_le = timezone.now() - timedelta(days=5)
        self.accord.save()
        rendu = self.appeler('suivi', user=self.referent).json()
        self.assertEqual(rendu['a_aider'], 1)
        self.assertEqual(rendu['employes'][0]['blocage'], {
            'geste': 'ouvrir_file_du_jour', 'jours': 5, 'ouvertures': 0,
            'intervention_du_jour': None})
        self.prouver('noter_appel', self.employe)
        rendu = self.appeler('suivi', user=self.referent).json()
        self.assertEqual(rendu['a_aider'], 0)
        self.assertEqual(
            rendu['employes'][0]['dernier_fait']['geste'], 'noter_appel')

    def test_registre_et_masquage_sans_rien_decocher(self):
        self.gestes = gestes_du_contrat()
        self.assertEqual(
            self.appeler('registre', user=self.directeur).json(),
            echantillon('registre')['exemple'])
        self.tout_regler()

        def regler(**corps):
            return self.appeler(
                'registre', corps, user=self.directeur, methode='patch')
        rendu = regler(cle='noter_appel', masque=True).json()
        self.assertEqual([g['cle'] for g in rendu['gestes'] if g['masque']],
                         ['noter_appel'])
        premier = self.appeler('moi').json()['paliers'][0]
        self.assertEqual((premier['faits'], premier['total']), (3, 3))
        self.assertTrue(
            regler(proposer_nouveaux_comptes=True).json()[
                'proposer_nouveaux_comptes'])
        rendu = regler(cle='noter_appel', masque=False).json()
        self.assertFalse(any(g['masque'] for g in rendu['gestes']))
        self.assertTrue(rendu['proposer_nouveaux_comptes'])
        self.assertEqual(self.etats()['noter_appel']['etat'], 'fait')
        for corps in ({}, {'cle': 'noter_appel'}, {'masque': True},
                      {'cle': 'inconnu', 'masque': True}):
            with self.subTest(corps=corps):
                self.assertEqual(regler(**corps).status_code, 400)

    def test_geste_d_une_fonction_eteinte(self):
        """La fonction éteinte n'est ni montrée ni exigée pour « Prêt »."""
        ModuleToggle.objects.create(
            company=self.societe, module='crm', actif=False)
        with mock.patch.object(
                registre, '_gestes_de_l_app',
                lambda nom: [self.gestes['noter_appel']]
                if nom == 'apps.crm' else ()):
            rendu = self.appeler('registre', user=self.directeur).json()
            self.assertNotIn('noter_appel', self.etats(
                masques=preuves.masques_de(self.societe)))
        self.assertEqual(
            (rendu['total'], rendu['en_service']), (24, 23))


# N-12 — qui peut quoi : une ligne par appel, une colonne par acteur.
ACTEURS = (
    'directeur', 'referent', 'referent_d_un_autre', 'commercial_resp',
    'technicien_resp', 'employe', 'collegue', 'etranger', 'portail', 'anonyme')
_P = 'onboarding/prise-en-main/'
_E = _P + 'employes/{employe}/'
#: ``commercial_resp`` et ``technicien_resp`` portent ``users_gerer`` par leur
#: rôle (ASEC10) : ils lisent, accordent, relancent et règlent comme le
#: Directeur, mais ne laissent un mot que s'ils accompagnent l'employé.
#: ``etranger`` est le Directeur d'une AUTRE société.
MATRICE = (
    ('get', _P + 'moi/', None,
     (200, 200, 200, 200, 200, 200, 200, 200, 403, 401)),
    ('post', _P + 'ouvertures/', {'cle': 'noter_appel'},
     (404, 404, 404, 404, 404, 200, 404, 404, 403, 401)),
    ('post', _P + 'plus-tard/', {},
     (404, 404, 404, 404, 404, 200, 404, 404, 403, 401)),
    ('get', _P + 'suivi/', None,
     (200, 200, 200, 200, 200, 403, 403, 200, 403, 401)),
    ('get', _P + 'referents/?employe={employe}', None,
     (200, 403, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('get', _P + 'registre/', None,
     (200, 403, 403, 200, 200, 403, 403, 200, 403, 401)),
    ('patch', _P + 'registre/', {'cle': 'noter_appel', 'masque': True},
     (200, 403, 403, 200, 200, 403, 403, 200, 403, 401)),
    ('patch', _P + 'registre/', {'proposer_nouveaux_comptes': True},
     (200, 403, 403, 200, 200, 403, 403, 200, 403, 401)),
    ('post', _E + 'accord/', {'accorde': False},
     (200, 403, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('post', _E + 'accord/', {'accorde': True, 'referent': None},
     (200, 403, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('post', _E + 'accord/', {'accorde': True, 'mot': 'Bravo'},
     (200, 403, 403, 403, 403, 403, 403, 404, 403, 401)),
    ('post', _E + 'sait-deja/', {'cle': 'noter_appel'},
     (200, 200, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('post', _E + 'mot/', {'mot': 'Bravo'},
     (200, 200, 403, 403, 403, 403, 403, 404, 403, 401)),
    ('post', _E + 'mot/', {'mot': ''},
     (200, 200, 403, 403, 403, 403, 403, 404, 403, 401)),
    ('post', _E + 'relance/', {'cle': 'noter_appel'},
     (200, 200, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('post', _E + 'validation/', {'decision': 'pas_encore'},
     (403, 200, 403, 403, 403, 403, 403, 404, 403, 401)),
    ('post', _E + 'validation/', {'decision': 'vu_faire'},
     (403, 200, 403, 403, 403, 403, 403, 404, 403, 401)),
    ('post', _E + 'validation/', {'decision': 'moi_meme'},
     (200, 403, 403, 200, 200, 403, 403, 404, 403, 401)),
    ('post', _E + 'validation/', {'decision': 'moi_meme', 'mot': 'Bravo'},
     (200, 403, 403, 403, 403, 403, 403, 404, 403, 401)),
    # « crm_voir » manque au Directeur d'essai comme au Technicien
    # responsable ; un compte sans prise en main n'a pas de fiche d'exemple ; un compte
    # portail n'a jamais « crm_voir », même posé sur un rôle de l'équipe.
    ('get', 'crm/fiche-exemple/', None,
     (403, 404, 404, 404, 403, 200, 404, 403, 403, 401)),
    ('get', 'crm/leads/{exemple}/', None,
     (403, 200, 404, 404, 403, 200, 404, 403, 403, 401)),
    # Un compte portail n'a pas de numéro d'employé à saisir : refusé.
    ('patch', 'auth/me/telephone/', {'phone_number': '+212661850111'},
     (200, 200, 200, 200, 200, 200, 200, 200, 403, 401)),
)


class MatriceDesDroitsTests(SocleGestion):
    """N-12 (contrat K19, K21) — chaque case de ``MATRICE`` est jouée."""

    def setUp(self):
        super().setUp()
        ailleurs = self.creer_societe('Société B', 'pem-b')
        self.anas = self.creer_compte(
            'anas', self.societe, role='Technicien')
        self.comptes = {
            'directeur': self.directeur, 'referent': self.referent,
            'referent_d_un_autre': self.creer_compte('sara', self.societe),
            'commercial_resp': self.creer_compte(
                'rachid', self.societe, role='Commercial responsable',
                droits=list(COMMERCIAL_RESP_PERMISSIONS)),
            'technicien_resp': self.creer_compte(
                'khalid', self.societe, role='Technicien responsable',
                droits=list(TECHNICIEN_RESP_PERMISSIONS)),
            'employe': self.employe, 'collegue': self.collegue,
            'etranger': self.creer_directeur('omar', ailleurs),
            'portail': self.creer_compte(
                'client', self.societe, portee='client'),
            'anonyme': None}
        # Le constat N-12 : Khalid accompagne Anas, pas Yasmine.
        self.accorder(self.anas, referent=self.comptes['technicien_resp'])
        self.voisine = self.creer_compte('nadia', self.societe)
        self.accorder(
            self.voisine, referent=self.comptes['referent_d_un_autre'])
        self.tout_regler(sauf=('noter_appel',))
        self.exemple, _ = creer_exemple(self.employe)

    def jouer(self, acteur, methode, route, corps):
        client = APIClient()
        if self.comptes[acteur]:
            client.force_authenticate(
                get_user_model().objects.get(pk=self.comptes[acteur].pk))
        return getattr(client, methode)('/api/django/' + route.format(
            employe=self.employe.pk, exemple=self.exemple.pk),
            corps, format='json')

    def etat(self):
        """Ce qu'un refus doit laisser intact chez l'employé."""
        return (
            PriseEnMainAccord.objects.filter(user=self.employe).values().get(),
            list(PriseEnMainAvancement.objects.filter(
                user=self.employe).order_by('pk').values()),
            list(PriseEnMainReglages.objects.filter(
                company=self.societe).values()),
            Notification.objects.filter(recipient=self.employe).count())

    def test_matrice(self):
        for methode, route, corps, attendus in MATRICE:
            for acteur, attendu in zip(ACTEURS, attendus, strict=True):
                with self.subTest(route=f'{methode} {route}', corps=corps,
                                  acteur=acteur), transaction.atomic():
                    if (corps or {}).get('decision') == 'vu_faire':
                        PriseEnMainAvancement.objects.create(
                            company=self.societe, user=self.employe,
                            cle='noter_appel', etat='fait', preuve='x',
                            fait_le=timezone.now())
                    avant = self.etat()
                    try:
                        recu = self.jouer(acteur, methode, route, corps)
                        self.assertEqual(
                            recu.status_code, attendu, recu.content[:200])
                        if attendu >= 400 or acteur == 'etranger':
                            self.assertEqual(self.etat(), avant)
                    finally:
                        transaction.set_rollback(True)

    def test_chacun_ne_lit_que_ce_qu_il_suit(self):
        tous = {self.employe.pk, self.anas.pk, self.voisine.pk}
        for acteur, attendus in {
                'directeur': tous, 'commercial_resp': tous,
                'technicien_resp': tous, 'referent': {self.employe.pk},
                'referent_d_un_autre': {self.voisine.pk},
                'etranger': set()}.items():
            with self.subTest(acteur=acteur):
                fiches = self.jouer(
                    acteur, 'get', _P + 'suivi/', None).json()['employes']
                self.assertEqual({f['employe']['id'] for f in fiches
                                  if f['accorde']}, attendus)

    def test_l_ecran_sait_a_qui_on_peut_ecrire(self):
        """``peut_ecrire`` dit d'avance ce que ``mot/`` répondra :
        l'écran n'a aucune règle à recopier."""
        for acteur, attendus in {
                'directeur': {'yasmine', 'anas', 'nadia'},
                'commercial_resp': set(), 'technicien_resp': {'anas'},
                'referent': {'yasmine'}}.items():
            with self.subTest(acteur=acteur):
                fiches = self.jouer(
                    acteur, 'get', _P + 'suivi/', None).json()['employes']
                self.assertEqual({f['employe']['nom'] for f in fiches
                                  if f['peut_ecrire']}, attendus)

    def test_moi_et_le_telephone_ne_touchent_que_soi(self):
        for acteur, compte in self.comptes.items():
            if acteur in ('portail', 'anonyme'):
                continue
            with self.subTest(acteur=acteur):
                self.assertIs(self.jouer(acteur, 'get', (
                    _P + 'moi/?employe={employe}&user={employe}'),
                    None).json()['accorde'], acteur == 'employe')
                numero = f'+2126618501{compte.pk % 100:02d}'
                self.assertEqual(self.jouer(
                    acteur, 'patch', 'auth/me/telephone/', {
                        'phone_number': numero, 'id': self.voisine.pk,
                        'user': self.voisine.pk}).status_code, 200)
                compte.refresh_from_db()
                self.assertEqual(compte.phone_number, numero)
        self.voisine.refresh_from_db()
        self.assertFalse(self.voisine.phone_number)

    def test_accorder_en_se_nommant_referent_permet_le_mot(self):
        """Le mot de l'accord suit le référent que CET appel nomme."""
        rachid = self.comptes['commercial_resp']
        reponse = self.agir('accord', {
            'accorde': True, 'referent': rachid.pk, 'mot': 'Bienvenue',
        }, rachid)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertTrue(reponse.json()['peut_ecrire'])
        self.assertEqual(self.relu().mot, 'Bienvenue')


class TerrainSansVisiteTests(SocleGestion):
    """Z24 A4-13 — sans visite attribuée, rien n'est offert au terrain."""

    PHRASE = 'Ces gestes se feront à votre première vraie visite.'

    def setUp(self):
        super().setUp()
        self.gestes.update({g.cle: g for g in GESTES_DES_VISITES})
        self.terrain = self.creer_compte(
            'imane', self.societe, role='Commercial terrain',
            droits=COMMERCIAL_TERRAIN_PERMISSIONS)
        self.accorder(self.terrain, referent=self.referent)

    def moi(self):
        return self.appeler('moi', user=self.terrain).json()

    def gestes_servis(self):
        return {g['cle']: g['etat']
                for p in self.moi()['paliers'] for g in p['gestes']}

    def attribuer_une_visite(self):
        lead = Lead.objects.create(company=self.societe, nom='Bennis')
        VisiteTerrain.objects.create(
            company=self.societe, lead=lead, commercial=self.terrain)

    def test_sans_visite_la_carte_le_dit_et_le_referent_valide(self):
        self.assertEqual(self.gestes_servis(), {})
        self.assertEqual(self.moi()['attente'], self.PHRASE)
        reponse = self.repondre(
            'vu_faire', self.referent, cible=self.terrain)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertIsNotNone(self.moi()['pret'])
        self.attribuer_une_visite()
        self.assertEqual(self.gestes_servis(), {
            'planifier_visite': 'nouveau', 'terminer_visite': 'nouveau'})

    def test_sans_visite_ses_gestes_a_venir_sont_dits(self):
        """Z26 A5-14 — il lit ce qui l'attend ; rien à venir ensuite."""
        self.assertCountEqual(self.moi()['a_venir'], [
            g.titre for g in GESTES_DES_VISITES
            if g.cle in ('planifier_visite', 'terminer_visite')])
        self.attribuer_une_visite()
        self.assertEqual(self.moi()['a_venir'], [])

    def test_avec_une_visite_les_gestes_sont_offerts(self):
        self.attribuer_une_visite()
        self.assertEqual(self.gestes_servis(), {
            'planifier_visite': 'a_faire', 'terminer_visite': 'a_faire'})
        self.assertIsNone(self.moi()['attente'])
        reponse = self.repondre(
            'vu_faire', self.referent, cible=self.terrain)
        self.assertEqual(reponse.status_code, 400, reponse.content)
