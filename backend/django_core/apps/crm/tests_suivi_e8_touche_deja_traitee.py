"""SUIVI E8 — « Fait » / « Sauter » / « Reporter » refusent une touche déjà
traitée.

SUIVI-PARCOURS 30/09/2026. ``views._marquer`` et ``reporter`` ne vérifiaient
pas le statut : une touche close (deux onglets ouverts, double clic, liste
périmée) pouvait être re-cochée — la suite du moteur rejouait une seconde
fois (barreau suivant, filet, arrêt de cadence) — ou reportée, ce qui
déplaçait tout le reste du plan depuis une touche qui n'était plus la
prochaine. Décision : 409 (un ÉTAT, ERR-ENF11-FUZZ-CRM) ``{"erreurs": {"etape":
"Cette étape est déjà traitée — rechargez la liste."}}`` quand la touche n'est
plus À FAIRE, avant toute écriture. ``annuler`` (RLC1) n'est pas concerné : il vise précisément
une touche traitée.

Horloge FIXE : mercredi 23/09/2026, 10 h à Casablanca.

L5S-269 — aucun TEXTE servi par le suivi ne dit « touche » ni « cadence ».

La garde EXÉCUTE les routes réelles (``fait``, ``annuler``, ``reporter``,
``sauter``, ``piece-recue``, la liste, ``suivi``, ``controle`` et
l'historique de la fiche), refus 400/409 compris, puis parcourt les VALEURS
des réponses JSON. Les clés d'API et les codes internes (chaînes sans espace
ni majuscule, ex. ``deuxieme_affaire``) ne sont pas des textes.

Dans l'historique, la garde tient les lignes écrites par ``cadence_touche`` et
``cadence_reponses``. Restent hors de sa portée les lignes des autres
écrivains (``AUTRES_ECRIVAINS``), la tête « Touche « libellé » » de la ligne de
clôture et la tête « Annulation par … : touche « libellé » » de la note
d'annulation (deux repères relus sur l'historique DÉJÀ stocké, le second par
``leads_premier_contact``) et la route ``journal``.

L5S-267 — aucun PRÉNOM de l'équipe dans ces mêmes textes servis, ni dans les
valeurs (libellés, messages) des modules ``cadence_*`` et ``suite_touche``. Les
commentaires et docstrings ne sont pas lus : ce serait un test sur le source.

L5S-273 — les FONCTIONS qui fabriquent une phrase, appelées avec des données
réelles (``PhrasesDesFonctionsTests``). Restent hors du parcours les lignes
d'historique dont la tête est un repère relu sur le stocké,
``assistant_touches``, et les phrases fabriquées par des fichiers qui ne sont
pas au suivi (``agent_actions``, ``fiche_ecritures``, ``leads_socle``,
``selectors_libelles``, ``visites_views``) : leur réécriture est une demande
écrite à leur propriétaire.
"""
import datetime
import importlib
import itertools
import json
import pathlib
import pkgutil
import re

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

import apps.crm
from authentication.models import Company
from core.conflit_etat import ConflitEtat
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.cadence_config import CLE_DEVIS
from apps.crm.cadence_initialisation import (
    CadenceActiveConflit, CadenceRemplacementAConfirmer,
    _message_remplacement_cadence)
from apps.crm.cadence_messages import garde_rendu_whatsapp
from apps.crm.cadence_placement import (
    PLACEMENT_DECISIONS, PlacementImpossible, _placer_un)
from apps.crm.cadence_plan import (
    SUITE_DEJA_CONTACTE, _garde_cadence_contact, arreter_cadence,
    initialiser_plan_relance)
from apps.crm.cadence_reperes import FILET_JOINT_LIBELLE
from apps.crm.cadence_reveil_saison import _motif_de_refus
from apps.crm.cadence_selectors import journal_relance
from apps.crm.cadence_temps import conversion_numero
from apps.crm.cadence_reponses import REPONSES_TOUCHE
from apps.crm.cadence_touche import ANNULATION_TOUCHE_HEURES, marquer_etape_relance
from apps.crm.file_suivi import phrases_par_etape
from apps.crm.geste_touche import (
    controler_perdu_junk, refus_deja_traitee, refus_tache_non_sautable)
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_views import MESSAGE_ETAPE_DEJA_TRAITEE
from apps.parametres.models import CompanyProfile

User = get_user_model()

GEL = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
FAIT = RelanceEtape.Statut.FAIT

_seq = itertools.count(1)


class _Base(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.company = Company.objects.create(
            nom=f'Suivi E8 {n}', slug=f'suivi-e8-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'suivi-e8-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self.lead = Lead.objects.create(
            company=self.company, nom=f'Prospect E8 {n}',
            stage=stages.CONTACTED, owner=self.acteur,
            telephone=f'+21266180{n:04d}')

    def _touche(self):
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact', ordre=2,
            canal=RelanceEtape.Canal.APPEL, libelle="Appel d'ouverture",
            due_at=GEL, due_date=GEL.date(), cadence_depart=GEL)

    def _touche_faite(self):
        etape = self._touche()
        marquer_etape_relance(etape, self.acteur, FAIT, outcome='non_joint')
        etape.refresh_from_db()
        return etape

    def _post(self, etape, action, corps=None):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/{action}/',
            corps or {}, format='json')

    def _refus(self, resp):
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['erreurs']['etape'],
                         MESSAGE_ETAPE_DEJA_TRAITEE)


