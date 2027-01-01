"""ACHT1370 — ce que voit le client : ``GET chantiers/{id}/suivi-client/``
(personnel) et la clé ``suivi_client`` du lien public « technicien en route »
(sans compte) servent la MÊME réponse, suivant le contrat
``contract_samples/chantier_suivi_client.json`` ; liste blanche stricte (aucun
prix, aucune marge, aucun produit, aucun identifiant) ; jeton inconnu, révoqué,
expiré ou chantier annulé ⇒ même 404 neutre.

Nouveau fichier car : module neuf ``suivi_client.py``.

Run :
    python manage.py test apps.installations.tests_suivi_client -v2
"""
import itertools
import json
from datetime import date, time, timedelta
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations import confirmation_pose
from apps.installations.models import (
    Installation, InstallationActivity, Intervention, ReponseDatePose,
)
from apps.installations.models_equipe import Equipe
from apps.installations.models_indispo import IndisponibiliteRessource
from apps.installations.services import create_installation_from_devis
from apps.installations.tasks import alerter_poses_depassees
from apps.notifications.models import Notification
from apps.records.models import Activity
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
PUBLIC = '/api/django/public/installations/intervention/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_suivi_client.json').read_text(encoding='utf-8'))
NEUTRE = {'detail': 'Lien invalide ou expiré.'}
CONTRAT_CONFIRMATION = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                                   / 'chantier_confirmation_date_pose.json').read_text(encoding='utf-8'))
MOTS_INTERDITS = ('prix', 'cout', 'marge', 'montant', 'achat', 'username', 'email', 'produit', 'gps')


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1370-{n}', nom=f'ACHT1370 {n}')


def _cles(valeur):
    """Toutes les clés d'un JSON, à toute profondeur."""
    if isinstance(valeur, dict):
        return set(valeur) | {c for v in valeur.values() for c in _cles(v)}
    if isinstance(valeur, list):
        return {c for v in valeur for c in _cles(v)}
    return set()


