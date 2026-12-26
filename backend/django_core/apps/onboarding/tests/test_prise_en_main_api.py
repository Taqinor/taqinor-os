"""PEM5 — l'employé lit sa prise en main, derrière un interrupteur éteint."""
from datetime import datetime

from rest_framework.test import APIClient

from apps.onboarding import preuves_prise_en_main as preuves
from apps.onboarding.models import (
    PriseEnMainAvancement, PriseEnMainOuverture, PriseEnMainReglages,
)
from apps.onboarding.tests.test_prise_en_main_contrat import echantillon
from apps.onboarding.tests.test_prise_en_main_preuves import SocleTestCase
from apps.roles.permissions_registre import ALL_PERMISSIONS
from core.feature_flags import (
    activer_module, desactiver_module, modules_desactives, societes_avec_module,
)
from core.models import ModuleToggle

BASE = '/api/django/onboarding/prise-en-main/'
NON_ACCORDE = echantillon('moi')['exemple_non_accorde']


def instants(valeur):
    """La même réponse, ses dates comparées comme instants et non en texte.

    Le Maroc est à UTC+0 depuis septembre 2026 ; l'échantillon écrit +01:00.
    """
    if isinstance(valeur, dict):
        return {cle: instants(v) for cle, v in valeur.items()}
    if isinstance(valeur, list):
        return [instants(v) for v in valeur]
    try:
        return datetime.fromisoformat(valeur) if len(valeur) > 19 else valeur
    except (TypeError, ValueError):
        return valeur


class ApiTestCase(SocleTestCase):
    def appeler(self, route, corps=None, user=None, methode=None):
        client = APIClient()
        client.force_authenticate(user or self.employe)
        methode = methode or ('get' if corps is None else 'post')
        return getattr(client, methode)(
            f'{BASE}{route}/', corps, format='json')

    def remplir(self, bloc, accord, nom_referent='Salma Idrissi',
                role_referent='Commercial',
                accorde_le='2027-01-04T08:00:00+01:00'):
        """Met en base l'état que décrit un bloc du contrat."""
        moment = datetime.fromisoformat
        accord.profil = bloc['profil']
        accord.accorde_le = moment(accorde_le)
        accord.referent = self.creer_compte(
            f'referent-{accord.pk}', accord.company, role=role_referent,
            first_name=nom_referent.split()[0],
            last_name=nom_referent.split()[1],
            phone_number=bloc['referent']['telephone'])
        if bloc['mot']:
            accord.mot, accord.mot_par = bloc['mot']['texte'], accord.referent
            accord.mot_le = moment(bloc['mot']['le'])
        if bloc['reponse_referent']:
            accord.reponse_referent = bloc['reponse_referent']['reponse']
            accord.reponse_referent_le = moment(bloc['reponse_referent']['le'])
        if bloc['pret']:
            accord.pret_le = moment(bloc['pret']['le'])
            accord.pret_par = accord.referent
        accord.save()
        for geste in (g for p in bloc['paliers'] for g in p['gestes']):
            if geste['etat'] in preuves.REGLES:
                PriseEnMainAvancement.objects.create(
                    company=accord.company, user=accord.user,
                    cle=geste['cle'], etat=geste['etat'],
                    preuve=geste['preuve'],
                    fait_le=geste['fait_le'] and moment(geste['fait_le']))