class ToucheDejaTraiteeTests(_Base):

    def test_un_second_fait_est_refuse_sans_rien_rejouer(self):
        etape = self._touche_faite()
        activites = self.lead.activites.count()
        touches = self.lead.relance_etapes.count()
        self._refus(self._post(etape, 'fait', {'outcome': 'joint'}))
        etape.refresh_from_db()
        self.assertEqual(etape.outcome, 'non_joint')
        self.assertEqual(self.lead.activites.count(), activites)
        self.assertEqual(self.lead.relance_etapes.count(), touches)

    def test_sauter_une_touche_faite_est_refuse(self):
        etape = self._touche_faite()
        self._refus(self._post(etape, 'sauter'))
        etape.refresh_from_db()
        self.assertEqual(etape.statut, FAIT)

    def test_reporter_une_touche_faite_est_refuse(self):
        etape = self._touche_faite()
        avant = etape.due_at
        self._refus(self._post(etape, 'reporter',
                               {'rappel_le': '2026-09-28',
                                'rappel_heure': '11:00'}))
        etape.refresh_from_db()
        self.assertEqual(etape.due_at, avant)

    def test_une_reponse_sur_une_touche_faite_est_refusee_sous_etape(self):
        """« Déjà traitée » PRIME aussi sur une RÉPONSE de touche (corps
        ``reponse``) : même champ ``etape``, et rien n'est écrit."""
        etape = self._touche_faite()
        self._refus(self._post(etape, 'fait',
                               {'reponse': 'ne_plus_contacter'}))
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.ne_plus_contacter)

    def test_une_touche_annulee_par_le_moteur_est_refusee_aussi(self):
        etape = self._touche()
        etape.statut = RelanceEtape.Statut.ANNULEE
        etape.save(update_fields=['statut'])
        self._refus(self._post(etape, 'fait', {'outcome': 'joint'}))
        self.assertFalse(LeadActivity.objects.filter(
            lead=self.lead, outcome='joint').exists())


class CorpsDuFaitTests(_Base):
    """ERR-ENF11-FUZZ-CRM — le corps de « Fait » est typé (quatre textes) : un
    booléen ou un nombre est un 400 nommé, jamais un 500 à ``.strip()``."""

    def test_un_champ_texte_qui_n_est_pas_un_texte_est_refuse_en_400_nomme(self):
        etape = self._touche()
        for champ in ('outcome', 'reponse', 'langue', 'note'):
            resp = self._post(etape, 'fait', {champ: True})
            self.assertEqual(resp.status_code, 400, (champ, resp.data))
            # Le garde de corps du viewset (``CorpsTexteMixin.initial``) répond
            # avant la vue : corps DRF par champ, sans enveloppe ``erreurs``.
            self.assertIn(champ, resp.data)
        resp = self._post(etape, 'fait', {'note': None})
        self.assertEqual(resp.status_code, 400, resp.data)
        etape.refresh_from_db()
        self.assertEqual(etape.statut, RelanceEtape.Statut.A_FAIRE)

    def test_un_corps_qui_n_est_pas_un_objet_est_refuse_en_400(self):
        etape = self._touche()
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/', [1],
            format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        # Garde ``CorpsTexteMixin.initial`` : ``{'detail': …}``.
        self.assertIn('detail', resp.data)


class TemoinsTests(_Base):

    def test_une_touche_a_faire_reste_acceptee(self):
        resp = self._post(self._touche(), 'fait', {'outcome': 'non_joint'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], FAIT)

    def test_annuler_une_touche_traitee_reste_permis(self):
        etape = self._touche_faite()
        resp = self._post(etape, 'annuler')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], RelanceEtape.Statut.A_FAIRE)