class SuiviClientTests(TestCase):
    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur')
        self.commercial = self._user('Commercial', first_name='Salma')
        # PC5-03 (décision de l'orchestrateur, tour 5) et critique M3 : un
        # prénom qui n'est que le début de l'identifiant d'un compte SANS nom
        # de famille n'est pas servi au client. Le chef de ce jeu a donc son
        # nom de famille (jamais montré), comme un vrai compte renseigné.
        self.chef = self._user('Technicien', first_name='Hamza', last_name='Alami',
                               username='hamza.connexion')
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef',
            email=f'acht1370-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-1370-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            created_by=self.commercial)
        self.inst, _ = create_installation_from_devis(devis, self.directeur, self.company)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur Interne Secret', sku=f'OND-1370-{n}',
            prix_vente=Decimal('9876.54'), prix_achat=Decimal('4321.09'), quantite_stock=0)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.PLANIFIE, date_signature=date(2026, 12, 1),
            date_materiel_commande=date(2026, 12, 4),
            date_pose_prevue=date.today() + timedelta(days=3),
            date_pose_fin_prevue=date.today() + timedelta(days=4), duree_pose_jours=2,
            bom=[{'produit_id': self.produit.id, 'designation': self.produit.nom, 'quantite': 1}])
        self.inst.refresh_from_db()
        self.interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.chef,
            date_prevue=date.today() + timedelta(days=3),
            fenetre_debut=time(8, 0), fenetre_fin=time(9, 0))
        self.token = self.interv.ensure_lien_client_token()

    def _user(self, nom, first_name='', username=None, last_name=''):
        return User.objects.create_user(
            username=username or f'acht1370-{next(_seq)}', password='x', company=self.company,
            first_name=first_name, last_name=last_name,
            role=Role.objects.get(company=self.company, nom=nom))

    def _personnel(self, user=None, inst=None):
        return _auth(user or self.directeur).get(f'{BASE}{(inst or self.inst).id}/suivi-client/')

    def test_equipe_heritee_comme_au_planning_pose_sans_personne_et_date_seule(self):
        """Pose sans équipe ni technicien, puis date saisie sans pose datée :
        la page dit l'équipe que disent le planning et la fiche. Sans la
        correction : ``{None, 0}`` puis ``None``."""
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Nord', chef=self.chef)
        equipe.membres.add(self.chef, self.commercial)
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, equipe_ref=equipe)
        attendu = {'chef_prenom': 'Hamza', 'effectif': 2}
        Intervention.objects.filter(pk=self.interv.pk).update(technicien=None)
        self.assertEqual(self._personnel().json()['equipe'], attendu)
        Intervention.objects.filter(pk=self.interv.pk).update(annulee=True)
        self.assertEqual(self._personnel().json()['equipe'], attendu)

    def _public(self, token=None):
        return APIClient().get(f'{PUBLIC}{token or self.token}/')

    def test_public_et_personnel_identiques_et_suivent_le_contrat(self):
        perso, public = self._personnel(), self._public()
        self.assertEqual(perso.status_code, 200, perso.data)
        self.assertEqual(public.status_code, 200, public.data)
        self.assertEqual(public.json()['suivi_client'], perso.json())
        exemple = CONTRAT['exemple']
        self.assertEqual(set(perso.json()), set(exemple))
        self.assertEqual(set(perso.json()['pose']), set(exemple['pose']))
        self.assertEqual(set(perso.json()['equipe']), set(exemple['equipe']))
        self.assertEqual(set(perso.json()['etapes'][0]), set(exemple['etapes'][0]))

    def test_aucune_cle_de_cout_ni_donnee_interne(self):
        """Mutant : servir un coût, un prix ou un nom de produit ⇒ échec."""
        corps = self._public().json()['suivi_client']
        self.assertTrue(_cles(corps) <= _cles(CONTRAT['exemple']) | set(CONTRAT['exemple_document']))
        for cle in _cles(corps):
            for mot in MOTS_INTERDITS:
                self.assertNotIn(mot, cle.lower())
        texte = json.dumps(corps, ensure_ascii=False)
        for interdit in ('4321', '9876', 'Onduleur Interne Secret', 'hamza.connexion',
                         self.inst.reference, '@example.invalid'):
            self.assertNotIn(interdit, texte)

    def test_etapes_en_mots_du_client_et_decisions_en_attente(self):
        corps = self._personnel().json()
        self.assertEqual([e['libelle'] for e in corps['etapes']], [
            'Devis accepté', 'Matériel commandé', 'Pose planifiée', 'Pose', 'Mise en service',
            'Réception avec vous', 'Dossier complet et garanties'])
        self.assertEqual(corps['etape_courante'], 3)
        self.assertEqual([e['etat'] for e in corps['etapes'][:4]], ['fait', 'fait', 'en_cours', 'a_venir'])
        self.assertEqual(corps['etapes'][0]['date'], '2026-12-01')
        self.assertEqual(corps['pose']['fenetre_debut'], '08:00:00')
        self.assertEqual(corps['pose']['confirmation_client']['etat'], 'a_confirmer')  # ACHT1902
        # D-CHL5-47 : le devis accepté porte des prix, la page n'en dit rien.
        self.assertEqual(corps['documents'], [])
        self.assertEqual(corps['equipe'], {'chef_prenom': 'Hamza', 'effectif': 1})
        # ACHT1502 — lead sans commercial : aucun conseiller (l'auteur du
        # devis, « Salma », n'en est pas un) ; la page garde le contact de la
        # société. ACHT1508 — jamais d'image de signature par la porte publique.
        self.assertIsNone(corps['conseiller'])
        self.assertEqual(set(corps['societe']), {'nom', 'telephone'})
        self.assertNotIn('Salma', self._public().content.decode())
        self.assertNotIn('data:image', self._public().content.decode())
        self.assertEqual(corps['client_nom'], 'Bennani')

    def test_acht1508_signature_presente_au_bureau_absente_de_toute_reponse_publique(self):
        """Cochage à l'aveugle (tour 5) — la preuve sur un chantier dont
        l'acte de réception EST signé (et dont le chantier porte aussi un
        tracé) : l'image est servie au bureau qui a le droit
        (``chantiers/<id>/reception/``), et n'est dans AUCUNE réponse de la
        page du client — ni la porte publique, ni l'aperçu « ce que voit le
        client »."""
        from django.apps import apps as registre
        from django.utils import timezone
        trace = 'data:image/png;base64,iVBORw0KGgoTRACEDUCLIENT='
        acte = registre.get_model('documents', 'ActeContractuel')
        pv, _ = acte.objects.get_or_create(
            company=self.company, chantier=self.inst, type='pv_reception')
        acte.objects.filter(pk=pv.pk).update(
            statut='signe', signe_le=timezone.now(), signataire_nom='Omar Chraibi',
            signature_client=trace, mode_signature='sur_place')
        Installation.objects.filter(pk=self.inst.pk).update(
            signature_client=trace, signe_le=timezone.now(), signataire_nom='Omar Chraibi')
        bureau = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/reception/')
        self.assertEqual(bureau.status_code, 200, bureau.content)
        self.assertEqual(bureau.json()['signature']['image'], trace)  # présente avec le droit
        public, apercu = self._public(), self._personnel()
        self.assertEqual((public.status_code, apercu.status_code), (200, 200))
        for reponse in (public, apercu):
            texte = reponse.content.decode()
            self.assertNotIn('data:image', texte)
            self.assertNotIn('TRACEDUCLIENT', texte)
            self.assertNotIn('Omar Chraibi', texte)

    # ── ACHT1520 — garanties et « Dernières nouvelles » ─────────────────────
    def test_garanties_reelles_sinon_aucune_ligne(self):
        self.assertEqual(self._personnel().json()['garanties'], [])  # rien de saisi
        Installation.objects.filter(pk=self.inst.pk).update(
            garantie_installation_mois=24, garantie_etancheite_mois=0)
        self.assertEqual(self._public().json()['suivi_client']['garanties'], [
            {'cle': 'installation', 'libelle': 'Garantie de pose', 'duree_mois': 24}])
        Installation.objects.filter(pk=self.inst.pk).update(garantie_etancheite_mois=120)
        self.assertEqual(self._personnel().json()['garanties'], [
            {'cle': 'installation', 'libelle': 'Garantie de pose', 'duree_mois': 24},
            {'cle': 'etancheite', 'libelle': "Garantie d'étanchéité", 'duree_mois': 120}])

    def test_nouvelles_passages_d_etape_dates_en_mots_du_client(self):
        corps = self._public().json()['suivi_client']
        self.assertEqual(corps['nouvelles'], [
            {'type': 'etape', 'date': '2026-12-04', 'texte': 'Votre matériel est commandé.',
             'photo_url': None},
            {'type': 'etape', 'date': '2026-12-01', 'texte': 'Votre devis est accepté.',
             'photo_url': None}])
        # Une étape pas encore atteinte, même datée, n'est pas une nouvelle ;
        # une étape atteinte sans date non plus (rien d'inventé).
        Installation.objects.filter(pk=self.inst.pk).update(
            date_mise_en_service=date(2026, 12, 20), date_materiel_commande=None)
        self.assertEqual([n['texte'] for n in self._personnel().json()['nouvelles']],
                         ['Votre devis est accepté.'])

    def test_conseiller_et_salutation_lus_aux_selecteurs_de_l_entete(self):
        """ACHT1501 / ACHT1502 — la page appelle les sélecteurs de l'en-tête,
        sans recopier leur règle ; sans numéro, ``telephone`` est ``null``."""
        from unittest import mock

        from apps.installations import entete_chantier
        salut = {'civilite': 'M.', 'prenom': 'Youssef', 'nom': 'Bennani', 'appel': 'M. Bennani'}
        with mock.patch.object(entete_chantier, 'salutation_client', create=True,
                               return_value=salut), \
                mock.patch.object(entete_chantier, 'conseiller_du_chantier', create=True,
                                  return_value={'prenom': 'Nadia', 'nom': 'Nadia Idrissi',
                                                'telephone': '0661000000'}):
            corps = self._public().json()['suivi_client']
            self.assertEqual(corps['salutation_client'], salut)
            self.assertEqual(corps['conseiller'], {'prenom': 'Nadia', 'role': None, 'telephone': '0661000000'})
        with mock.patch.object(entete_chantier, 'conseiller_du_chantier', create=True,
                               return_value={'prenom': 'Nadia', 'nom': 'x', 'telephone': None}):
            self.assertEqual(self._personnel().json()['conseiller'],
                             {'prenom': 'Nadia', 'role': None, 'telephone': None})
        with mock.patch.object(entete_chantier, 'conseiller_du_chantier', create=True,
                               return_value=None):  # pas de commercial : personne
            self.assertIsNone(self._personnel().json()['conseiller'])
            self.assertIsNone(self._public().json()['suivi_client']['conseiller'])

    def test_jeton_inconnu_revoque_expire_ou_chantier_annule_meme_reponse_neutre(self):
        self.assertEqual(self._public('inconnu-xyz').json(), NEUTRE)
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._public()
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Installation.objects.filter(pk=self.inst.pk).update(annule=False)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=date.today() - timedelta(days=5))
        self.assertEqual(self._public().status_code, 200)  # PC5-01 : chantier non réceptionné
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.CLOTURE, date_cloture=date.today() - timedelta(days=5))
        r = self._public()
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=None)
        r = self._public()
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))

    # ── PT-18 — « Demander un nouveau lien » depuis un lien mort ───────────
    def _demander_lien(self, token=None):
        return APIClient().post(f'{PUBLIC}{token or self.token}/nouveau-lien/')

    def _demandes(self):
        return Activity.objects.filter(
            object_id=self.inst.pk, summary='Le client demande un nouveau lien de suivi')

    def _tuer_le_lien(self):
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=date.today() - timedelta(days=5))
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.CLOTURE, date_cloture=date.today() - timedelta(days=5))

    def _lien_du_bureau(self):
        return _auth(self.directeur).get(f'/api/django/installations/interventions/{self.interv.pk}/lien-client/')

    def test_pt15_recu_depuis_8_jours_dossier_en_attente_le_lien_s_ouvre_puis_se_ferme_complet(self):
        il_y_a = date.today() - timedelta(days=8)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=il_y_a)
        chantier = Installation.objects.filter(pk=self.inst.pk)
        for champs, code in (
                ({'statut': 'receptionne', 'date_reception': il_y_a,
                  'regime_8221': 'declaration_bt', 'dossier_statut': 'a_deposer'}, 200),
                ({'dossier_statut': 'depose'}, 200),
                ({'statut': 'cloture', 'date_cloture': il_y_a}, 200),  # accord encore attendu
                ({'dossier_statut': 'approuve', 'dossier_date_approbation': date.today()}, 200),  # grâce
                ({'dossier_date_approbation': il_y_a}, 404)):
            chantier.update(**champs)
            self.assertEqual(self._public().status_code, code, champs)

    def test_pt15_lien_mort_le_bureau_en_obtient_un_neuf_qui_s_ouvre_30_jours(self):
        vivant = self._lien_du_bureau()
        self.assertEqual(vivant.json()['token'], self.token)  # encore ouvert : le même
        self._tuer_le_lien()
        self.assertEqual(self._public().status_code, 404)
        neuf = self._lien_du_bureau().json()['token']
        self.assertNotEqual(neuf, self.token)
        self.assertEqual(self._public(neuf).status_code, 200)
        self.assertEqual(self._public().status_code, 404)  # l'ancien reste mort
        self.assertEqual(self._lien_du_bureau().json()['token'], neuf)
        for jours, code in ((30, 200), (31, 404)):
            vieux = f'r{date.today() - timedelta(days=jours):%Y%m%d}_{neuf[10:]}'
            Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=vieux)
            self.assertEqual(self._public(vieux).status_code, code, jours)

    def test_pt15_chantier_annule_aucun_lien_a_envoyer(self):
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._lien_du_bureau()
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('annulé', r.json()['detail'])

    def test_pt18_lien_mort_un_appui_cree_une_tache_et_previent_le_responsable(self):
        Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=self.chef)
        self._tuer_le_lien()
        r = self._demander_lien()
        self.assertEqual((r.status_code, r.json()), (200, {'detail': 'Demande envoyée.'}))
        tache = self._demandes().get()
        self.assertEqual((tache.assigned_to, tache.company, tache.done), (self.chef, self.company, False))
        recues = Notification.objects.filter(recipient=self.chef, link=f'/chantiers?id={self.inst.pk}')
        self.assertEqual(recues.count(), 1)
        # un deuxième appui : même réponse, rien de plus
        self.assertEqual(self._demander_lien().json(), r.json())
        self.assertEqual((self._demandes().count(), recues.count()), (1, 1))

    def test_pt18_jeton_inconnu_ou_lien_encore_servi_meme_reponse_et_rien_de_cree(self):
        self._tuer_le_lien()
        mort = self._demander_lien()
        inconnu = self._demander_lien('inconnu-xyz')
        self.assertEqual((inconnu.status_code, inconnu.json()), (mort.status_code, mort.json()))
        self.assertEqual(Activity.objects.filter(summary__contains='nouveau lien').count(), 1)
        self._demandes().delete()
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.PLANIFIE, date_cloture=None)
        vivant = self._demander_lien()
        self.assertEqual((vivant.status_code, vivant.json()), (mort.status_code, mort.json()))
        self.assertFalse(self._demandes().exists())

    def test_pt18_sans_responsable_ni_createur_actif_la_demande_va_au_conseiller(self):
        self._tuer_le_lien()
        User.objects.filter(pk=self.directeur.pk).update(is_active=False)
        Lead.objects.filter(pk=self.inst.lead_id).update(owner=self.commercial)
        self._demander_lien()
        self.assertEqual(self._demandes().get().assigned_to, self.commercial)

    def test_autre_societe_404(self):
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1370-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        self.assertEqual(self._personnel(user=intrus).status_code, 404)

    # ── ACHT1519 — date de pose unique, chronologie, rien dans le passé ─────
    def test_fin_de_pose_suit_la_regle_unique_pas_la_fin_prevue_brute(self):
        """Un dernier jour de pose planifié APRÈS la fin prévue : c'est lui la
        fin servie (``date_de_pose.fin_de_pose``). Mutant : relire
        ``date_pose_fin_prevue`` seule ⇒ échec."""
        dernier = date.today() + timedelta(days=6)
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.chef,
            date_prevue=dernier)
        pose = self._personnel().json()['pose']
        self.assertEqual(pose['date_debut'], (date.today() + timedelta(days=3)).isoformat())
        self.assertEqual(pose['date_fin'], dernier.isoformat())
        self.assertIs(pose['a_venir'], True)

    # ── début RÉEL de la pose (une date prévue n'est pas un début) ──────────
    def _pose_passee(self, statut):
        """Pose prévue de J-5 à J-3, chantier au ``statut`` ; rien de fait."""
        jour = timezone.localdate()
        prevus = [jour - timedelta(days=n) for n in (5, 4, 3)]
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=prevus[0])
        journees = [self.interv] + [
            Intervention.objects.create(
                company=self.company, installation=self.inst,
                type_intervention=Intervention.Type.POSE, technicien=self.chef, date_prevue=d)
            for d in prevus[1:]]
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=statut, date_signature=jour - timedelta(days=30),
            date_materiel_commande=jour - timedelta(days=20), date_pose_prevue=prevus[0],
            date_pose_fin_prevue=jour + timedelta(days=4))
        return prevus, journees

    def _page(self):
        corps = self._public().json()['suivi_client']
        etape = next(e for e in corps['etapes'] if e['cle'] == 'en_cours')
        return corps, etape, [n['texte'] for n in corps['nouvelles']]

    def test_commencee_dit_la_premiere_journee_faite_pas_la_date_prevue(self):
        """Prévue J-5 sur trois jours, seule J-4 est faite : « commencée » dit
        J-4 ; la fin saisie J+4 est servie. Sans la correction : J-5."""
        prevus, journees = self._pose_passee(Installation.Statut.EN_COURS)
        Intervention.objects.filter(pk=journees[1].pk).update(
            statut=Intervention.Statut.TERMINEE,
            arrivee_site_le=timezone.now() - timedelta(days=4))
        corps, etape, textes = self._page()
        self.assertIs(corps['pose']['commencee'], True)
        self.assertEqual(corps['pose']['date_debut'], prevus[1].isoformat())
        self.assertEqual(etape['date'], prevus[1].isoformat())
        self.assertIn('La pose a commencé.', textes)
        self.assertEqual(corps['pose']['date_fin'],
                         (timezone.localdate() + timedelta(days=4)).isoformat())

    def test_rien_de_fait_la_pose_reste_prevue_jamais_commencee(self):
        """Dates prévues passées, aucune journée faite, rien au journal :
        chantier « Planifié » comme « En cours », la pose n'est pas dite
        commencée. Sans la correction : « En cours » la datait de J-5."""
        self._pose_passee(Installation.Statut.PLANIFIE)
        for statut in (Installation.Statut.PLANIFIE, Installation.Statut.EN_COURS):
            Installation.objects.filter(pk=self.inst.pk).update(statut=statut)
            corps, etape, textes = self._page()
            self.assertIs(corps['pose']['commencee'], False, statut)
            self.assertIsNone(etape['date'], statut)
            self.assertNotIn('La pose a commencé.', textes, statut)

    def test_passage_en_cours_en_retard_jamais_dit_debut_de_pose(self):
        """Aucune arrivée pointée, chantier passé « En cours »
        aujourd'hui : la date reste PRÉVUE, rien n'a « commencé » ; la date
        réelle saisie J-5 fait foi. Sans la correction : aujourd'hui."""
        self._pose_passee(Installation.Statut.EN_COURS)
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst,
            kind=InstallationActivity.Kind.MODIFICATION, field='statut',
            new_value=str(Installation.Statut.EN_COURS.label))
        aujourd_hui = timezone.localdate()
        corps, etape, textes = self._page()
        self.assertIs(corps['pose']['commencee'], False)
        self.assertIsNone(etape['date'])
        self.assertNotIn('La pose a commencé.', textes)
        self.assertNotEqual(corps['pose']['date_debut'], aujourd_hui.isoformat())
        posee = aujourd_hui - timedelta(days=5)
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_reelle=posee)
        corps, etape, textes = self._page()
        self.assertIs(corps['pose']['commencee'], True)
        self.assertEqual((corps['pose']['date_debut'], etape['date']), (posee.isoformat(),) * 2)
        self.assertIn('La pose a commencé.', textes)

    def _pose_cliquee_aujourd_hui(self, prevue):
        """Pose « Terminée » puis chantier « En cours » et « Installé », tout
        cliqué aujourd'hui, sans pointage : les deux estampilles sont là."""
        aujourd_hui = timezone.localdate()
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=prevue, statut=Intervention.Statut.TERMINEE,
            date_realisee=aujourd_hui, arrivee_site_le=None)
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_prevue=prevue, date_pose_fin_prevue=None, date_pose_reelle=None,
            date_signature=aujourd_hui - timedelta(days=40),
            date_materiel_commande=aujourd_hui - timedelta(days=30))
        for statut in ('en_cours', 'installe'):
            r = _auth(self.directeur).patch(
                f'{BASE}{self.inst.pk}/', {'statut': statut}, format='json')
            self.assertEqual(r.status_code, 200, r.content)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.date_pose_reelle, aujourd_hui)  # l'estampille du clic

    def _pose_lue(self):
        """``(date_debut, periode, date d'étape, « a commencé »)`` de la page
        du client (égale à l'aperçu), puis l'étape « En cours » de la fiche."""
        corps, etape, textes = self._page()
        self.assertEqual(self._personnel().json()['pose'], corps['pose'])
        self.assertIs(corps['pose']['commencee'], False)  # finie, pas en cours
        frise = next(e for e in self._bureau()[1]['frise'] if e['cle'] == 'en_cours')
        return ((corps['pose']['date_debut'], corps['pose']['periode'], etape['date'],
                 'La pose a commencé.' in textes), (frise['date'], frise['mention']))

    def test_pose_pointee_il_y_a_huit_jours_statuts_cliques_aujourd_hui(self):
        """Le cas du rejeu (posé le 16, tout cliqué le 24) : l'arrivée pointée,
        puis la date réelle saisie, disent le vrai jour. Mutant : relire le
        journal ou une estampille ⇒ aujourd'hui, échec."""
        from apps.installations.entete_chantier import _jour
        posee = timezone.localdate() - timedelta(days=8)
        attendu = (posee.isoformat(), f'pose le {_jour(posee)}', posee.isoformat(), True)
        self._pose_cliquee_aujourd_hui(posee - timedelta(days=1))
        interv = Intervention.objects.filter(pk=self.interv.pk)
        interv.update(arrivee_site_le=timezone.now() - timedelta(days=8))
        self.assertEqual(self._pose_lue()[0], attendu)
        interv.update(arrivee_site_le=None)
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_reelle=posee)
        self.assertEqual(self._pose_lue()[0], attendu)

    def test_trou_1_pose_sans_date_prevue_terminee_en_retard_aucune_date(self):
        """Aucune date prévue, « Terminée » cliquée en retard : le client ne lit
        aucune date de pose, le bureau « à renseigner ». Sans la correction : le
        jour du clic."""
        self._pose_cliquee_aujourd_hui(None)
        self.assertEqual(self._public().status_code, 200)  # la page du client reste
        self.assertEqual(self._pose_lue(), (
            (None, None, None, False), (None, 'à renseigner')))

    def test_trou_2_faite_et_cliquee_le_lendemain_du_jour_prevu(self):
        """Prévue hier, cliquée aujourd'hui sans pointage : la date prévue est
        dite PRÉVUE, jamais comme le jour de la pose. Sans la correction : la
        pose était dite commencée et faite hier."""
        from apps.installations.entete_chantier import _jour
        prevue = timezone.localdate() - timedelta(days=1)
        self._pose_cliquee_aujourd_hui(prevue)
        self.assertEqual(self._pose_lue(), (
            (prevue.isoformat(), f'pose prévue le {_jour(prevue)} — terminée', None, False),
            (None, f'prévu {_jour(prevue)}')))

    # ── une date dite au client n'est jamais le jour d'un clic ──────────────
    #: Étape -> champ de la date réelle saisie (« Planifié » n'en a pas).
    DATE_SAISIE = {'materiel_commande': 'date_materiel_commande',
                   'installe': 'date_mise_en_service', 'receptionne': 'date_reception',
                   'cloture': 'dossier_date_approbation'}

    def _cliquer(self, cle):
        """Le chantier passe AUJOURD'HUI de l'étape précédente à ``cle``, sans
        date saisie, par la vraie cascade du statut (estampilles et journal)."""
        from apps.installations.services import changer_statut_chantier
        ordre = [str(s) for s in Installation.STATUT_ORDER]
        InstallationActivity.objects.filter(installation=self.inst, field='statut').delete()
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=ordre[ordre.index(cle) - 1], cloture_verrouillee=False,
            date_signature=timezone.localdate() - timedelta(days=40),
            date_materiel_commande=None, date_pose_reelle=None, date_mise_en_service=None,
            date_reception=None, date_cloture=None, dossier_date_approbation=None)
        changer_statut_chantier(Installation.objects.get(pk=self.inst.pk), cle,
                                self.directeur, verifier_gates=False)

    def _etape_du_client(self, cle):
        """``(libellé, date, texte de sa nouvelle ou None)`` sur la page du
        client, égale à l'aperçu ; AUCUNE étape ni nouvelle n'est datée
        d'aujourd'hui."""
        from apps.installations.suivi_client import NOUVELLE_D_ETAPE
        reponse = self._public()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        corps = reponse.json()['suivi_client']
        self.assertEqual(self._personnel().json(), corps)
        jours = [ligne['date'] for ligne in corps['etapes'] + corps['nouvelles']]
        self.assertNotIn(timezone.localdate().isoformat(), jours, cle)
        etape = next(e for e in corps['etapes'] if e['cle'] == cle)
        textes = [n['texte'] for n in corps['nouvelles'] if n['date'] == etape['date']]
        dite = NOUVELLE_D_ETAPE.get(cle)
        return etape['libelle'], etape['date'], dite if dite in textes else None

    def test_etape_cliquee_aujourd_hui_sans_date_aucune_date_au_client(self):
        """Chaque étape cliquée aujourd'hui sans date saisie : faite, sans jour
        ni nouvelle ; la frise du bureau garde le jour du passage. Sans la
        correction : le jour du clic."""
        from apps.installations.suivi_client import MOTS_DU_CLIENT
        aujourd_hui = timezone.localdate().isoformat()
        for cle in ('materiel_commande', 'planifie', 'installe', 'receptionne', 'cloture'):
            with self.subTest(etape=cle):
                self._cliquer(cle)
                self.assertEqual(self._etape_du_client(cle), (MOTS_DU_CLIENT[cle], None, None))
                self.assertNotIn('Votre pose est planifiée.', self._page()[2])
                frise = next(e for e in self._bureau()[1]['frise'] if e['cle'] == cle)
                self.assertEqual(frise['date'], aujourd_hui)

    def test_etape_cliquee_aujourd_hui_date_reelle_saisie_il_y_a_huit_jours(self):
        from apps.installations.suivi_client import MOTS_DU_CLIENT, NOUVELLE_D_ETAPE
        reel = timezone.localdate() - timedelta(days=8)
        for cle, champ in self.DATE_SAISIE.items():
            with self.subTest(etape=cle):
                self._cliquer(cle)
                Installation.objects.filter(pk=self.inst.pk).update(**{champ: reel})
                if cle == 'cloture':  # sans PV signé, le dossier n'est pas dit complet
                    self.assertEqual(self._etape_du_client(cle)[1:], (None, None))
                    Installation.objects.filter(pk=self.inst.pk).update(signe_le=timezone.now())
                # La réception se dit au PV signé, jamais à la date seule :
                # ni jour sur l'étape, ni phrase (ZB-2).
                attendu = (None, None) if cle == 'receptionne' else (
                    reel.isoformat(), NOUVELLE_D_ETAPE[cle])
                self.assertEqual(self._etape_du_client(cle), (MOTS_DU_CLIENT[cle], *attendu))

    def test_etape_cliquee_aujourd_hui_fait_constate_il_y_a_huit_jours(self):
        """Sans saisie sur le chantier, le fait constaté date l'étape : bon de
        commande parti (jamais un brouillon), arrivée pointée de la mise en
        service, signature du PV de réception, acceptation du devis."""
        from django.apps import apps as registre
        from apps.stock.models import BonCommandeFournisseur, Fournisseur
        instant = timezone.now() - timedelta(days=8)
        reel = timezone.localtime(instant).date()
        fournisseur = Fournisseur.objects.create(company=self.company, nom='Fournisseur J8')
        for statut, jours in (('envoye', 8), ('brouillon', 20)):
            BonCommandeFournisseur.objects.create(
                company=self.company, reference=f'BCF-{statut}-{self.inst.pk}',
                fournisseur=fournisseur, chantier_origine=self.inst, statut=statut,
                date_commande=timezone.localdate() - timedelta(days=jours))
        self._cliquer('materiel_commande')
        self.assertEqual(self._etape_du_client('materiel_commande')[1], reel.isoformat())
        Intervention.objects.create(
            company=self.company, installation=self.inst, date_prevue=reel,
            type_intervention=Intervention.Type.MISE_EN_SERVICE, arrivee_site_le=instant)
        self._cliquer('installe')
        self.assertEqual(self._etape_du_client('installe')[:2],
                         ('Mise en service', reel.isoformat()))
        acte = registre.get_model('documents', 'ActeContractuel')
        pv, _ = acte.objects.get_or_create(
            company=self.company, chantier=self.inst, type='pv_reception')
        acte.objects.filter(pk=pv.pk).update(statut='signe', signe_le=instant)
        self._cliquer('receptionne')
        self.assertEqual(self._etape_du_client('receptionne')[1:],
                         (reel.isoformat(), 'La réception est faite avec vous.'))
        # « Signé » cliqué aujourd'hui : l'acceptation du devis fait foi.
        InstallationActivity.objects.create(
            company=self.company, installation=self.inst, field='statut',
            kind=InstallationActivity.Kind.MODIFICATION,
            new_value=str(Installation.Statut.SIGNE.label))
        Installation.objects.filter(pk=self.inst.pk).update(date_signature=timezone.localdate())
        Devis.objects.filter(pk=self.inst.devis_id).update(date_acceptation=None)
        self.assertIsNone(self._etape_du_client('signe')[1])
        Devis.objects.filter(pk=self.inst.devis_id).update(date_acceptation=reel)
        self.assertEqual(self._etape_du_client('signe')[1], reel.isoformat())

    def test_etape_sans_fait_mais_planifiee_est_dite_prevue(self):
        """Seule une date planifiée existe : elle est dite « prévue », jamais
        comme la date du fait, avant comme après le clic ; un jour prévu dépassé
        n'est plus annoncé sur une étape à venir."""
        from apps.installations.models import JalonProjet
        from apps.installations.suivi_client import _jour_en_lettres
        self.assertEqual(_jour_en_lettres(date(2026, 12, 28)), '28 décembre')
        prevu = timezone.localdate() + timedelta(days=5)
        mes = Intervention.objects.create(
            company=self.company, installation=self.inst, date_prevue=prevu,
            type_intervention=Intervention.Type.MISE_EN_SERVICE)
        JalonProjet.objects.update_or_create(
            installation=self.inst, phase='reception',
            defaults={'company': self.company, 'libelle': 'Réception', 'date_cible': prevu})
        attendus = {'installe': f'Mise en service, prévue le {_jour_en_lettres(prevu)}',
                    'receptionne': f'Réception avec vous, prévue le {_jour_en_lettres(prevu)}'}
        for cle, libelle in attendus.items():
            with self.subTest(etape=cle):
                self.assertEqual(self._etape_du_client(cle), (libelle, None, None))  # à venir
                self._cliquer(cle)
                self.assertEqual(self._etape_du_client(cle), (libelle, None, None))
        self._cliquer('planifie')
        Intervention.objects.filter(pk=mes.pk).update(
            date_prevue=timezone.localdate() - timedelta(days=2))
        self.assertEqual(self._etape_du_client('installe')[0], 'Mise en service')

    def _bureau(self):
        """``(date_pose de la carte, fiche)`` par les routes du bureau."""
        api = _auth(self.directeur)
        liste = api.get(BASE).json()
        carte = next(c for c in (liste['results'] if isinstance(liste, dict) else liste)
                     if c['id'] == self.inst.pk)
        fiche = api.get(f'{BASE}{self.inst.pk}/').json()
        return carte['date_pose'], fiche

    def test_debut_reel_meme_valeur_carte_fiche_et_page_du_client(self):
        """Une valeur, une source : prévue J-5 sur trois jours, seule J-4 est
        faite ⇒ la carte, l'en-tête et la frise de la fiche et la page du
        client disent J-4. Sans la correction : le bureau disait J-5. Puis,
        sans journée faite : plus personne ne dit « commencée », le passage au
        journal n'y change rien, la date réelle saisie date les six lectures."""
        prevus, journees = self._pose_passee(Installation.Statut.EN_COURS)
        Intervention.objects.filter(pk=journees[1].pk).update(
            statut=Intervention.Statut.TERMINEE,
            arrivee_site_le=timezone.now() - timedelta(days=4))

        def lectures():
            date_carte, fiche = self._bureau()
            corps, etape, _textes = self._page()
            frise = next(e['date'] for e in fiche['frise'] if e['cle'] == 'en_cours')
            return ([date_carte, fiche['date_pose'], fiche['equipe_pose']['date_debut'], frise,
                     corps['pose']['date_debut'], etape['date']],
                    (fiche['equipe_pose']['commencee'], corps['pose']['commencee']))
        self.assertEqual(lectures(), ([prevus[1].isoformat()] * 6, (True, True)))

        Intervention.objects.filter(pk=journees[1].pk).update(
            statut=Intervention.Statut.A_PREPARER, arrivee_site_le=None)
        date_carte, fiche = self._bureau()
        corps, etape, _textes = self._page()
        self.assertIs(fiche['equipe_pose']['commencee'], False)
        self.assertIs(corps['pose']['commencee'], False)
        self.assertEqual(date_carte, fiche['equipe_pose']['date_debut'])
        self.assertIsNone(next(e['date'] for e in fiche['frise'] if e['cle'] == 'en_cours'))
        self.assertIsNone(etape['date'])

        InstallationActivity.objects.create(
            company=self.company, installation=self.inst,
            kind=InstallationActivity.Kind.MODIFICATION, field='statut',
            new_value=str(Installation.Statut.EN_COURS.label))
        self.assertEqual(lectures()[1], (False, False))
        saisie = prevus[2]
        Installation.objects.filter(pk=self.inst.pk).update(date_pose_reelle=saisie)
        self.assertEqual(lectures(), ([saisie.isoformat()] * 6, (True, True)))

    def test_pose_commencee_une_seule_date_de_pose_sur_la_page(self):
        """PC3-02 — pose commencée hier, encore un jour demain : le bloc
        « pose » ET l'étape « Pose » disent le PREMIER jour réel (comme la
        fiche), jamais la prochaine journée ni l'estampille du chantier.
        PC3-03 — le compte rendu est servi en chemin relatif."""
        hier, demain = date.today() - timedelta(days=1), date.today() + timedelta(days=1)
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=hier, statut=Intervention.Statut.TERMINEE,
            arrivee_site_le=timezone.now() - timedelta(days=1))
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.chef, date_prevue=demain)
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.EN_COURS, date_pose_prevue=demain)
        corps = self._personnel().json()
        # PC5-02 — deux liens du même chantier (pose d'hier, pose de demain)
        # servent le MÊME prochain jour de présence : celui du chantier.
        self.assertEqual(corps['pose']['prochain_jour'], demain.isoformat())
        liens = [i.ensure_lien_client_token() for i in Intervention.objects.filter(
            installation=self.inst, type_intervention=Intervention.Type.POSE, annulee=False)]
        self.assertGreaterEqual(len(liens), 2)
        servis = {APIClient().get(f'{PUBLIC}{jeton}/').json()['suivi_client']['pose']['prochain_jour']
                  for jeton in liens}
        self.assertEqual(servis, {demain.isoformat()})
        self.assertEqual(corps['pose']['date_debut'], hier.isoformat())
        self.assertIs(corps['pose']['commencee'], True)
        self.assertIs(corps['pose']['a_venir'], False)
        pose = next(e for e in corps['etapes'] if e['cle'] == 'en_cours')
        self.assertEqual(pose['date'], hier.isoformat())
        from apps.installations.suivi_client import _chemin_compte_rendu
        self.assertEqual(_chemin_compte_rendu('abc'), '/intervention-rapport/abc')

    def _dates(self, debut, fin=None, **champs):
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=debut)
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_prevue=debut, date_pose_fin_prevue=fin, **champs)
        self.inst.refresh_from_db()

    def _raison(self):
        return self._public().json()['suivi_client']['pose']['raison_depassee']

    def test_pt13_date_depassee_raison_simple_dite_au_client(self):
        jour = timezone.localdate()
        self.assertIsNone(self._raison())  # à venir
        self._dates(jour - timedelta(days=1), jour)
        self.assertIsNone(self._raison())  # le dernier jour prévu n'est pas passé
        self._dates(jour - timedelta(days=2))
        self.assertEqual(self._raison(), "La pose n'a pas pu commencer à cette date.")
        # Toute l'équipe absente ce jour-là : dit, sans jamais le motif.
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Nord', chef=self.chef)
        equipe.membres.add(self.chef)
        Intervention.objects.filter(pk=self.interv.pk).update(equipe_ref=equipe)
        IndisponibiliteRessource.objects.create(
            company=self.company, equipe=equipe, motif='grippe de Hamza',
            date_debut=jour - timedelta(days=3), date_fin=jour - timedelta(days=1))
        self.assertEqual(self._raison(), "Notre équipe n'était pas disponible à cette date.")
        self.assertNotIn('grippe', self._public().content.decode())
        # La nouvelle date fixée par le bureau remplace l'ancienne, sans reste.
        self._dates(jour + timedelta(days=6))
        pose = self._public().json()['suivi_client']['pose']
        self.assertEqual((pose['date_debut'], pose['a_venir'], pose['raison_depassee']),
                         ((jour + timedelta(days=6)).isoformat(), True, None))

    def test_pt13_le_bureau_recoit_une_tache_par_date_depassee(self):
        jour = timezone.localdate()
        Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=self.chef)
        taches = Activity.objects.filter(
            object_id=self.inst.pk, company=self.company, summary__startswith='Date de pose dépassée')
        self.assertEqual(alerter_poses_depassees(), 0)  # à venir
        self._dates(jour - timedelta(days=1))
        self.assertEqual(alerter_poses_depassees(), 1)
        tache = taches.get()
        self.assertEqual(tache.assigned_to, self.chef)
        self.assertIn(f'{jour - timedelta(days=1):%d/%m/%Y}', tache.summary)
        self.assertTrue(Notification.objects.filter(
            recipient=self.chef, title__startswith='Date de pose dépassée').exists())
        # Rejoué, puis cochée : rien de plus pour la même date.
        taches.update(done=True)
        self.assertEqual(alerter_poses_depassees(), 0)
        # Trop ancienne, pose en cours ou chantier annulé : aucune alerte.
        self._dates(jour - timedelta(days=30))
        self.assertEqual(alerter_poses_depassees(), 0)
        self._dates(jour - timedelta(days=2), statut=Installation.Statut.EN_COURS)
        self.assertEqual(alerter_poses_depassees(), 0)
        self._dates(jour - timedelta(days=2), statut=Installation.Statut.PLANIFIE, annule=True)
        self.assertEqual(alerter_poses_depassees(), 0)
        self.assertEqual(taches.count(), 1)

    def test_pt14_dossier_apres_la_pose_depose_le_aupres_de_qui_accepte_le(self):
        def servi(**champs):
            Installation.objects.filter(pk=self.inst.pk).update(**champs)
            return self._public().json()['suivi_client']['dossier_reseau']

        depose = {'dossier_statut': Installation.DossierStatut.DEPOSE, 'dossier_reference': 'REF-SECRETE',
                  'dossier_operateur': 'ONEE', 'dossier_date_depot': date(2026, 12, 28)}
        self.assertIsNone(servi(**depose))  # la pose n'est pas faite
        lu = servi(statut=Installation.Statut.INSTALLE)
        self.assertEqual(lu, CONTRAT['exemple_dossier_reseau'])
        self.assertNotIn('REF-SECRETE', self._public().content.decode())
        # Rien d'inventé quand rien n'est saisi.
        self.assertEqual(servi(dossier_operateur=' ', dossier_date_depot=None),
                         {'etat': 'depose', 'depose_le': None, 'organisme': None, 'accepte_le': None})
        lu = servi(dossier_statut=Installation.DossierStatut.APPROUVE,
                   dossier_date_approbation=date(2026, 12, 30))
        self.assertEqual((lu['etat'], lu['accepte_le']), ('accepte', '2026-12-30'))
        for vide in (Installation.DossierStatut.A_DEPOSER, Installation.DossierStatut.NON_CONCERNE):
            self.assertIsNone(servi(dossier_statut=vide))

    def test_jamais_une_arrivee_prevue_dans_le_passe(self):
        """Pose datée d'hier (lien encore servi) : ``a_venir`` faux, aucune
        fenêtre d'arrivée, ni dans ``pose`` ni à la racine publique."""
        hier = date.today() - timedelta(days=1)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=hier)
        Installation.objects.filter(pk=self.inst.pk).update(
            date_pose_prevue=hier, date_pose_fin_prevue=None)
        corps = self._public().json()
        pose = corps['suivi_client']['pose']
        self.assertEqual(pose['date_debut'], hier.isoformat())
        self.assertIs(pose['a_venir'], False)
        for bloc in (pose, corps):
            self.assertIsNone(bloc['fenetre_debut'])
            self.assertIsNone(bloc['fenetre_fin'])
        self.assertIsNone(corps['eta_minutes'])

    def test_arrivee_enregistree_plus_de_fenetre_prevue(self):
        from django.utils import timezone
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=date.today(), arrivee_site_le=timezone.now())
        corps = self._public().json()
        self.assertIsNone(corps['fenetre_debut'])
        self.assertIsNone(corps['suivi_client']['pose']['fenetre_debut'])
        self.assertIs(corps['suivi_client']['pose']['a_venir'], True)

    def test_journee_finie_l_equipe_n_est_plus_dite_sur_place(self):
        """Le retour au dépôt vaut fin de journée même noté avant l'heure
        d'arrivée (horloges décalées), comme chez le technicien et au bureau."""
        from django.utils import timezone
        arrivee = timezone.localtime().replace(hour=8, minute=12)
        for retour, sur_place in ((None, True), (arrivee.replace(hour=2), False),
                                  (arrivee.replace(hour=17), False)):
            Intervention.objects.filter(pk=self.interv.pk).update(
                date_prevue=arrivee.date(), arrivee_site_le=arrivee, retour_depot_le=retour)
            self.assertIs(self._public().json()['suivi_client']['pose']['equipe_sur_place'],
                          sur_place, retour)

    def test_chronologie_des_etapes_croissante_ou_date_omise(self):
        """« Matériel commandé · 21 déc. » puis « Pose · 18 déc. » : la date
        qui remonte le temps est omise ; celle d'une étape à venir aussi."""
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.EN_COURS, date_materiel_commande=date(2026, 12, 21),
            date_pose_reelle=date(2026, 12, 18), date_reception=date(2026, 12, 30))
        etapes = {e['cle']: e for e in self._personnel().json()['etapes']}
        self.assertEqual(etapes['signe']['date'], '2026-12-01')
        self.assertEqual(etapes['materiel_commande']['date'], '2026-12-21')
        self.assertEqual(etapes['en_cours']['etat'], 'en_cours')
        self.assertIsNone(etapes['en_cours']['date'])
        self.assertEqual(etapes['receptionne']['etat'], 'a_venir')
        self.assertIsNone(etapes['receptionne']['date'])
        servies = [e['date'] for e in etapes.values() if e['date']]
        self.assertEqual(servies, sorted(servies))

    # ── rejeu tour 2 de la page publique ─────────────────────────────────
    def _etape_materiel(self):
        return next(e for e in self._public().json()['suivi_client']['etapes']
                    if e['cle'] == 'materiel_commande')

    def test_materiel_recu_dit_avec_sa_date_de_reception(self):
        """Commande reçue EN TOTALITÉ : « Matériel reçu » à la date de la
        réception ; partielle ou sans réception : la commande, comme avant."""
        from apps.stock.models import (
            BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur,
            ReceptionFournisseur)
        self.assertEqual(self._etape_materiel()['libelle'], 'Matériel commandé')
        bon = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-T2-{self.inst.pk}',
            fournisseur=Fournisseur.objects.create(company=self.company, nom='Fournisseur T2'),
            chantier_origine=self.inst)
        ligne = LigneBonCommandeFournisseur.objects.create(
            bon_commande=bon, produit=self.produit, quantite=4,
            prix_achat_unitaire=Decimal('100'), quantite_recue=2)
        ReceptionFournisseur.objects.create(
            company=self.company, reference=f'REC-T2-{self.inst.pk}', bon_commande=bon,
            statut=ReceptionFournisseur.Statut.CONFIRME, date_reception=date(2026, 12, 15))
        etape = self._etape_materiel()  # partielle : rien ne change
        self.assertEqual((etape['libelle'], etape['date']), ('Matériel commandé', '2026-12-04'))
        LigneBonCommandeFournisseur.objects.filter(pk=ligne.pk).update(quantite_recue=4)
        corps = self._public()
        etape = next(e for e in corps.json()['suivi_client']['etapes']
                     if e['cle'] == 'materiel_commande')
        self.assertEqual((etape['libelle'], etape['date']), ('Matériel reçu', '2026-12-15'))
        self.assertIn('Votre matériel est reçu.',
                      [n['texte'] for n in corps.json()['suivi_client']['nouvelles']])
        for interdit in ('Fournisseur T2', 'BCF-T2', '100.00'):
            self.assertNotIn(interdit, corps.content.decode())

    def test_salutation_neutre_sans_civilite_ni_prenom(self):
        """Société (ou personne) sans prénom ni civilité : ``appel`` nul, la
        page écrit « Bonjour » ; jamais « Bonjour Coopérative »."""
        Client.objects.filter(pk=self.inst.client_id).update(prenom='', nom='Coopérative Atlas')
        salut = self._public().json()['suivi_client']['salutation_client']
        self.assertIsNone(salut['appel'])
        Lead.objects.filter(pk=self.inst.lead_id).update(civilite='Mme')
        salut = self._public().json()['suivi_client']['salutation_client']
        self.assertEqual((salut['civilite'], salut['appel']), ('Mme', 'Mme Coopérative Atlas'))

    def test_lien_du_client_construit_sur_l_adresse_de_l_ecran(self):
        """Le lien donné au client pointe vers l'ÉCRAN : ``PUBLIC_BASE_URL``
        d'abord ; sans lui, l'origine connue de l'écran qui appelle ; jamais
        une origine inconnue."""
        from django.test import RequestFactory, override_settings
        from apps.installations.field_services import url_page_client
        chemin = '/intervention/abc'
        ecran = RequestFactory().get('/x/', HTTP_ORIGIN='http://ecran.example.invalid:5173')
        with override_settings(PUBLIC_BASE_URL='https://erp.example.invalid/'):
            self.assertEqual(url_page_client(chemin, ecran),
                             'https://erp.example.invalid/intervention/abc')
        with override_settings(PUBLIC_BASE_URL='',
                               CORS_ALLOWED_ORIGINS=['http://ecran.example.invalid:5173']):
            self.assertEqual(url_page_client(chemin, ecran),
                             'http://ecran.example.invalid:5173/intervention/abc')
        with override_settings(PUBLIC_BASE_URL='', CORS_ALLOWED_ORIGINS=[],
                               CSRF_TRUSTED_ORIGINS=[]):
            self.assertEqual(url_page_client(chemin, ecran), 'http://testserver/intervention/abc')

    # ── rejeu de la page publique (C1, clés non servies) ─────────────────
    def test_duree_comptee_du_debut_a_la_fin_quand_elle_n_est_pas_saisie(self):
        """Un seul jour au planning : un jour pour le client, quoi que disent
        la fin prévue (J+4) et la durée saisie ; sans pose datée, elles comptent."""
        def duree(saisie):
            Installation.objects.filter(pk=self.inst.pk).update(duree_pose_jours=saisie)
            return self._personnel().json()['pose']['duree_jours']
        self.assertEqual((duree(None), duree(5)), (1, 1))
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=None)
        self.assertEqual((duree(None), duree(5)), (2, 5))

    def test_date_de_signature_enregistree_ou_absente_jamais_la_creation(self):
        """ACHT1520 — ROUGE sans la correction : sans date de signature, la
        page disait « Votre devis est signé. » au jour de la création du
        chantier et le bloc « Dernières nouvelles » ne disparaissait jamais.
        L'acceptation du devis, elle, est une vraie date."""
        Installation.objects.filter(pk=self.inst.pk).update(
            date_signature=None, date_materiel_commande=None)
        Devis.objects.filter(pk=self.inst.devis_id).update(date_acceptation=None)
        corps = self._public().json()['suivi_client']
        self.assertEqual((corps['etapes'][0]['etat'], corps['etapes'][0]['date']), ('fait', None))
        self.assertEqual(corps['nouvelles'], [])
        Devis.objects.filter(pk=self.inst.devis_id).update(date_acceptation=date(2026, 11, 20))
        corps = self._public().json()['suivi_client']
        self.assertEqual(corps['etapes'][0]['date'], '2026-11-20')
        self.assertEqual([(n['date'], n['texte']) for n in corps['nouvelles']],
                         [('2026-11-20', 'Votre devis est accepté.')])

    def test_civilite_et_telephone_du_conseiller_lus_du_lead(self):
        """ACHT1501 / ACHT1502 — civilité saisie sur le lead ; conseiller = le
        commercial du lead, avec son téléphone, ``null`` s'il n'est pas saisi."""
        lead = Lead.objects.get(pk=self.inst.lead_id)
        Lead.objects.filter(pk=lead.pk).update(civilite='M.', owner=self.commercial)
        suivi = self._public().json()['suivi_client']
        self.assertEqual(suivi['salutation_client']['civilite'], 'M.')
        self.assertEqual(suivi['salutation_client']['appel'], 'M. Bennani')
        self.assertEqual(suivi['conseiller'], {'prenom': 'Salma', 'role': None, 'telephone': None})
        User.objects.filter(pk=self.commercial.pk).update(phone_number='0600000000', poste='Conseillère commerciale')
        self.assertEqual(self._public().json()['suivi_client']['conseiller'],
                         {'prenom': 'Salma', 'role': 'votre conseillère', 'telephone': '0600000000'})

    def test_technicien_nomme_au_client_jamais_un_compte(self):
        """Racine publique ``technicien_nom`` : le prénom SEUL, sinon ``null`` ;
        jamais l'identifiant, un courriel ni la raison sociale."""
        self.assertEqual(self._public().json()['technicien_nom'], 'Hamza')
        self.assertNotIn('Alami', self._public().content.decode())
        for champs in ({'first_name': '', 'last_name': ''},
                       {'first_name': 'Hamza', 'last_name': ''},  # PC5-03 : début de l'identifiant
                       {'first_name': 'hamza.connexion', 'last_name': ''},
                       {'first_name': 'hamza@example.invalid', 'last_name': ''},
                       {'first_name': 'hamza', 'last_name': '', 'email': 'hamza@example.invalid'}):
            User.objects.filter(pk=self.chef.pk).update(**champs)
            corps = self._public().json()
            self.assertIsNone(corps['technicien_nom'], champs)
            # ACHT1519 — « L'équipe de … » ne porte jamais un identifiant.
            self.assertIsNone(corps['suivi_client']['equipe']['chef_prenom'], champs)
            self.assertNotIn('hamza', self._public().content.decode().lower(), champs)
        User.objects.filter(pk=self.chef.pk).update(
            first_name='Hamza', last_name='Alami', email='h.alami@example.invalid')
        # Rejeu C1 — jamais le nom de famille au public, nulle part.
        corps = self._public()
        self.assertEqual(corps.json()['technicien_nom'], 'Hamza')
        self.assertNotIn('Alami', corps.content.decode())