class MoiTests(ApiTestCase):
    def test_eteint_par_defaut(self):
        ModuleToggle.objects.all().delete()
        reponse = self.appeler('moi')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json(), NON_ACCORDE)
        for route, corps in (
                ('ouvertures', {'cle': 'ouvrir_file_du_jour'}),
                ('plus-tard', {})):
            with self.subTest(route=route):
                self.assertEqual(self.appeler(route, corps).status_code, 404)
        self.assertFalse(PriseEnMainOuverture.objects.exists())

    def test_societe_sans_ligne_eteinte_partout_puis_allumee_a_l_ecran(self):
        """Aucune commande à lancer : l'écran Applications propose la fonction
        éteinte, l'allumer crée sa ligne, et la voisine ne bouge pas."""
        ModuleToggle.objects.all().delete()
        directeur, voisin = (
            self.creer_compte(
                nom, societe, role='Directeur', droits=ALL_PERMISSIONS)
            for nom, societe in (
                ('directeur-sans-ligne', self.societe),
                ('directeur-voisin', self.creer_societe('V', 'pem-voisine'))))
        ModuleToggle.objects.all().delete()
        fiche = f'employes/{self.employe.pk}/'
        routes = (
            ('suivi', None), ('registre', None),
            ('ouvertures', {'cle': 'ouvrir_file_du_jour'}), ('plus-tard', {}),
            (f'{fiche}accord', {'accorde': True}),
            (f'{fiche}sait-deja', {'cle': 'ouvrir_file_du_jour'}),
            (f'{fiche}mot', {'texte': 'Bienvenue.'}), (f'{fiche}relance', {}),
            (f'{fiche}validation', {'reponse': 'prete'}))
        for route, corps in routes:
            with self.subTest(route=route):
                self.assertEqual(
                    self.appeler(route, corps, user=directeur).status_code,
                    404)

        client = APIClient()
        client.force_authenticate(directeur)
        catalogue = '/api/django/core/modules/'
        ligne = {m['key']: m for m in client.get(catalogue).json()}[
            preuves.INTERRUPTEUR]
        self.assertEqual((ligne['label'], ligne['actif']),
                         ('Prise en main', False))
        self.assertFalse(ModuleToggle.objects.exists())
        reponse = client.post(f'{catalogue}{preuves.INTERRUPTEUR}/activer/')
        self.assertEqual(reponse.status_code, 200)

        self.assertEqual(
            list(ModuleToggle.objects.values_list(
                'company', 'module', 'actif')),
            [(self.societe.pk, preuves.INTERRUPTEUR, True)])
        for route in ('suivi', 'registre'):
            self.assertEqual(
                self.appeler(route, user=directeur).status_code, 200)
            self.assertEqual(
                self.appeler(route, user=voisin).status_code, 404)
        self.assertTrue(self.appeler('moi').json()['accorde'])
        self.assertEqual(societes_avec_module(preuves.INTERRUPTEUR),
                         [self.societe])

    def test_eteindre_le_module_eteint_la_prise_en_main(self):
        desactiver_module(self.societe, 'onboarding')
        self.assertFalse(preuves.interrupteur_allume(self.societe))
        self.assertIn(preuves.INTERRUPTEUR, modules_desactives(self.societe))
        activer_module(self.societe, preuves.INTERRUPTEUR)
        self.assertTrue(preuves.interrupteur_allume(self.societe))

    def test_forme_du_contrat(self):
        for nom in ('exemple', 'exemple_valide'):
            with self.subTest(bloc=nom):
                attendu = echantillon('moi')[nom]
                employe = self.creer_compte(nom, self.creer_societe(nom, nom))
                accord = self.accorder(employe)
                self.remplir(attendu, accord)
                attendu['referent']['id'] = accord.referent_id
                self.assertEqual(
                    instants(self.appeler('moi', user=employe).json()),
                    instants(attendu))

    def test_non_accorde_ne_recoit_rien(self):
        self.assertEqual(
            self.appeler('moi', user=self.collegue).json(), NON_ACCORDE)
        self.accord.accorde = False
        self.accord.save()
        self.assertEqual(self.appeler('moi').json(), NON_ACCORDE)
        self.assertEqual(self.appeler('plus-tard', {}).status_code, 404)

    def test_ouverture_seule_preuve_des_deux_ecrans(self):
        reponse = self.appeler('ouvertures', {'cle': 'ouvrir_file_du_jour'})
        self.assertEqual(reponse.status_code, 200)
        geste = reponse.json()['paliers'][0]['gestes'][0]
        self.assertEqual(
            (geste['cle'], geste['etat'], geste['preuve']),
            ('ouvrir_file_du_jour', 'fait', 'Votre file du jour'))
        self.appeler('ouvertures', {'cle': 'noter_appel'})
        geste = self.appeler(
            'ouvertures', {'cle': 'noter_appel', 'etat': 'fait'},
        ).json()['paliers'][0]['gestes'][1]
        self.assertEqual((geste['cle'], geste['etat']),
                         ('noter_appel', 'a_faire'))
        self.assertEqual(PriseEnMainOuverture.objects.get(
            user=self.employe, cle='noter_appel').nombre, 2)

    def test_ouverture_refuse_toute_autre_cle(self):
        PriseEnMainReglages.objects.create(
            company=self.societe, gestes_masques=['fixer_rappel'])
        for corps in ({'cle': 'inconnu'}, {'cle': 'ouvrir_ma_journee'},
                      {'cle': 'fixer_rappel'}, {'cle': ''}, {}, []):
            with self.subTest(corps=corps):
                reponse = self.appeler('ouvertures', corps)
                self.assertEqual(reponse.status_code, 400)
        self.assertFalse(PriseEnMainOuverture.objects.exists())

    def test_plus_tard_jusqu_a_la_prochaine_connexion(self):
        reponse = self.appeler('plus-tard', {})
        self.assertEqual(reponse.status_code, 200)
        self.assertIsNotNone(reponse.json()['plus_tard_le'])
        self.assertIsNotNone(self.appeler('moi').json()['plus_tard_le'])
        connexion = APIClient().post('/api/django/token/', {
            'username': 'yasmine', 'password': 'mot-de-passe-pem'})
        self.assertEqual(connexion.status_code, 200, connexion.content)
        self.employe.refresh_from_db()
        self.assertIsNone(self.appeler('moi').json()['plus_tard_le'])

    def test_autre_societe_404(self):
        """Un accord posé dans une autre société ne donne rien ici."""
        self.accord.company = self.creer_societe('Société B', 'pem-b')
        self.accord.save()
        self.assertEqual(self.appeler('moi').json(), NON_ACCORDE)
        for route, corps in (
                ('ouvertures', {'cle': 'ouvrir_file_du_jour',
                                'company': self.accord.company_id}),
                ('plus-tard', {'company': self.accord.company_id})):
            with self.subTest(route=route):
                self.assertEqual(self.appeler(route, corps).status_code, 404)
        self.accord.refresh_from_db()
        self.assertIsNone(self.accord.plus_tard_le)

    def test_aucune_route_ne_coche_a_la_demande(self):
        for route in ('moi', 'ouvertures', 'plus-tard'):
            for methode in ('put', 'patch', 'delete'):
                with self.subTest(route=route, methode=methode):
                    self.assertEqual(self.appeler(
                        route, {'etat': 'fait'}, methode=methode).status_code,
                        405)
        self.assertEqual(self.appeler('moi', {'cle': 'noter_appel'})
                         .status_code, 405)

    def test_connexion_requise(self):
        self.assertEqual(APIClient().get(f'{BASE}moi/').status_code, 401)