class EtapeFermeeTests(_Base):
    """L5S-054 — la réponse d'un geste nomme l'étape close, n'en clôt qu'une,
    et liste celles qu'un arrêt a retirées."""

    def _autre(self, libelle, ordre=7, jours=3, **champs):
        quand = GEL + datetime.timedelta(days=jours)
        return RelanceEtape.objects.create(**{
            'company': self.company, 'lead': self.lead, 'cadence': 'contact',
            'ordre': ordre, 'canal': RelanceEtape.Canal.APPEL,
            'libelle': libelle, 'due_at': quand, 'due_date': quand.date(),
            'cadence_depart': GEL, **champs})

    def _geste(self, etape, action='fait', corps=None):
        resp = self._post(etape, action, corps)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_deux_etapes_une_seule_fermee_et_nommee(self):
        for action, corps in (('fait', {'outcome': 'non_joint'}),
                              ('sauter', None)):
            with self.subTest(action=action):
                self.lead.relance_etapes.all().delete()
                touche, autre = self._touche(), self._autre('5e appel')
                data = self._geste(touche, action, corps)
                self.assertEqual(data['etape_fermee'], {
                    'id': touche.pk, 'libelle': "Appel d'ouverture"})
                self.assertEqual(data['etapes_retirees'], [])
                autre.refresh_from_db()
                self.assertEqual(autre.statut, RelanceEtape.Statut.A_FAIRE)

    def test_un_arret_liste_les_etapes_retirees_meme_pas_encore_dues(self):
        touche = self._touche()
        loin = self._autre('5e appel', jours=4)
        proche = self._autre('', ordre=5, jours=1)
        deja = self._autre('Retirée avant', ordre=6)
        RelanceEtape.objects.filter(pk=deja.pk).update(
            statut=RelanceEtape.Statut.ANNULEE)
        data = self._geste(touche, corps={'outcome': 'joint'})
        self.assertEqual(data['etape_fermee']['id'], touche.pk)
        # Sans libellé, l'étape porte le nom de son canal.
        self.assertEqual(data['etapes_retirees'], [
            {'id': proche.pk, 'libelle': proche.get_canal_display()},
            {'id': loin.pk, 'libelle': '5e appel'}])

    def test_une_etape_seulement_deplacee_n_est_pas_fermee(self):
        filet = self._autre(FILET_JOINT_LIBELLE, ordre=1, jours=0,
                            cadence='generique', cle=CLE_DEVIS)
        data = self._geste(filet, corps={
            'outcome': 'rappel', 'rappel_le': '2026-09-28',
            'rappel_heure': '11:00'})
        filet.refresh_from_db()
        self.assertEqual(filet.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertIsNone(data['etape_fermee'])
        self.assertEqual(data['etapes_retirees'], [])

    def test_le_contrat_porte_la_meme_forme(self):
        contrat = json.loads((
            pathlib.Path(apps.crm.__path__[0]) / 'contract_samples'
            / 'relance_etape_v2.json').read_text(encoding='utf-8'))
        exemple = contrat['ajout_l5s054_etape_fermee']['exemple']
        self._autre('5e appel')
        data = self._geste(self._touche(), corps={'outcome': 'joint'})
        for cle, attendu in exemple.items():
            servi = data[cle]
            if isinstance(attendu, list):
                attendu, servi = attendu[0], servi[0]
            self.assertEqual(set(servi), set(attendu), cle)


MOTS_INTERDITS = re.compile(r'touche|cadence', re.IGNORECASE)
PRENOMS = re.compile(
    r'\b(meryem|meriem|reda|réda|sami|sara|salma|fatima|youssef|karim|leila'
    r'|mehdi|yassine)\b', re.IGNORECASE)
CODE_INTERNE = re.compile(r'^[a-z0-9_./:-]+$')
BASE = '/api/django/crm/relance-etapes/'
AUTRES_ECRIVAINS = (
    'Cadence ', 'Plan de relance initialisé', 'Rappel demandé',
    'WhatsApp ouvert', 'auto — ')
REPERE_STOCKE = re.compile(r'^(Touche « |Annulation par [^:]* : touche « )')
#: Cadence rétrodatée (toutes les étapes du gabarit sont posées).
LUNDI_PASSE = datetime.datetime(2026, 9, 7, 12, 0, tzinfo=horaires.CASABLANCA)


def _textes(donnee):
    """Les chaînes servies, récursivement : les valeurs, jamais les clés."""
    if isinstance(donnee, dict):
        donnee = list(donnee.values())
    if isinstance(donnee, (list, tuple)):
        for element in donnee:
            yield from _textes(element)
    elif isinstance(donnee, str) and not CODE_INTERNE.match(donnee):
        yield str(donnee)


class _MotsServis(TestCase):
    slug = 'mots'
    maxDiff = None

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug=self.slug, defaults={'nom': self.slug})
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.acteur)}'))
        self.fautes = set()
        self.statuts = []
        self.rang = 0

    def tearDown(self):
        self.assertEqual(sorted(self.fautes), [])

    def _lead(self, cadence='contact', **champs):
        self.rang += 1
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai suivi {self.rang:03d}',
            owner=self.acteur, **champs)
        etapes = initialiser_plan_relance(
            lead, self.acteur, depart=LUNDI_PASSE, cadence=cadence)
        self.assertTrue(etapes, cadence)
        return lead, etapes

    def _etape_libre(self, lead, libelle=FILET_JOINT_LIBELLE, cle=''):
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='generique', ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle=libelle, cle=cle,
            due_at=LUNDI_PASSE, due_date=LUNDI_PASSE.date())

    def _voir(self, resp, origine):
        self.statuts.append(resp.status_code)
        for texte in _textes(getattr(resp, 'data', None)):
            if PRENOMS.search(texte):
                self.fautes.add(f'prénom, {origine}: {texte}')
            if 'historique' in origine:
                if texte.startswith(AUTRES_ECRIVAINS):
                    continue
                texte = REPERE_STOCKE.sub('', texte)
            if MOTS_INTERDITS.search(texte):
                self.fautes.add(f'{origine} {resp.status_code}: {texte}')
        return resp

    def _post(self, etape, geste, corps=None, **options):
        options.setdefault('format', 'json')
        return self._voir(self.api.post(
            f'{BASE}{etape.pk}/{geste}/', corps or {}, **options), geste)

    def _lectures(self, *leads):
        periode = f'{BASE}suivi/?date_debut='
        aujourdhui = timezone.localdate().isoformat()
        for url in (f'{BASE}?scope=all', f'{BASE}controle/',
                    f'{periode}2026-09-01&date_fin=2026-10-15',
                    f'{periode}{aujourdhui}&date_fin={aujourdhui}',
                    *(f'/api/django/crm/leads/{lead.pk}/historique/'
                      for lead in leads)):
            resp = self._voir(self.api.get(url), url.split('?')[0])
            self.assertEqual(resp.status_code, 200, url)