class ConfirmationDatePoseTests(TestCase):
    """ACHT1902 (D-CHL5-3, D-CHL5-16) — confirmation de la date de pose : la
    source ``confirmation_pose.py``, les routes du bureau et la réponse du
    client par son lien de suivi (contrat
    ``contract_samples/chantier_confirmation_date_pose.json``)."""

    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur', 'Salma', 'Idrissi')
        self.technicien = self._user('Technicien', 'Hamza', 'Alami')
        self.inst = self._chantier(self.company, self.directeur)
        self.jour_pose = date.today() + timedelta(days=3)
        self.interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=self.jour_pose, fenetre_debut=time(8, 0), fenetre_fin=time(9, 0))
        self.token = self.interv.ensure_lien_client_token()

    def _user(self, role, prenom='', nom='', company=None):
        company = company or self.company
        return User.objects.create_user(
            username=f'conf-pose-{next(_seq)}', password='x', company=company,
            first_name=prenom, last_name=nom,
            role=Role.objects.get(company=company, nom=role))

    def _chantier(self, company, auteur):
        n = next(_seq)
        client = Client.objects.create(
            company=company, nom='Bennani', prenom='Youssef',
            email=f'conf-pose-{n}@example.invalid')
        lead = Lead.objects.create(company=company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=company, reference=f'DEV-CONF-{n}', client=client, lead=lead,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'), created_by=auteur)
        inst, _ = create_installation_from_devis(devis, auteur, company)
        Installation.objects.filter(pk=inst.pk).update(statut=Installation.Statut.PLANIFIE)
        inst.refresh_from_db()
        return inst

    def _url(self, inst=None):
        return f'{BASE}{(inst or self.inst).pk}/confirmation-date-pose/'

    def _repondre(self, corps, token=None):
        return APIClient().post(f'{PUBLIC}{token or self.token}/date-de-pose/', corps, format='json')

    def _suivi_public(self):
        return APIClient().get(f'{PUBLIC}{self.token}/').json()['suivi_client']['pose']['confirmation_client']

    def _taches(self):
        return Activity.objects.filter(
            company=self.company, object_id=self.inst.pk,
            content_type=ContentType.objects.get_for_model(Installation),
            summary=confirmation_pose.RESUME_TACHE)

    # ── lecture ──────────────────────────────────────────────────────────
    def test_a_confirmer_tant_que_le_client_n_a_pas_repondu(self):
        r = _auth(self.directeur).get(self._url())
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.json()), set(CONTRAT_CONFIRMATION['exemple']))
        attendu = dict(CONTRAT_CONFIRMATION['exemple_a_confirmer'], installation=self.inst.pk,
                       date=self.jour_pose.isoformat())
        self.assertEqual(r.json(), attendu)
        self.assertEqual(self._suivi_public(), {
            'etat': 'a_confirmer', 'date': self.jour_pose.isoformat(),
            'confirmee_le': None, 'canal': None, 'date_proposee': None})

    def test_rien_a_confirmer_une_fois_la_pose_commencee_ou_la_date_passee(self):
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.EN_COURS)
        r = _auth(self.directeur).get(self._url())
        self.assertEqual(r.json(), dict(CONTRAT_CONFIRMATION['exemple_sans_objet'], installation=self.inst.pk))
        self.assertIsNone(self._suivi_public())
        r = self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json(), {'detail': confirmation_pose.MESSAGE_SANS_OBJET})
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.PLANIFIE)
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=date.today() - timedelta(days=1))
        self.inst.refresh_from_db()
        self.assertIsNone(confirmation_pose.date_a_confirmer(self.inst))
        self.assertFalse(ReponseDatePose.objects.exists())

    # ── rejeu G1 : la réponse du client laisse une ligne au fil ──────────
    def _notes_du_fil(self):
        from apps.installations.models import InstallationActivity
        return list(InstallationActivity.objects.filter(
            installation=self.inst, kind='note').order_by('id').values_list('body', flat=True))

    def test_la_reponse_du_client_laisse_une_ligne_lisible_au_fil(self):
        from apps.installations.prochaine_action import _jour
        a = self.jour_pose
        r = self._repondre({'reponse': 'confirmer', 'date': a.isoformat()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._notes_du_fil(), [f'Le client a confirmé la pose du {_jour(a)}.'])
        # Rejouée : aucune ligne de plus.
        self._repondre({'reponse': 'confirmer', 'date': a.isoformat()})
        self.assertEqual(len(self._notes_du_fil()), 1)
        b = a + timedelta(days=2)
        r = self._repondre({'reponse': 'autre_date', 'date': a.isoformat(),
                            'date_proposee': b.isoformat()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._notes_du_fil()[-1],
                         f'Le client propose le {_jour(b)} au lieu du {_jour(a)}.')
        # Le fil servi au bureau la montre.
        fil = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/fil/')
        self.assertEqual(fil.status_code, 200, fil.content)
        self.assertIn(f'Le client propose le {_jour(b)}', fil.content.decode())

    # ── le technicien affecté lit, sans droit d'écrire ───────────────────
    def test_le_technicien_affecte_lit_la_confirmation_sans_pouvoir_cocher(self):
        r = _auth(self.technicien).get(self._url())
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()['etat'], r.json()['peut_confirmer']), ('a_confirmer', False))
        r = _auth(self.technicien).post(
            self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(ReponseDatePose.objects.exists())

    def _cocher_selon(self, role, **chantier):
        """(lecture, droit servi, réponse du POST) pour ``role``, affecté à la pose."""
        compte = self._user(role)
        Intervention.objects.filter(pk=self.interv.pk).update(technicien=compte)
        Installation.objects.filter(pk=self.inst.pk).update(
            technicien_responsable=compte if chantier.get('a_lui') else None)
        api = _auth(compte)
        lu = api.get(self._url())
        lot = api.get(f'{BASE}confirmations-date-pose/')
        r = api.post(self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        if lot.status_code == 200:
            for ligne in lot.json()['confirmations']:
                self.assertEqual(ligne['peut_confirmer'], r.status_code == 200, role)
        return lu.status_code, lu.json().get('peut_confirmer'), r.status_code

    def test_peut_confirmer_est_faux_quand_la_route_refuserait(self):
        for role in ('Directeur', 'Administrateur', 'Responsable', 'Technicien responsable',
                     'Technicien', 'Viewer', 'Utilisateur', 'Commercial', 'Admin Ventes'):
            for a_lui in (True, False):
                with self.subTest(role=role, a_lui=a_lui):
                    lecture, droit, ecriture = self._cocher_selon(role, a_lui=a_lui)
                    self.assertIn(ecriture, (200, 403, 404))
                    if lecture == 200:
                        self.assertIs(droit, ecriture == 200)
                    else:
                        self.assertNotEqual(ecriture, 200)
        # Affecté à la pose d'un chantier qui n'est pas le sien : il lit, sans cocher.
        self.assertEqual(self._cocher_selon('Technicien responsable'), (200, False, 404))
        self.assertEqual(
            self._cocher_selon('Technicien responsable', a_lui=True), (200, True, 200))

    def test_le_technicien_affecte_lit_les_photos_du_chantier_sans_relire(self):
        r = _auth(self.technicien).get(f'{BASE}{self.inst.pk}/photos-client/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()['peut_relire'], r.json()['photos']), (False, []))

    def test_peut_relire_est_faux_hors_de_la_portee_de_la_relecture(self):
        """Affecté à la pose d'un chantier qui n'est pas le sien, le technicien
        responsable lit les photos ; la relecture répond 404, le droit servi est faux."""
        url = f'{BASE}{self.inst.pk}/photos-client/'
        for a_lui, dit in ((False, 'Chantier introuvable.'), (True, 'Photo introuvable.')):
            compte = self._user('Technicien responsable')
            Intervention.objects.filter(pk=self.interv.pk).update(technicien=compte)
            Installation.objects.filter(pk=self.inst.pk).update(
                technicien_responsable=compte if a_lui else None)
            lu = _auth(compte).get(url)
            self.assertEqual((lu.status_code, lu.json()['peut_relire']), (200, a_lui))
            r = _auth(compte).post(f'{url}987654/relire/', {'decision': 'retirer'}, format='json')
            self.assertEqual((r.status_code, r.json()['detail']), (404, dit))

    def test_un_technicien_sans_intervention_sur_le_chantier_recoit_404(self):
        etranger = self._user('Technicien', 'Karim', 'Saidi')
        self.assertEqual(_auth(etranger).get(self._url()).status_code, 404)

    # ── prochaine action : confirmer la pose ─────────────────────────────
    def test_prochaine_action_confirmer_la_pose_tant_que_le_client_n_a_pas_confirme(self):
        from apps.installations.prochaine_action import _action_de_pose
        jour = self.jour_pose
        action = _action_de_pose(self.inst, jour, {'etat': 'a_confirmer'}, True)
        self.assertEqual(action['cle'], 'confirmer_pose')
        self.assertEqual(action['libelle'], 'Confirmer la pose avec Youssef Bennani')
        self.assertIn("n'a pas encore confirmé", action['detail'])
        proposee = jour + timedelta(days=5)
        action = _action_de_pose(self.inst, jour, {
            'etat': 'autre_date_proposee', 'date_proposee': proposee.isoformat()}, True)
        self.assertEqual(action['cle'], 'confirmer_pose')
        self.assertIn('le client propose plutôt le', action['detail'])
        for confirmation in ({'etat': 'confirmee'}, None):
            self.assertEqual(_action_de_pose(self.inst, jour, confirmation, True)['cle'], 'poser')

    # ── critique du lot 3 ────────────────────────────────────────────────
    def _etat(self):
        return _auth(self.directeur).get(self._url()).json()['etat']

    def test_revenir_a_l_ancienne_date_ne_fait_pas_revivre_la_confirmation(self):
        """Date A confirmée, puis B, puis retour à A : à confirmer de nouveau."""
        a, b = self.jour_pose, self.jour_pose + timedelta(days=4)
        self._repondre({'reponse': 'confirmer', 'date': a.isoformat()})
        self.assertEqual(self._etat(), 'confirmee')
        for jour in (b, a):
            self.interv.date_prevue = jour
            self.interv.save()
        ligne = ReponseDatePose.objects.get(installation=self.inst, date_pose=a)
        self.assertIsNotNone(ligne.perimee_le)
        self.assertEqual(self._etat(), 'a_confirmer')
        self.assertEqual(self._suivi_public()['etat'], 'a_confirmer')
        # Le client reconfirme la même date : la réponse revit, sans doublon.
        r = self._repondre({'reponse': 'confirmer', 'date': a.isoformat()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._etat(), 'confirmee')
        self.assertEqual(ReponseDatePose.objects.filter(installation=self.inst, date_pose=a).count(), 1)

    def test_une_pose_partie_n_est_plus_a_confirmer(self):
        Intervention.objects.filter(pk=self.interv.pk).update(statut=Intervention.Statut.SUR_SITE)
        self.inst.refresh_from_db()
        self.assertIsNone(confirmation_pose.date_a_confirmer(self.inst))
        self.assertEqual(self._etat(), 'sans_objet')

    def test_au_deuxieme_jour_de_pose_plus_rien_n_est_a_confirmer(self):
        """Le chantier n'est pas encore « en cours » mais le 1er jour est passé."""
        aujourd_hui = date.today()
        Intervention.objects.filter(pk=self.interv.pk).update(
            date_prevue=aujourd_hui - timedelta(days=1), statut=Intervention.Statut.TERMINEE)
        Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=aujourd_hui)
        self.inst.refresh_from_db()
        self.assertIsNone(confirmation_pose.date_a_confirmer(self.inst))
        self.assertEqual(self._etat(), 'sans_objet')
        self.assertEqual(confirmation_pose.confirmations_date_pose([self.inst]), [])

    def test_une_seule_tache_vivante_par_chantier_close_a_la_confirmation(self):
        """Le client propose le 15, le 16, puis le 15 : une tâche ; il confirme
        ensuite : plus aucune tâche ouverte."""
        j15, j16 = self.jour_pose + timedelta(days=5), self.jour_pose + timedelta(days=6)
        for proposee in (j15, j16, j15):
            r = self._repondre({'reponse': 'autre_date', 'date': self.jour_pose.isoformat(),
                                'date_proposee': proposee.isoformat()})
            self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self._taches().count(), 1)
        tache = self._taches().get()
        self.assertFalse(tache.done)
        self.assertIn(f'{j15:%d/%m/%Y}', tache.note)
        r = self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertFalse(self._taches().filter(done=False).exists())
        self.assertEqual(self._taches().count(), 1)  # rien n'est supprimé

    # ── le client répond par son lien ────────────────────────────────────
    def test_le_client_confirme_par_son_lien_et_le_rejeu_n_ecrit_rien_de_plus(self):
        corps = {'reponse': 'confirmer', 'date': self.jour_pose.isoformat()}
        r = self._repondre(corps)
        self.assertEqual(r.status_code, 200, r.content)
        conf = r.json()['confirmation_client']
        self.assertEqual(set(conf), set(CONTRAT_CONFIRMATION['exemple_reponse_publique']['confirmation_client']))
        self.assertEqual((conf['etat'], conf['canal'], conf['date']),
                         ('confirmee', 'lien_client', self.jour_pose.isoformat()))
        self.assertIsNotNone(conf['confirmee_le'])
        self.assertEqual(self._repondre(corps).json()['confirmation_client'], conf)  # rejeu
        self.assertEqual(ReponseDatePose.objects.filter(installation=self.inst).count(), 1)
        self.assertEqual(self._suivi_public(), conf)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['par'], bureau['canal']),
                         ('confirmee', 'le client', 'lien_client'))
        self.assertFalse(self._taches().exists())

    def test_autre_date_cree_une_tache_et_ne_touche_jamais_le_planning(self):
        proposee = self.jour_pose + timedelta(days=5)
        corps = {'reponse': 'autre_date', 'date': self.jour_pose.isoformat(),
                 'date_proposee': proposee.isoformat()}
        r = self._repondre(corps)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()['confirmation_client'], {
            'etat': 'autre_date_proposee', 'date': self.jour_pose.isoformat(),
            'confirmee_le': None, 'canal': None, 'date_proposee': proposee.isoformat()})
        self.assertEqual(self._repondre(corps).status_code, 200)  # rejeu
        tache = self._taches().get()  # une seule tâche
        self.assertEqual(tache.assigned_to, self.directeur)  # créateur actif du chantier
        self.assertEqual(tache.due_date, date.today())
        self.assertIn(proposee.strftime('%d/%m/%Y'), tache.note)
        self.interv.refresh_from_db()
        self.inst.refresh_from_db()
        self.assertEqual(self.interv.date_prevue, self.jour_pose)  # planning inchangé
        self.assertEqual(Intervention.objects.filter(installation=self.inst).count(), 1)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['date_proposee'], bureau['tache']),
                         ('autre_date_proposee', proposee.isoformat(), tache.pk))
        self.assertIsNone(bureau['par'])
        # Une AUTRE date proposée : la réponse suit et la MÊME tâche vivante
        # porte la dernière date proposée (critique du lot 3 : une seule tâche).
        autre = proposee + timedelta(days=1)
        corps['date_proposee'] = autre.isoformat()
        self.assertEqual(self._repondre(corps).status_code, 200)
        self.assertEqual(self._taches().count(), 1)
        suivie = self._taches().get()
        self.assertEqual(suivie.pk, tache.pk)
        self.assertIn(autre.strftime('%d/%m/%Y'), suivie.note)
        self.assertNotIn(proposee.strftime('%d/%m/%Y'), suivie.note)
        self.assertEqual(ReponseDatePose.objects.filter(installation=self.inst).count(), 1)
        # Le planning n'est toujours pas touché.
        self.interv.refresh_from_db()
        self.assertEqual(self.interv.date_prevue, self.jour_pose)
        self.assertEqual(Intervention.objects.filter(installation=self.inst).count(), 1)

    def test_corps_public_borne_aucun_champ_libre(self):
        j = self.jour_pose.isoformat()
        plus_tard = (self.jour_pose + timedelta(days=5)).isoformat()
        refuses = [
            ({'reponse': 'confirmer', 'date': j, 'message': 'Bonjour'}, 'detail'),
            ({'reponse': 'peut-etre', 'date': j}, 'reponse'),
            ({'reponse': 'confirmer'}, 'date'),
            ({'reponse': 'confirmer', 'date': '23/12/2026'}, 'date'),
            ({'reponse': 'confirmer', 'date': j, 'date_proposee': plus_tard}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j, 'date_proposee': j}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j,
              'date_proposee': date.today().isoformat()}, 'date_proposee'),
            ({'reponse': 'autre_date', 'date': j,
              'date_proposee': (date.today() + timedelta(days=181)).isoformat()}, 'date_proposee'),
            ([1, 2], 'detail'),
        ]
        echecs = []
        for corps, champ in refuses:
            r = self._repondre(corps)
            if r.status_code != 400 or champ not in r.json():
                echecs.append((corps, r.status_code, r.content))
        self.assertEqual(echecs, [])
        self.assertFalse(ReponseDatePose.objects.exists())
        self.assertFalse(self._taches().exists())

    def test_date_lue_perimee_409_en_clair_et_rien_d_ecrit(self):
        ancienne = self.jour_pose
        nouvelle = self.jour_pose + timedelta(days=1)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=nouvelle)
        r = self._repondre({'reponse': 'confirmer', 'date': ancienne.isoformat()})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(nouvelle.strftime('%d/%m/%Y'), r.json()['detail'])
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_mauvais_jeton_404_neutre_sans_rien_ecrire(self):
        corps = {'reponse': 'confirmer', 'date': self.jour_pose.isoformat()}
        r = self._repondre(corps, token='inconnu-xyz')
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._repondre(corps)
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        Installation.objects.filter(pk=self.inst.pk).update(annule=False)
        Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=None)
        r = self._repondre(corps)
        self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_une_reponse_ne_vaut_que_pour_sa_date(self):
        self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        nouvelle = self.jour_pose + timedelta(days=2)
        Intervention.objects.filter(pk=self.interv.pk).update(date_prevue=nouvelle)
        bureau = _auth(self.directeur).get(self._url()).json()
        self.assertEqual((bureau['etat'], bureau['date'], bureau['confirmee_le']),
                         ('a_confirmer', nouvelle.isoformat(), None))
        self.assertEqual(ReponseDatePose.objects.count(), 1)  # rien d'effacé

    # ── le bureau coche une confirmation reçue par téléphone ─────────────
    def test_le_bureau_coche_la_confirmation_par_telephone(self):
        api = _auth(self.directeur)
        r = api.post(self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertEqual(set(corps), set(CONTRAT_CONFIRMATION['exemple']))
        self.assertEqual((corps['etat'], corps['canal'], corps['par'], corps['peut_confirmer']),
                         ('confirmee', 'telephone', 'Salma Idrissi', True))
        r = api.post(self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 200, r.content)  # recocher : même état
        self.assertEqual(ReponseDatePose.objects.count(), 1)
        self.assertEqual(self._suivi_public()['etat'], 'confirmee')

    def test_cocher_une_date_qui_n_est_plus_la_date_de_pose_409(self):
        api = _auth(self.directeur)
        hier = (self.jour_pose - timedelta(days=1)).isoformat()
        r = api.post(self._url(), {'date': hier}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn(self.jour_pose.strftime('%d/%m/%Y'), str(r.json()))
        r = api.post(self._url(), {}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('date', r.json())
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_le_technicien_ne_coche_pas_403(self):
        r = _auth(self.technicien).post(
            self._url(), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 403, r.content)
        self.assertFalse(ReponseDatePose.objects.exists())

    def test_le_lecteur_de_l_etat_ne_lit_pas_403(self):
        commercial = self._user('Commercial', 'Nadia', 'Tazi')
        api = _auth(commercial)
        self.assertEqual(api.get(self._url()).status_code, 403)
        self.assertEqual(api.get(f'{BASE}confirmations-date-pose/').status_code, 403)

    def test_chantier_d_une_autre_societe_404(self):
        from authentication.models import Company
        autre = Company.objects.create(slug=f'conf-pose-x-{next(_seq)}', nom='Autre')
        call_command('init_roles', verbosity=0)
        etranger = self._chantier(autre, self._user('Directeur', company=autre))
        api = _auth(self.directeur)
        self.assertEqual(api.get(self._url(etranger)).status_code, 404)
        r = api.post(self._url(etranger), {'date': self.jour_pose.isoformat()}, format='json')
        self.assertEqual(r.status_code, 404, r.content)
        self.assertFalse(ReponseDatePose.objects.exists())

    # ── en lot (planning, listes) ────────────────────────────────────────
    def test_lot_une_ligne_par_chantier_a_confirmer_les_sans_objet_ecartes(self):
        sans_date = self._chantier(self.company, self.directeur)  # aucune date de pose
        Installation.objects.filter(pk=sans_date.pk).update(date_pose_prevue=None)
        self._repondre({'reponse': 'confirmer', 'date': self.jour_pose.isoformat()})
        r = _auth(self.directeur).get(f'{BASE}confirmations-date-pose/')
        self.assertEqual(r.status_code, 200, r.content)
        lignes = r.json()['confirmations']
        self.assertEqual([ligne['installation'] for ligne in lignes], [self.inst.pk])
        self.assertEqual(set(lignes[0]), set(CONTRAT_CONFIRMATION['exemple_lot']['confirmations'][0]))
        self.assertEqual((lignes[0]['etat'], lignes[0]['par']), ('confirmee', 'le client'))
        seule = _auth(self.directeur).get(self._url()).json()
        self.assertEqual(lignes[0], seule)  # même source, même valeur


class PhotosClientTests(TestCase):
    """ACHT1903 (D-CHL5-4) — trois photos pour le client : le technicien
    choisit, le bureau relit, seules les acceptées paraissent sur la page
    publique (contrat ``contract_samples/intervention_photos_client.json``)."""
    setUp = ConfirmationDatePoseTests.setUp
    _user = ConfirmationDatePoseTests._user
    _chantier = ConfirmationDatePoseTests._chantier
    INTERVENTIONS = '/api/django/installations/interventions/'
    PHOTO_PUBLIQUE = '/api/django/public/installations/photo-client/'

    def _photo(self, interv=None, nom='slot:panneaux_en_pose|a.jpg', mime='image/jpeg'):
        from apps.records.models import Attachment
        interv = interv or self.interv
        return Attachment.objects.create(
            company=interv.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=interv.pk, file_key=f'k/{next(_seq)}', filename=nom, mime=mime)

    def _choisir(self, ids, user=None, interv=None):
        return _auth(user or self.technicien).post(
            f'{self.INTERVENTIONS}{(interv or self.interv).pk}/photos-client/',
            {'photos': ids}, format='json')

    def _relire(self, photo_id, decision, user=None, inst=None):
        return _auth(user or self.directeur).post(
            f'{BASE}{(inst or self.inst).pk}/photos-client/{photo_id}/relire/',
            {'decision': decision}, format='json')

    def _nouvelles_photo(self):
        corps = APIClient().get(f'{PUBLIC}{self.token}/').json()['suivi_client']
        return [n for n in corps['nouvelles'] if n['type'] == 'photo']

    def test_acht1520_garanties_deux_etapes_et_photo_relue_sinon_deux_blocs_vides(self):
        """ACHT1520, le Given entier, par la page publique. Deux étapes passées
        (signé, planifié au journal), une photo relue, une garantie saisie ;
        puis rien : les deux blocs sont vides. Le passage à « Planifié » n'a
        que le jour du clic : aucune nouvelle ne le date. Mutant : le dire au
        jour du journal, ou dater l'étape elle-même ⇒ échec."""
        from apps.installations.models import PhotoClient
        jour = timezone.localdate()
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.PLANIFIE, date_materiel_commande=None,
            date_signature=jour - timedelta(days=9), garantie_installation_mois=24)
        passage = InstallationActivity.objects.create(
            company=self.company, installation=self.inst, field='statut',
            kind=InstallationActivity.Kind.MODIFICATION,
            new_value=str(Installation.Statut.PLANIFIE.label))
        photo = self._photo()
        self._choisir([photo.pk])
        self.assertEqual(self._relire(
            PhotoClient.objects.get(attachment=photo).pk, 'accepter').status_code, 200)

        def page():
            return APIClient().get(f'{PUBLIC}{self.token}/').json()['suivi_client']
        corps = page()
        self.assertEqual({(n['type'], n['date']) for n in corps['nouvelles']}, {
            ('photo', jour.isoformat()), ('etape', (jour - timedelta(days=9)).isoformat())})
        self.assertEqual([n['texte'] for n in corps['nouvelles'] if n['type'] == 'etape'],
                         ['Votre devis est accepté.'])
        self.assertIsNone(next(e['date'] for e in corps['etapes'] if e['cle'] == 'planifie'))
        self.assertEqual([g['cle'] for g in corps['garanties']], ['installation'])
        PhotoClient.objects.all().delete()
        passage.delete()
        Installation.objects.filter(pk=self.inst.pk).update(
            date_signature=None, garantie_installation_mois=None)
        if self.inst.devis_id:
            Devis.objects.filter(pk=self.inst.devis_id).update(date_acceptation=None)
        corps = page()
        self.assertEqual((corps['nouvelles'], corps['garanties']), ([], []))

    def test_le_technicien_choisit_et_remplace_son_choix_en_attente(self):
        from apps.installations.models import PhotoClient
        contrat = _contrat('intervention_photos_client.json')
        a, b, c = self._photo(), self._photo(nom='b.jpg'), self._photo(nom='c.jpg')
        r = self._choisir([a.pk, b.pk])
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertEqual(set(corps), set(contrat['exemple']))
        self.assertEqual(set(corps['photos'][0]), set(contrat['exemple']['photos'][0]))
        self.assertEqual((corps['max'], corps['peut_choisir']), (3, True))
        etats = {p['id']: p['etat'] for p in corps['photos']}
        self.assertEqual(etats, {a.pk: 'choisie', b.pk: 'choisie', c.pk: None})
        self.assertEqual({p['id']: p['creneau'] for p in corps['photos']}[a.pk], 'panneaux_en_pose')
        self.assertEqual(self._choisir([a.pk, b.pk]).status_code, 200)  # rejeu
        self.assertEqual(PhotoClient.objects.count(), 2)
        r = self._choisir([c.pk])  # remplace le choix en attente
        self.assertEqual({p['id']: p['etat'] for p in r.json()['photos']},
                         {a.pk: None, b.pk: None, c.pk: 'choisie'})
        self.assertEqual(self._nouvelles_photo(), [])  # rien de relu : rien au client

    def test_au_plus_trois_photos_et_seulement_celles_de_l_intervention(self):
        from apps.installations.models import PhotoClient
        photos = [self._photo(nom=f'{i}.jpg') for i in range(4)]
        r = self._choisir([p.pk for p in photos])
        self.assertEqual(r.status_code, 400, r.content)  # plus de 3 identifiants
        self.assertIn('photos', r.json())
        r = self._choisir([photos[0].pk, photos[0].pk])
        self.assertEqual(r.status_code, 200, r.content)  # citée deux fois = une fois
        self.assertEqual(PhotoClient.objects.count(), 1)
        self.assertEqual(self._choisir([photos[0].pk]).status_code, 200)
        choisie = PhotoClient.objects.get()
        self.assertEqual(self._relire(choisie.pk, 'accepter').status_code, 200)
        # 1 acceptée + 3 en attente = 4 : refusé, rien n'est écrit.
        r = self._choisir([p.pk for p in photos[1:]])
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['detail'], 'Au plus 3 photos pour le client.')
        self.assertEqual(PhotoClient.objects.count(), 1)
        autre = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=self.jour_pose + timedelta(days=1))
        etrangere = self._photo(interv=autre)
        pdf = self._photo(nom='plan.pdf', mime='application/pdf')
        for pk in (etrangere.pk, pdf.pk):
            r = self._choisir([pk])
            self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(PhotoClient.objects.count(), 1)

    def test_seule_l_equipe_de_l_intervention_ou_le_bureau_choisit(self):
        from apps.installations.models import PhotoClient
        a = self._photo()
        autre_tech = self._user('Technicien', 'Karim', 'Saidi')
        r = self._choisir([a.pk], user=autre_tech)
        self.assertIn(r.status_code, (403, 404), r.content)  # hors équipe (ou hors portée)
        self.assertFalse(PhotoClient.objects.exists())
        self.assertEqual(self._choisir([a.pk], user=self.directeur).status_code, 200)
        Intervention.objects.filter(pk=self.interv.pk).update(annulee=True)
        r = self._choisir([], user=self.directeur)
        self.assertIn(r.status_code, (404, 409), r.content)  # annulée : plus de choix
        self.assertEqual(PhotoClient.objects.count(), 1)

    def test_le_bureau_relit_et_seule_l_acceptee_parait_chez_le_client(self):
        from unittest import mock

        from apps.installations.models import PhotoClient
        contrat = _contrat('intervention_photos_client.json')
        a, b = self._photo(), self._photo(nom='b.jpg')
        self._choisir([a.pk, b.pk])
        r = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/photos-client/')
        self.assertEqual(r.status_code, 200, r.content)
        corps = r.json()
        self.assertEqual(set(corps), set(contrat['exemple_bureau']))
        self.assertEqual(set(corps['photos'][0]), set(contrat['exemple_bureau']['photos'][0]))
        self.assertIs(corps['peut_relire'], True)
        self.assertEqual({p['choisie_par'] for p in corps['photos']}, {'Hamza Alami'})
        pa = PhotoClient.objects.get(attachment=a)
        pb = PhotoClient.objects.get(attachment=b)
        r = self._relire(pa.pk, 'accepter')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()['etat'], r.json()['relue_par']), ('acceptee', 'Salma Idrissi'))
        self.assertEqual(self._relire(pb.pk, 'retirer').json()['etat'], 'retiree')
        nouvelles = self._nouvelles_photo()
        # PC3-09 — une NOUVELLE ne se date jamais du futur : la pose de ce jeu
        # est dans trois jours, la photo acceptée aujourd'hui se date
        # d'aujourd'hui. La date de POSE dite au client, elle, ne bouge pas
        # (PC4-01) : la même page distingue les deux.
        from django.utils import timezone
        aujourd_hui = timezone.localdate()
        page = APIClient().get(f'{PUBLIC}{self.token}/').json()['suivi_client']
        self.assertEqual(page['pose']['date_debut'], self.jour_pose.isoformat())
        self.assertGreater(self.jour_pose, aujourd_hui)
        self.assertEqual([n['date'] for n in page['nouvelles'] if n['type'] == 'photo'],
                         [aujourd_hui.isoformat()])
        self.assertEqual(nouvelles, [{
            'type': 'photo', 'date': aujourd_hui.isoformat(),
            'texte': 'Photo de votre chantier',
            'photo_url': f'{self.PHOTO_PUBLIQUE}{pa.token}/'}])
        texte = json.dumps(nouvelles)
        # Jamais l'adresse interne de la pièce : l'URL servie est EXACTEMENT
        # celle du jeton (égalité ci-dessus), pas un chemin par identifiant.
        self.assertNotIn(f'/{a.pk}/', texte)
        self.assertNotIn('attachments', texte)
        self.assertNotIn('a.jpg', texte)
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            ok = APIClient().get(f'{self.PHOTO_PUBLIQUE}{pa.token}/')
            self.assertEqual((ok.status_code, ok.content), (200, b'image'))
            for token in (pb.token, 'inconnu-xyz'):  # retirée, inconnue : 404 neutre
                r = APIClient().get(f'{self.PHOTO_PUBLIQUE}{token}/')
                self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
            # Le bureau revient sur sa décision : la photo quitte la page aussitôt.
            self.assertEqual(self._relire(pa.pk, 'retirer').json()['etat'], 'retiree')
            r = APIClient().get(f'{self.PHOTO_PUBLIQUE}{pa.token}/')
            self.assertEqual((r.status_code, r.json()), (404, NEUTRE))
        self.assertEqual(self._nouvelles_photo(), [])
        # Une photo relue garde son état : le technicien ne la redemande pas.
        self._choisir([a.pk, b.pk])
        self.assertEqual(set(PhotoClient.objects.values_list('etat', flat=True)), {'retiree'})

    def test_photo_a_la_corbeille_quitte_la_page_du_client(self):
        """D-CHL5-101 — la photo retirée de l'intervention est gardée, le client
        ne la voit plus ; restaurée, elle ne dépasse jamais les trois places."""
        from unittest import mock

        from apps.installations.models import PhotoClient, PieceChantierRetiree
        from apps.installations.pieces_retirees import retirer
        from apps.trash.models import ElementSupprime
        from apps.trash.services import restaurer

        def acceptee(nom):
            photo = self._photo(nom=nom)
            self._choisir([photo.pk])
            ligne = PhotoClient.objects.get(attachment=photo)
            self.assertEqual(self._relire(ligne.pk, 'accepter').status_code, 200)
            return photo, ligne

        def rendre(photo):
            marque = PieceChantierRetiree.objects.get(attachment=photo, restauree_le__isnull=True)
            restaurer(ElementSupprime.objects.get(
                object_id=marque.pk, restaure_le__isnull=True), user=self.directeur)

        def servie(ligne):
            with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
                return APIClient().get(f'{self.PHOTO_PUBLIQUE}{ligne.token}/').status_code

        photo, ligne = acceptee('a.jpg')
        self.assertEqual((len(self._nouvelles_photo()), servie(ligne)), (1, 200))
        retirer(photo, self.directeur)
        self.assertEqual((self._nouvelles_photo(), servie(ligne)), ([], 404))
        bureau = _auth(self.directeur).get(f'{BASE}{self.inst.pk}/photos-client/').json()
        self.assertEqual(bureau['photos'], [])
        rendre(photo)
        self.assertEqual((len(self._nouvelles_photo()), servie(ligne)), (1, 200))
        # Les trois places prises pendant son absence : elle revient sans paraître.
        retirer(photo, self.directeur)
        for nom in ('b.jpg', 'c.jpg', 'd.jpg'):
            acceptee(nom)
        rendre(photo)
        ligne.refresh_from_db()
        self.assertEqual((ligne.etat, servie(ligne)), ('retiree', 404))

    def test_acht1963_apercu_du_bureau_adresse_signee_dix_minutes(self):
        """D-CHL5-59 — sans lien du client servi, le jeton de la photo répond
        404 ; l'aperçu porte une adresse signée, sans ce jeton. Mutant : servir
        le jeton, une photo non acceptée ou plus de dix minutes ⇒ échec."""
        import time
        from unittest import mock
        from authentication.models import Company
        from apps.installations.models import PhotoClient
        from apps.installations.photos_client import signer_apercu
        a, b = self._photo(), self._photo(nom='b.jpg')
        self._choisir([a.pk, b.pk])
        pa, pb = (PhotoClient.objects.get(attachment=x) for x in (a, b))
        self.assertEqual(self._relire(pa.pk, 'accepter').status_code, 200)
        publique = f'{self.PHOTO_PUBLIQUE}{pa.token}/'
        self.assertEqual([n['photo_url'] for n in self._nouvelles_photo()], [publique])
        Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=None)
        fiche = f'{BASE}{self.inst.pk}/suivi-client/'
        corps = _auth(self.directeur).get(fiche).json()
        url, = [n['photo_url'] for n in corps['nouvelles'] if n['type'] == 'photo']
        self.assertTrue(url.startswith(self.PHOTO_PUBLIQUE), url)
        self.assertNotIn(pa.token, json.dumps(corps))
        autre = Company.objects.create(slug=f'conf-pose-x-{next(_seq)}', nom='Autre')
        call_command('init_roles', verbosity=0)
        self.assertEqual(_auth(self._user('Directeur', company=autre)).get(fiche).status_code, 404)
        self.assertIn(APIClient().get(fiche).status_code, (401, 403))  # sans session : aucune adresse
        refusees = [publique, url[:-2] + '/'] + [
            f'{self.PHOTO_PUBLIQUE}{signer_apercu(*p)}/'  # non relue, autre société, inconnue
            for p in ((self.inst.company_id, pb.pk), (autre.pk, pa.pk), (self.inst.company_id, 0))]
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            self.assertEqual(APIClient().get(url).content, b'image')
            self.assertEqual({APIClient().get(x).status_code for x in refusees}, {404})
            with mock.patch('django.core.signing.time.time', return_value=time.time() + 610):
                self.assertEqual(APIClient().get(url).status_code, 404)
            self.assertEqual(self._relire(pa.pk, 'retirer').status_code, 200)
            self.assertEqual(APIClient().get(url).status_code, 404)

    def test_photo_publique_meme_garde_que_la_page(self):
        """Critique M2 — intervention annulée, lien du client coupé ou expiré :
        la photo acceptée n'est plus servie (404 neutre), comme la page."""
        from unittest import mock
        from apps.installations.models import PhotoClient
        a = self._photo()
        self._choisir([a.pk])
        pa = PhotoClient.objects.get(attachment=a)
        self.assertEqual(self._relire(pa.pk, 'accepter').status_code, 200)
        url = f'{self.PHOTO_PUBLIQUE}{pa.token}/'
        neutre = {'detail': 'Lien invalide ou expiré.'}
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            self.assertEqual(APIClient().get(url).status_code, 200)
            jeton = Intervention.objects.get(pk=self.interv.pk).lien_client_token
            Intervention.objects.filter(pk=self.interv.pk).update(lien_client_token=None)
            r = APIClient().get(url)  # lien coupé
            self.assertEqual((r.status_code, r.json()), (404, neutre))
            Intervention.objects.filter(pk=self.interv.pk).update(
                lien_client_token=jeton, date_prevue=date.today() - timedelta(days=3))
            statut_avant = Installation.objects.get(pk=self.inst.pk).statut
            Installation.objects.filter(pk=self.inst.pk).update(  # PT-15 : dossier complet + grâce écoulée
                statut=Installation.Statut.CLOTURE, date_cloture=date.today() - timedelta(days=3))
            r = APIClient().get(url)  # lien expiré
            self.assertEqual((r.status_code, r.json()), (404, neutre))
            Installation.objects.filter(pk=self.inst.pk).update(statut=statut_avant, date_cloture=None)
            Intervention.objects.filter(pk=self.interv.pk).update(
                date_prevue=self.jour_pose, annulee=True)
            r = APIClient().get(url)  # intervention annulée
            self.assertEqual((r.status_code, r.json()), (404, neutre))
            Intervention.objects.filter(pk=self.interv.pk).update(annulee=False)
            self.assertEqual(APIClient().get(url).status_code, 200)

    def test_jamais_plus_de_trois_photos_acceptees(self):
        """Critique du lot 3 : accepter A et B, retirer C, choisir D, accepter
        D puis C → la 4e acceptation est refusée en clair."""
        from apps.installations.models import PhotoClient
        from apps.installations.photos_client import MESSAGE_MAX_ACCEPTEES
        a, b, c, d = (self._photo(nom=f'{n}.jpg') for n in 'abcd')
        self._choisir([a.pk, b.pk, c.pk])
        ligne = {p.attachment_id: p for p in PhotoClient.objects.all()}
        self.assertEqual(self._relire(ligne[a.pk].pk, 'accepter').status_code, 200)
        self.assertEqual(self._relire(ligne[b.pk].pk, 'accepter').status_code, 200)
        self.assertEqual(self._relire(ligne[c.pk].pk, 'retirer').status_code, 200)
        self.assertEqual(self._choisir([d.pk]).status_code, 200)
        pd = PhotoClient.objects.get(attachment=d)
        self.assertEqual(self._relire(pd.pk, 'accepter').status_code, 200)
        r = self._relire(ligne[c.pk].pk, 'accepter')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()['detail'], MESSAGE_MAX_ACCEPTEES)
        self.assertEqual(PhotoClient.objects.filter(etat='acceptee').count(), 3)
        self.assertEqual(len(self._nouvelles_photo()), 3)
        # Retirer une photo libère une place.
        self.assertEqual(self._relire(pd.pk, 'retirer').status_code, 200)
        self.assertEqual(self._relire(ligne[c.pk].pk, 'accepter').status_code, 200)

    def _fichier(self, user, att, interv=None):
        return _auth(user).get(
            f'{self.INTERVENTIONS}{(interv or self.interv).pk}/photos/{att.pk}/fichier/')

    def test_le_technicien_lit_la_photo_qu_il_vient_de_poser(self):
        """Rejeu P4 n° 1, défaut 1 : l'adresse servie par ``photos-client``
        rend le fichier au technicien de l'intervention."""
        from unittest import mock
        a = self._photo()
        url = next(p['url'] for p in _auth(self.technicien).get(
            f'{self.INTERVENTIONS}{self.interv.pk}/photos-client/').json()['photos'])
        self.assertEqual(url, f'{self.INTERVENTIONS}{self.interv.pk}/photos/{a.pk}/fichier/')
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            r = _auth(self.technicien).get(url)
        self.assertEqual((r.status_code, r.content), (200, b'image'))
        self.assertEqual(r['X-Content-Type-Options'], 'nosniff')

    def test_un_document_au_nom_reserve_n_est_pas_servi_au_technicien(self):
        from unittest import mock

        from apps.installations.views.photos_client import MESSAGE_DOCUMENT_RESERVE
        a = self._photo(nom='devis 45 000 DH.pdf')
        type(a).objects.filter(pk=a.pk).update(
            mime='application/pdf', uploaded_by=self.directeur)
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'pdf', None)):
            refus, servi = self._fichier(self.technicien, a), self._fichier(self.directeur, a)
        self.assertEqual((refus.status_code, refus.json()['detail']), (403, MESSAGE_DOCUMENT_RESERVE))
        self.assertEqual((servi.status_code, servi.content), (200, b'pdf'))

    def test_un_technicien_sans_lien_avec_l_intervention_ne_lit_pas_la_photo(self):
        from unittest import mock
        a = self._photo()
        etranger = self._user('Technicien', 'Karim', 'Saidi')
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            self.assertEqual(self._fichier(etranger, a).status_code, 404)

    def test_un_technicien_d_une_autre_societe_ne_lit_pas_la_photo(self):
        from unittest import mock
        a = self._photo()
        autre_societe = _company()
        call_command('init_roles', verbosity=0)
        ailleurs = self._user('Technicien', 'Nabil', 'Fassi', company=autre_societe)
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            self.assertEqual(self._fichier(ailleurs, a).status_code, 404)

    def test_la_photo_d_une_autre_intervention_n_est_pas_servie_par_celle_ci(self):
        from unittest import mock
        autre = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, technicien=self.technicien,
            date_prevue=self.jour_pose + timedelta(days=1))
        b = self._photo(interv=autre)
        with mock.patch('apps.records.storage.fetch_attachment', return_value=(b'image', None)):
            self.assertEqual(self._fichier(self.directeur, b).status_code, 404)
            self.assertEqual(self._fichier(self.directeur, b, interv=autre).status_code, 200)

    def test_relire_reserve_au_bureau_et_borne_au_chantier(self):
        from apps.installations.models import PhotoClient
        a = self._photo()
        self._choisir([a.pk])
        photo = PhotoClient.objects.get()
        r = self._relire(photo.pk, 'accepter', user=self.technicien)
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(self._relire(photo.pk, 'peut-etre').status_code, 400)
        autre = self._chantier(self.company, self.directeur)
        self.assertEqual(self._relire(photo.pk, 'accepter', inst=autre).status_code, 404)
        photo.refresh_from_db()
        self.assertEqual(photo.etat, 'choisie')
        self.assertIsNone(photo.relue_le)