class PrenomsDesModulesTests(SimpleTestCase):
    """L5S-267 — les valeurs que les modules du suivi peuvent servir."""

    def test_aucun_prenom_dans_les_valeurs_des_modules(self):
        noms = [m.name for m in pkgutil.iter_modules(apps.crm.__path__)
                if m.name.startswith('cadence_') or m.name == 'suite_touche']
        self.assertIn('suite_touche', noms)
        fautes = []
        for nom in noms:
            module = importlib.import_module(f'apps.crm.{nom}')
            for attribut, valeur in vars(module).items():
                if attribut.startswith('__'):
                    continue
                fautes += [f'{nom}.{attribut}: {texte}'
                           for texte in _textes(valeur)
                           if PRENOMS.search(texte)]
        self.assertEqual(fautes, [])

    def test_aucun_prenom_dans_le_code_des_modules(self):
        """Commentaires et noms de fichier cités compris. Restent deux CLÉS
        du catalogue des messages, enregistrées en base."""
        cles = re.compile(r'\b(annonce_appel_reda|offre_reda)\b')
        prenom = re.compile(
            PRENOMS.pattern.replace(r'\b', r'(?:\b|_)'), re.IGNORECASE)
        self.assertTrue(prenom.search('docs/crm/messages_meryem.md'))
        dossier = pathlib.Path(apps.crm.__file__).parent
        fichiers = [*sorted(dossier.glob('cadence_*.py')),
                    dossier / 'suite_touche.py',
                    dossier / 'panneau_appel.py']
        self.assertGreater(len(fichiers), 10)
        fautes = [
            f'{fichier.name}:{rang}: {ligne.strip()}'
            for fichier in fichiers
            for rang, ligne in enumerate(
                fichier.read_text(encoding='utf-8').splitlines(), 1)
            if prenom.search(cles.sub('', ligne))]
        self.assertEqual(fautes, [])