def _contrat(nom):
    return json.loads((Path(__file__).resolve().parent / 'contract_samples'
                       / nom).read_text(encoding='utf-8'))


class ContratLot3FormeTests(SimpleTestCase):
    """Lot 3 — forme des contrats écrits AVANT le code (ACHT1519, ACHT1520,
    ACHT1902) : les écrans lisent ces exemples, ils ne dérivent pas."""

    CLES_CONFIRMATION_CLIENT = {'etat', 'date', 'confirmee_le', 'canal', 'date_proposee'}
    CLES_BUREAU = CLES_CONFIRMATION_CLIENT | {
        'installation', 'par', 'proposee_le', 'tache', 'peut_confirmer'}

    def test_lien_de_suivi_valide_pendant_toute_la_pose_puis_grace_apres_dossier_complet(self):
        """PC5-01, PT-15 — pose de 4 jours, lien du jour 1 lu le jour 3 : valide ;
        réceptionné : toujours ; dossier complet : un jour de grâce depuis le DERNIER jour utile,
        puis éteint. La durée de la grâce ne change pas."""
        from datetime import date, timedelta
        from types import SimpleNamespace
        from unittest import mock

        from . import lien_suivi
        from .models import Installation, Intervention
        j1 = date(2026, 12, 20)
        poses = [j1 + timedelta(days=n) for n in range(4)]
        chantier = SimpleNamespace(
            statut=Installation.Statut.EN_COURS, date_reception=None, date_cloture=None,
            regime_8221='non_concerne', dossier_statut='non_concerne', dossier_date_approbation=None)
        lien = SimpleNamespace(date_prevue=j1, installation=chantier, lien_client_token='jeton',
                               statut='planifiee', Statut=Intervention.Statut)
        expire = Intervention.lien_client_expire.fget
        with mock.patch.object(lien_suivi, '_jours_de_pose', return_value=poses), \
                mock.patch.object(lien_suivi, 'aujourd_hui_local') as aujourd_hui:
            aujourd_hui.return_value = j1 + timedelta(days=2)       # jour 3 de la pose
            self.assertIs(expire(lien), False)
            aujourd_hui.return_value = j1 + timedelta(days=40)      # jamais réceptionné
            self.assertIs(expire(lien), False)
            chantier.statut = Installation.Statut.RECEPTIONNE
            chantier.date_reception = j1 + timedelta(days=5)
            self.assertIs(expire(lien), False)                      # dossier pas complet
            chantier.statut = Installation.Statut.CLOTURE
            aujourd_hui.return_value = chantier.date_reception + timedelta(days=1)
            self.assertIs(expire(lien), False)                      # dans la grâce
            aujourd_hui.return_value = chantier.date_reception + timedelta(days=2)
            self.assertIs(expire(lien), True)                       # grâce écoulée : page neutre
            chantier.date_reception = None                          # réception non datée
            aujourd_hui.return_value = j1 + timedelta(days=4)       # dernier jour de pose + 1
            self.assertIs(expire(lien), False)
            aujourd_hui.return_value = j1 + timedelta(days=5)
            self.assertIs(expire(lien), True)
        self.assertEqual(lien_suivi.GRACE_LIEN_CLIENT, timedelta(days=1))

    def test_p47_02_compte_rendu_public_sans_section_acces_au_site(self):
        """P47-02 — par la porte publique, AUCUN champ interne d'accès n'est
        remis au gabarit du compte rendu ; par la porte du bureau, ils y sont,
        sans aucun montant écrit."""
        from types import SimpleNamespace

        from . import intervention_pdf
        chantier = SimpleNamespace(
            contact_site_nom='Gardien Ahmed', contact_site_telephone='',
            horaires_acces='8h-17h', acces_instructions='gardien 900 DH, reste 4 500 à encaisser')
        public = intervention_pdf._acces_au_site(chantier, public=True)
        self.assertEqual(set(public.values()), {''})
        self.assertEqual(set(public), {'contact_site_nom', 'contact_site_telephone',
                                       'acces_instructions', 'horaires_acces'})
        base = {'couleur_principale': '#000', 'entreprise_nom': 'Solaire Exemple', 'photos': {},
                'serials': [], 'consommation': [], 'reserves': [], 'signature': None,
                'equipe': '', 'photos_non_reproduites': 0, 'client_nom': 'M. Bennani'}
        rendu_public = intervention_pdf._render_html('compte_rendu_intervention.html', {**base, **public})
        rendu_bureau = intervention_pdf._render_html('compte_rendu_intervention.html', {
            **base, **intervention_pdf._acces_au_site(chantier, public=False)})
        for interdit in ('Accès au site', 'Gardien Ahmed', '900 DH', '4 500', '8h-17h'):
            self.assertNotIn(interdit, rendu_public, interdit)
        # Porte du bureau : la section, le contact et les horaires y sont ; un
        # montant écrit dans une consigne n'y est JAMAIS (document remis au
        # client, quel que soit le profil qui l'imprime).
        for garde in ('Accès au site', 'Gardien Ahmed', '8h-17h'):
            self.assertIn(garde, rendu_bureau, garde)
        for montant in ('900 DH', '4 500'):
            self.assertNotIn(montant, rendu_bureau, montant)

    def test_jetons_des_liens_publics_masques_dans_les_journaux(self):
        """Critique tour 5 (S1) — page du client, compte rendu, photo, acte à
        signer : le jeton de l'adresse est masqué (API, écran, Referer) ;
        un identifiant de l'ERP ne l'est pas."""
        from core.chemins_sensibles import masquer
        jeton = 'Zk3vQ9x_8Lm2-PqR7sT0uVwXyZaBcDeFgHiJkLmNoPq'
        for adresse in (
                f'/api/django/public/installations/intervention/{jeton}/',
                f'/api/django/public/installations/intervention/{jeton}/date-de-pose/',
                f'/api/django/public/installations/intervention-rapport/{jeton}/pdf/',
                f'/api/django/public/installations/photo-client/{jeton}/',
                f'/api/django/public/documents/acte/eyJhIjoxfQ.1tXyZ9.{jeton}/signer/',
                f'Referer: https://erp.example.invalid/intervention/{jeton}',
                f'GET /acte/eyJhIjoxfQ:1tXyZ9:{jeton} HTTP/1.1'):
            masque = masquer(adresse)
            self.assertNotIn(jeton, masque, adresse)
            self.assertNotIn('eyJhIjoxfQ', masque, adresse)
            self.assertIn('<masqué>', masque, adresse)
        self.assertTrue(masquer(f'/x/intervention-rapport/{jeton}/pdf/').endswith('<masqué>/pdf/'))
        for intact in ('/api/django/installations/interventions/1234/',
                       '/api/django/documents/actes/88/pdf/', '/acte/12/'):
            self.assertEqual(masquer(intact), intact)

    def test_compte_rendu_imprime_sans_le_numero_d_un_client_oppose(self):
        """Critique tour 5 (S2) — le PDF du compte rendu n'imprime le numéro
        du client que passé par la garde de contact (opposé : rien)."""
        from pathlib import Path
        from types import SimpleNamespace
        from unittest import mock

        from django.conf import settings

        from . import intervention_pdf, journee_terrain
        gabarit = Path(settings.BASE_DIR, 'templates/pdf/compte_rendu_intervention.html').read_text(
            encoding='utf-8')
        self.assertNotIn('client.telephone', gabarit)
        self.assertIn('{{ client_telephone }}', gabarit)
        inst = SimpleNamespace(contact_site_telephone='0611')
        with mock.patch.object(journee_terrain, 'telephone_servi_au_terrain',
                               return_value=None) as garde:
            self.assertEqual(intervention_pdf._telephone_imprime(inst, '0661000000'), '')
        self.assertEqual(garde.call_args[0], (inst, None, '0661000000'))
        source = Path(intervention_pdf.__file__).read_text(encoding='utf-8')
        self.assertIn("'client_telephone': _telephone_imprime(inst, ", source)

    def test_fiche_du_chantier_passe_le_telephone_par_la_regle_du_terrain(self):
        """Critique tour 4 — ``contact_site_telephone`` de la fiche du chantier
        sort de ``telephone_servi_au_terrain`` (client opposé : ``None``)."""
        from types import SimpleNamespace
        from unittest import mock

        from rest_framework import serializers as drf

        from . import journee_terrain
        from .serializers import InstallationSerializer
        brut = {'contact_site_telephone': '0661000000', 'date_pose_prevue': None}
        with mock.patch.object(drf.ModelSerializer, 'to_representation', return_value=dict(brut)), \
                mock.patch.object(journee_terrain, 'telephone_servi_au_terrain',
                                  return_value=None) as regle:
            fiche = InstallationSerializer(context={'request': SimpleNamespace(user='terrain')})
            servi = fiche.to_representation(SimpleNamespace(pk=1))
        self.assertIsNone(servi['contact_site_telephone'])
        self.assertEqual(regle.call_args[0][1:], ('terrain', '0661000000'))

    def test_prenom_montre_au_client_et_compte_rendu_coupe_a_l_annulation(self):
        """Critique tour 3 — M2 : un identifiant saisi comme prénom (point,
        chiffre, @) n'est pas un prénom, pour l'équipe ET le conseiller ;
        M1 : le compte rendu public n'est plus servi dès que l'intervention
        ou le chantier est annulé."""
        from types import SimpleNamespace
        from unittest import mock

        from django.utils import timezone

        from apps.installations import entete_chantier, suivi_client
        from apps.installations.public_views import _rapport_publiable
        for texte, attendu in (('Hamza', True), ('Jean-Marc', True), ('hamza.connexion', False),
                               ('tech2', False), ('a@b', False), ('', False)):
            self.assertIs(suivi_client.est_un_prenom(texte), attendu, texte)
        for saisi in ('salma.idrissi', 'hkarim'):
            with mock.patch.object(entete_chantier, 'conseiller_du_chantier', create=True,
                                   return_value={'prenom': saisi, 'telephone': '0600'}):
                self.assertIsNone(suivi_client._conseiller(None), saisi)
        # Critique tour 5 (M3) — « Hkarim », l'identifiant recopié en prénom
        # sur un compte sans nom de famille : aucun prénom ; « Karim Benali »
        # (identifiant karim.benali) garde le sien.
        from apps.crm import selectors as crm
        for prenom, nom, identifiant, attendu in (
                ('Hkarim', '', 'hkarim', None), ('Hkarim', '', 'hkarim.benali', None),
                ('Karim', 'Benali', 'karim.benali', 'Karim'), ('Salma', '', 'sidrissi', 'Salma')):
            compte = SimpleNamespace(first_name=prenom, last_name=nom, username=identifiant, email='')
            with mock.patch.object(entete_chantier, 'conseiller_du_chantier', create=True,
                                   return_value={'prenom': prenom, 'telephone': None}), \
                    mock.patch.object(crm, 'suivi_du_lead', return_value={'commercial': compte}):
                lu = suivi_client._conseiller(SimpleNamespace(company=1, lead_id=2))
            self.assertEqual(lu and lu['prenom'], attendu, identifiant)
        for poste, role in (('Conseillère commerciale', 'votre conseillère'), ('CONSEILLER VENTE', 'votre conseiller'),
                            ('Conseiller(ère)', None), ('Commerciale', None), ('', None)):
            self.assertEqual(suivi_client._role_du_poste(poste), role, poste)
        # PC5-03 — la MÊME règle pour le chef d'équipe et le compte rendu :
        # « Rev » d'un compte sans nom de famille (identifiant rev.chef) ne
        # donne pas « L'équipe de Rev ».
        for prenom, nom, identifiant, attendu in (
                ('Rev', '', 'rev.chef', None), ('Rev', '', 'reviseur', None),
                ('Hamza', 'Alami', 'hamza.alami', 'Hamza'), ('Hamza', '', 'tech-03', 'Hamza')):
            compte = SimpleNamespace(first_name=prenom, last_name=nom, username=identifiant, email='')
            self.assertEqual(suivi_client.nom_public(compte), attendu, identifiant)
            self.assertEqual(suivi_client._prenom(compte), attendu, identifiant)
        compte = SimpleNamespace(first_name='hkarim', username='hkarim.benali', email='')
        self.assertIsNone(suivi_client.nom_public(compte))
        compte.first_name = 'Karim'
        self.assertEqual(suivi_client.nom_public(compte), 'Karim')

        def rapport(annulee=False, chantier_annule=False):
            return SimpleNamespace(
                statut=Intervention.Statut.VALIDEE, annulee=annulee,
                installation=SimpleNamespace(annule=chantier_annule),
                cloturee_notifiee_le=None, date_realisee=timezone.localdate(),
                date_creation=timezone.now())
        self.assertIs(_rapport_publiable(rapport()), True)
        self.assertIs(_rapport_publiable(rapport(annulee=True)), False)
        self.assertIs(_rapport_publiable(rapport(chantier_annule=True)), False)

    def test_salutation_personne_societe_ou_rien(self):
        """L'appel suit le type du client enregistré, jamais un nom deviné."""
        from types import SimpleNamespace
        from . import suivi_client
        for prenom, nom, contact, a_confirmer, attendu in (
                ('Riad', 'Fassi', None, None, 'Riad'), ('', 'Tazi', None, None, None),
                ('Ferme', 'Atlas', None, None, None), ('', '', None, None, None),
                ('', 'Atlas SARL', 'Nadia El Fassi', False, 'Nadia El Fassi'),
                ('', 'Atlas SARL', ' ', False, 'Atlas SARL'), ('Atlas', 'SARL', None, False, 'Atlas SARL'),
                ('', 'Omar Tazi', None, True, 'Omar Tazi')):
            client = SimpleNamespace(
                prenom=prenom, nom=nom, contact_nom=contact, raison_sociale_a_confirmer=a_confirmer,
                type_client='particulier' if a_confirmer is None else 'entreprise')
            lue = suivi_client._salutation(SimpleNamespace(client=client, company=None, lead_id=None))
            self.assertEqual(lue['appel'], attendu, (prenom, nom, contact))

    def test_suivi_client_cles_du_lot_3(self):
        exemple = CONTRAT['exemple']
        self.assertIn('garanties', exemple)
        self.assertIs(exemple['pose']['a_venir'], True)
        for cle in ('exemple_confirmation_confirmee', 'exemple_confirmation_autre_date'):
            self.assertEqual(set(CONTRAT[cle]), self.CLES_CONFIRMATION_CLIENT, cle)
        self.assertEqual(set(exemple['pose']['confirmation_client']), self.CLES_CONFIRMATION_CLIENT)
        self.assertEqual(exemple['pose']['confirmation_client']['etat'], 'a_confirmer')
        for nouvelle in exemple['nouvelles']:
            self.assertEqual(set(nouvelle), {'type', 'date', 'texte', 'photo_url'})
            self.assertIn(nouvelle['type'], ('etape', 'photo'))
            self.assertEqual(nouvelle['photo_url'] is None, nouvelle['type'] == 'etape')
        dates = [n['date'] for n in exemple['nouvelles']]
        self.assertEqual(dates, sorted(dates, reverse=True))
        for garantie in exemple['garanties']:
            self.assertEqual(set(garantie), {'cle', 'libelle', 'duree_mois'})
        self.assertEqual([g['cle'] for g in exemple['garanties']], ['installation', 'etancheite'])

    def test_suivi_client_aucune_cle_interdite_dans_le_contrat(self):
        for cle in _cles(CONTRAT['exemple']):
            for mot in MOTS_INTERDITS:
                self.assertNotIn(mot, cle.lower())

    def test_confirmation_date_pose_forme_bureau_et_publique(self):
        contrat = _contrat('chantier_confirmation_date_pose.json')
        for cle in ('exemple', 'exemple_a_confirmer', 'exemple_autre_date', 'exemple_sans_objet'):
            self.assertEqual(set(contrat[cle]), self.CLES_BUREAU, cle)
        self.assertEqual(
            [contrat[c]['etat'] for c in ('exemple', 'exemple_a_confirmer',
                                          'exemple_autre_date', 'exemple_sans_objet')],
            ['confirmee', 'a_confirmer', 'autre_date_proposee', 'sans_objet'])
        self.assertEqual(set(contrat['exemple_lot']), {'confirmations'})
        self.assertEqual(set(contrat['exemple_lot']['confirmations'][0]), self.CLES_BUREAU)
        self.assertEqual(set(contrat['exemple_reponse_publique']['confirmation_client']),
                         self.CLES_CONFIRMATION_CLIENT)
        # Route publique : aucun champ libre, trois clés bornées au plus.
        self.assertEqual(set(contrat['exemple_requete_publique_autre_date']),
                         {'reponse', 'date', 'date_proposee'})
        self.assertEqual(set(contrat['exemple_requete_publique_confirmer']), {'reponse', 'date'})
        self.assertEqual(set(contrat['exemple_requete_telephone']), {'date'})