class RefusAnnulerTests(_MotsServis):
    """Les onze refus d'« Annuler » de ``motif_non_annulable``."""

    slug = 'mots-annuler'

    def _faite(self, outcome='non_joint'):
        lead, etapes = self._lead()
        marquer_etape_relance(
            etapes[0], self.acteur, RelanceEtape.Statut.FAIT, outcome=outcome)
        return lead, etapes[0]

    def _refus(self, etape):
        resp = self._post(etape, 'annuler')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.servis += resp.data['erreurs'].items()

    def setUp(self):
        super().setUp()
        self.servis = []

    def test_les_refus_de_letape_et_de_la_fiche(self):
        _, etapes = self._lead()
        self._refus(etapes[0])  # jamais traitée
        for champs in ({'traite_le': None}, {'traite_le': (
                timezone.now() - datetime.timedelta(
                    hours=ANNULATION_TOUCHE_HEURES, minutes=1))}):
            _, etape = self._faite()
            RelanceEtape.objects.filter(pk=etape.pk).update(**champs)
            self._refus(etape)
        for champs in ({'is_archived': True}, {'perdu': True},
                       {'ne_plus_contacter': True}, {'stage': stages.SIGNED}):
            lead, etape = self._faite()
            Lead.objects.filter(pk=lead.pk).update(**champs)
            self._refus(etape)
            self._lectures(lead)
        rien, date, lead = 'statut', 'traite_le', 'lead'
        # L5S-238 — les phrases EN ENTIER (celles-ci et les quatre suivantes).
        self.assertEqual(self.servis, [
            (rien, "Cette étape n'a pas été traitée par quelqu'un : il n'y a "
                   'rien à annuler.'),
            (date, "Cette étape ne porte pas d'horodatage de traitement : son "
                   'annulation ne peut pas être bornée aux 24 h.'),
            (date, "Passé 24 h, une étape traitée ne s'annule plus. Relancez "
                   'le suivi depuis la fiche.'),
            (lead, "Ce lead est archivé : restaurez-le avant d'annuler une "
                   'étape de son suivi.'),
            (lead, "Ce lead est marqué perdu : rouvrez-le avant d'annuler une "
                   'étape de son suivi.'),
            (lead, 'Ce lead est marqué « Ne plus contacter » : décochez la '
                   "case sur la fiche avant d'annuler une étape de son suivi."),
            (lead, 'Ce lead est signé : les étapes de son suivi ne se '
                   'rouvrent plus.')])

    def test_les_refus_des_effets(self):
        lead, etapes = self._lead()
        for _ in range(30):
            suivante = lead.relance_etapes.filter(
                cadence='contact', statut=RelanceEtape.Statut.A_FAIRE
            ).order_by('ordre').first()
            if suivante is None:
                break
            derniere = suivante
            marquer_etape_relance(
                suivante, self.acteur, RelanceEtape.Statut.FAIT,
                outcome='non_joint')
        self._refus(derniere)  # parti au froid
        nee, etapes = self._lead()
        etape = etapes[0]
        avant = list(nee.relance_etapes.values_list('pk', flat=True))
        marquer_etape_relance(
            etape, self.acteur, RelanceEtape.Statut.FAIT, outcome='joint')
        marquer_etape_relance(
            nee.relance_etapes.exclude(pk__in=avant).get(), self.acteur,
            RelanceEtape.Statut.SAUTEE)
        self._refus(etape)  # étape née déjà traitée
        devis, _etapes = self._lead()
        envoi = self._etape_libre(devis)
        marquer_etape_relance(envoi, self.acteur, RelanceEtape.Statut.FAIT)
        self._refus(envoi)  # envoi du devis acté
        bougee, etape = self._faite('joint')
        Lead.objects.filter(pk=bougee.pk).update(stage=stages.QUOTE_SENT)
        self._refus(etape)  # étape du lead changée depuis
        self._lectures(lead, nee, devis, bougee)
        self.assertEqual(self.servis, [
            ('statut', 'Cette étape a clôturé le suivi : le dossier est parti '
                       'au froid. Relancez le suivi depuis la fiche plutôt que '
                       'cette annulation.'),
            ('statut', "L'étape programmée par ce geste a déjà été traitée : "
                       "annuler celui-ci n'est plus possible."),
            ('statut', "Cette étape a acté l'envoi du devis (le lead est passé "
                       f'« {stages.STAGE_LABELS[stages.QUOTE_SENT]} ») : cet '
                       'effet ne se défait pas ici.'),
            ('lead', "L'étape du lead a changé depuis : l'avance produite par "
                     'cette étape ne peut plus être défaite.')])


class RefusGestesTests(_MotsServis):
    """Les refus de « Fait », « Sauter », « Reporter » et « Pièce reçue »."""

    slug = 'mots-gestes'

    def test_fait_sauter_reporter_piece_sur_une_etape_close(self):
        lead, etapes = self._lead()
        marquer_etape_relance(
            etapes[0], self.acteur, RelanceEtape.Statut.FAIT,
            outcome='non_joint')
        for geste in ('fait', 'sauter', 'reporter'):
            self._post(etapes[0], geste)
        self._post(etapes[0], 'fait', {'reponse': 'plus_tard'})
        self._post(etapes[0], 'piece-recue', {'type_piece': 'facture'})
        self.assertEqual(set(self.statuts), {409})
        self._lectures(lead)

    def test_les_refus_de_saisie(self):
        _, etapes = self._lead()
        appel = next(e for e in etapes if e.canal == RelanceEtape.Canal.APPEL)
        self._post(appel, 'fait')  # issue obligatoire
        self._post(appel, 'fait', {'outcome': 'inconnue'})
        self._post(appel, 'fait', {'reponse': 'inconnue'})
        self._post(etapes[0], 'piece-recue', {'type_piece': 'plan'})
        for corps in ({'mode': 'autre'}, {'due_at': 'demain'},
                      {'due_at': '2020-01-01T10:00:00Z'},
                      {'due_at': '9999-12-31T10:00:00Z'},
                      {'rappel_le': '2099-01-05', 'note': 'x' * 501}):
            self._post(etapes[0], 'reporter', corps)
        signe, autres = self._lead()
        Lead.objects.filter(pk=signe.pk).update(stage=stages.SIGNED)
        self._post(autres[0], 'piece-recue', {'type_piece': 'facture'})
        tache_lead, _etapes = self._lead()
        tache = self._etape_libre(tache_lead, cle=CLE_DEVIS)
        self._post(tache, 'sauter')
        self.assertTrue(set(self.statuts) <= {400, 409}, self.statuts)

    def test_la_liste_dit_ce_qui_manque_a_la_mise_au_froid(self):
        """``conditions_suite`` : une phrase servie sur la dernière étape."""
        lead, _etapes = self._lead(cadence='apres_devis')
        resp = self._voir(self.api.get(f'{BASE}?scope=all'), 'liste')
        lignes = resp.data.get('results', resp.data) if isinstance(
            resp.data, dict) else resp.data
        conditions = [ligne['conditions_suite'] for ligne in lignes
                      if ligne['lead'] == lead.pk and ligne['conditions_suite']]
        self.assertTrue(conditions)

    def _chaque_reponse(self, cadence, choisir):
        """Chaque réponse du panneau, sans puis avec date, sur une étape."""
        for reponse in REPONSES_TOUCHE:
            for corps in ({}, {'rappel_le': '2027-03-01', 'note': 'Essai'}):
                lead, etapes = self._lead(cadence=cadence)
                etape = choisir(lead, etapes)
                self._post(etape, 'fait', {'reponse': reponse, **corps})
                self._voir(self.api.get(
                    f'/api/django/crm/leads/{lead.pk}/historique/'),
                    f'historique après {reponse}')

    def test_chaque_reponse_sur_la_prise_de_contact(self):
        self._chaque_reponse('contact', lambda lead, etapes: etapes[0])

    def test_chaque_reponse_sur_un_appel_de_contact(self):
        self._chaque_reponse('contact', lambda lead, etapes: next(
            e for e in etapes if e.canal == RelanceEtape.Canal.APPEL))

    def test_chaque_reponse_sur_le_suivi_de_proposition(self):
        self._chaque_reponse('apres_devis', lambda lead, etapes: etapes[0])

    def test_chaque_reponse_sur_une_etape_libre(self):
        self._chaque_reponse(
            'contact', lambda lead, etapes: self._etape_libre(lead))


class GestesAcceptesTests(_MotsServis):
    """Les réponses et l'historique des gestes qui passent."""

    slug = 'mots-acceptes'

    def test_fait_annuler_reporter_et_veille(self):
        lead, etapes = self._lead()
        self._post(etapes[0], 'fait', {'outcome': 'joint'})
        self._post(etapes[0], 'annuler')
        self._post(etapes[0], 'reporter', {
            'rappel_le': '2099-01-05', 'note': 'Essai'})
        court = timezone.localdate() + datetime.timedelta(days=5)
        for jour in (court.isoformat(), '2099-03-02'):
            autre, autres = self._lead()
            self._post(autres[0], 'reporter', {
                'rappel_le': jour, 'mode': 'veille'})
            self._lectures(autre)
        saute, sautees = self._lead()
        self._post(sautees[0], 'sauter', {'note': 'Essai'})
        self.assertEqual(set(self.statuts), {200})
        self.assertTrue(LeadActivity.objects.filter(lead=saute).exists())
        self._lectures(lead, saute)

    def test_annuler_un_passage_au_froid(self):
        lead, etapes = self._lead()
        self._post(etapes[0], 'fait', {'outcome': 'joint'})
        lead.refresh_from_db()
        url = f'/api/django/crm/leads/{lead.pk}/'
        for corps in (
                {'stage': stages.COLD, 'parc_raison': 'budget'},
                {'stage': lead.stage, 'undo': True}):
            res = self.api.patch(url, corps, format='json')
            self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, body__startswith='Arrêt annulé').exists())
        self._lectures(lead)


class PhrasesDesFonctionsTests(_MotsServis):
    slug = 'mots-fonctions'

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        super().setUp()

    def _dire(self, origine, *valeurs):
        textes = list(_textes(valeurs))
        self.assertTrue(textes, origine)
        self.fautes.update(f'{origine}: {t}' for t in textes
                           if MOTS_INTERDITS.search(t))

    def _fiche(self, **champs):
        self.rang += 1
        champs.setdefault('owner', self.acteur)
        return Lead.objects.create(
            company=self.company, nom=f'Essai phrase {self.rang:03d}',
            **champs)

    def test_les_gardes_du_demarrage(self):
        signe = self._fiche(telephone='+212661000101', stage=stages.SIGNED)
        jumeau = self._fiche(telephone='+212661000102')
        deja, _ = self._lead(telephone='+212661000103')
        fiches = [
            None,
            self._fiche(source=Lead.Source.ODOO_IMPORT_TEST),
            self._fiche(stage=stages.CONTACTED),
            self._fiche(perdu=True),
            self._fiche(),
            self._fiche(telephone=signe.telephone),
            self._fiche(telephone=jumeau.telephone),
            deja,
        ]
        refus = [_garde_cadence_contact(fiche) for fiche in fiches]
        self.assertEqual([code for code, _motif in refus], [
            'absent', 'miroir', 'deja_contacte', 'inactif', 'sans_numero',
            'deuxieme_affaire', 'doublon', 'deja_en_place'])
        self._dire('garde de démarrage', [motif for _code, motif in refus],
                   SUITE_DEJA_CONTACTE)

    def test_le_remplacement_et_le_conflit_de_deux_suivis(self):
        lead, _ = self._lead(telephone='+212661000111')
        with self.assertRaises(CadenceRemplacementAConfirmer) as confirmer:
            initialiser_plan_relance(
                lead, self.acteur, cadence='apres_devis',
                exiger_confirmation=True)
        self._dire('à confirmer', str(confirmer.exception),
                   _message_remplacement_cadence({
                       'cadence_libelle': 'Après devis',
                       'cadences_arretees_libelles': ['Contact', 'Réveil'],
                       'touches_ouvertes': 1}))
        initialiser_plan_relance(
            lead, self.acteur, cadence='apres_devis',
            motif_remplacement='Essai')
        with self.assertRaises(CadenceActiveConflit) as conflit:
            initialiser_plan_relance(lead, self.acteur, cadence='contact')
        self._dire('conflit', str(conflit.exception))
        autre, _ = self._lead(telephone='+212661000112')
        initialiser_plan_relance(autre, self.acteur, cadence='apres_devis')
        self._dire('motifs de remplacement', list(
            RelanceEtape.objects.filter(
                lead__in=[lead, autre], statut=RelanceEtape.Statut.ANNULEE)
            .values_list('note', flat=True)))

    def test_le_journal_et_la_phrase_des_etapes(self):
        lead, etapes = self._lead(telephone='+212661000121')
        marquer_etape_relance(
            etapes[0], self.acteur, RelanceEtape.Statut.FAIT,
            outcome='non_joint')
        marquer_etape_relance(
            etapes[1], self.acteur, RelanceEtape.Statut.SAUTEE)
        journal = journal_relance(self.company, self.acteur, lead.pk)
        ouvert = [journal['etat']['phrase']]
        arreter_cadence(lead, user=self.acteur, motif='Essai')
        journal = journal_relance(self.company, self.acteur, lead.pk)
        # Les lignes relues sur le stocké gardent leur tête d'origine.
        lignes = [ligne for ligne in journal['lignes']
                  if not ligne['titre'].startswith(AUTRES_ECRIVAINS)]
        self.assertTrue(lignes)
        self._dire('journal', lignes, journal['etat']['phrase'], ouvert)
        self._dire('file', phrases_par_etape(
            {}, list(lead.relance_etapes.all())))

    def test_le_reveil_de_saison(self):
        ete = datetime.datetime(2026, 7, 8, 10, tzinfo=horaires.CASABLANCA)
        dormant = self._fiche(stage=stages.COLD)
        motifs = [_motif_de_refus(dormant, maintenant=GEL.replace(month=1)),
                  _motif_de_refus(self._fiche(), maintenant=ete)]
        self._etape_libre(dormant)
        motifs.append(_motif_de_refus(dormant, maintenant=ete))
        self.assertTrue(all(motifs), motifs)
        self._dire('réveil de saison', motifs)

    def test_les_refus_des_gestes(self):
        lead, etapes = self._lead(telephone='+212661000131')
        etape = etapes[0]
        junk = controler_perdu_junk(
            etape, RelanceEtape.Statut.SAUTEE, '', True)
        self._dire('perdu junk', junk[1])
        RelanceEtape.objects.filter(pk=etape.pk).update(
            statut=RelanceEtape.Statut.ANNULEE, libelle='')
        etape.refresh_from_db()
        self._dire('geste', refus_deja_traitee(etape),
                   refus_tache_non_sautable(
                       self._etape_libre(lead, cle='preparer_devis'),
                       RelanceEtape.Statut.SAUTEE))
        with self.assertRaises(ConflitEtat) as message:
            garde_rendu_whatsapp(etape)
        self._dire('message refusé', message.exception.detail)

    def test_le_placement_des_anciens_leads(self):
        self._dire('décisions', [libelle for _, libelle, _ in
                                 PLACEMENT_DECISIONS])
        ancien = datetime.datetime(2025, 1, 6, 12, tzinfo=horaires.CASABLANCA)
        cas = (
            ('contact', 'contact_positionne', LUNDI_PASSE, {'perdu': True}),
            ('contact', 'contact_positionne', ancien, {}),
            ('reveil', 'dormant_devis', LUNDI_PASSE, {'perdu': True}),
        )
        for cadence, code, depart, champs in cas:
            lead = self._fiche(telephone='+212661000141', **champs)
            with self.assertRaises(PlacementImpossible) as impossible:
                _placer_un(
                    {'lead': lead, 'cadence': cadence, 'code': code,
                     'depart': depart, 'devis': None, 'positionne': True,
                     'historique': True, 'prochaine_touche': ''},
                    user=self.acteur, maintenant=GEL)
            self._dire(f'placement {code}', str(impossible.exception))

    def test_la_cause_du_canal(self):
        fixe = self._fiche(telephone='+212522000151')
        conversion = conversion_numero(fixe, 'identite')
        self._dire('cause du canal', conversion)

    def test_les_refus_du_lancement_et_de_larret(self):
        lead = self._fiche(telephone='+212661000161')
        base = f'/api/django/crm/leads/{lead.pk}/relance/'
        for geste, corps in (
                ('initialiser', {'cadence': 'inconnue'}),
                ('arreter', {'motif': 'Essai', 'cadences': 'contact'})):
            resp = self.api.post(f'{base}{geste}/', corps, format='json')
            self.assertEqual(resp.status_code, 400, resp.data)
            self._dire(geste, resp.data)


#: L5S-273 — ce que le code des fichiers du suivi écrit encore avec « touche »
#: ou « cadence » : des lignes posées dans l'historique de la fiche, dont le
#: début est relu par le journal (``REPERE_STOCKE``, ``AUTRES_ECRIVAINS``), et
#: des refus. La liste ne fait que RACCOURCIR : une phrase corrigée en sort,
#: une phrase neuve n'y entre pas.
RESTES_ECRITS = frozenset({
    ('cadence_initialisation.py', 'Cadence de relance non initialisée :'),
    ('cadence_initialisation.py', 'Plan de relance initialisé — cadence «'),
    ('cadence_initialisation.py', 'touche(s) prévue(s), première le'),
    ('cadence_messages.py', 'touche annulée'),
    ('cadence_placement.py', 'Placé dans la cadence'),
    ('cadence_placement.py', 'à la touche «'),
    ('cadence_plan.py',
     ') — cadence courte « deuxième affaire » lancée, PAS le protocole de '
     'prise de contact. Les deux fiches restent distinctes : aucune fusion '
     'automatique.'),
    ('cadence_plan.py', 'touche(s)) :'),
    ('cadence_plan.py', '— cadence courte « deuxième affaire ».'),
    ('cadence_plan.py', '— touche «'),
    ('cadence_reperes.py', 'Touche «'),
    ('cadence_reperes.py', 'WhatsApp ouvert — touche «'),
    ('cadence_selectors.py', 'Cadence après devis déjà en cours'),
    ('cadence_selectors.py', 'Cadence de relance non initialisée'),
    ('cadence_selectors.py', 'Touche «'),
    ('cadence_selectors.py', 'WhatsApp ouvert — touche'),
    ('cadence_signaux.py', ': touche «'),
    ('cadence_signaux.py', 'La touche du plan «'),
    ('cadence_signaux.py',
     'Rappel demandé par le client : la prochaine touche est ramenée au'),
    ('cadence_touche.py', ': touche «'),
    # Un motif de LECTURE des lignes de report déjà écrites dans l'historique
    # (L5S-266), pas une phrase servie.
    ('cadence_touche.py',
     '[^—]* — touche « (?P<report>.*?) »'
     '(?: \\(note : (?P<note_report>.*)\\))?'),
    ('cadence_views.py', 'Message de relance ouvert (touche #'),
    ('cadence_visite.py',
     'Relances recalées sur le retour de visite — prochaine touche le'),
    ('selectors_libelles.py', 'Touche n°'),
})
IDENTIFIANT = re.compile(r'^[a-z0-9_./:%{}\-\s]+$')


def _phrases_ecrites(chemin):
    """Les chaînes d'un fichier qui sont des PHRASES : ni commentaire de
    fonction, ni message de journal technique, ni identifiant."""
    import ast

    arbre = ast.parse(chemin.read_text(encoding='utf-8'))
    hors_ecran = set()
    for noeud in ast.walk(arbre):
        corps = getattr(noeud, 'body', None)
        if (isinstance(noeud, (ast.Module, ast.ClassDef, ast.FunctionDef,
                               ast.AsyncFunctionDef))
                and corps and isinstance(corps[0], ast.Expr)
                and isinstance(corps[0].value, ast.Constant)):
            hors_ecran.add(id(corps[0].value))
        if (isinstance(noeud, ast.Call)
                and isinstance(noeud.func, ast.Attribute)
                and isinstance(noeud.func.value, ast.Name)
                and noeud.func.value.id in ('logger', 'logging', 'warnings')):
            hors_ecran.update(
                id(n) for n in ast.walk(noeud) if isinstance(n, ast.Constant))
    for noeud in ast.walk(arbre):
        if (isinstance(noeud, ast.Constant) and isinstance(noeud.value, str)
                and id(noeud) not in hors_ecran):
            texte = noeud.value.strip()
            if ' ' in texte and not IDENTIFIANT.match(texte):
                yield texte


class PhrasesEcritesDansLeCodeTests(SimpleTestCase):
    """L5S-259, L5S-273 — les phrases écrites dans ``cadence_*.py`` et
    ``selectors_libelles.py`` : ni « touche » ni « cadence », hors des restes
    nommés."""

    maxDiff = None

    def test_aucune_phrase_neuve_ne_dit_touche_ni_cadence(self):
        dossier = pathlib.Path(apps.crm.__file__).parent
        fichiers = [*sorted(dossier.glob('cadence_*.py')),
                    dossier / 'selectors_libelles.py']
        self.assertGreater(len(fichiers), 15)
        trouvees = {
            (fichier.name, texte) for fichier in fichiers
            for texte in _phrases_ecrites(fichier)
            if MOTS_INTERDITS.search(texte)}
        self.assertEqual(sorted(trouvees - RESTES_ECRITS), [],
                         'phrase neuve avec « touche » ou « cadence »')
        self.assertEqual(sorted(RESTES_ECRITS - trouvees), [],
                         'reste corrigé : le retirer de RESTES_ECRITS')

    def test_les_phrases_corrigees_le_restent(self):
        from apps.crm.cadence_messages import REFUS_PREUVE_MANQUANTE

        self.assertIn('passez cette étape', REFUS_PREUVE_MANQUANTE)
        self.assertIsNone(MOTS_INTERDITS.search(REFUS_PREUVE_MANQUANTE))
