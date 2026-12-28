"""L5S-269 — aucun TEXTE servi par le suivi ne dit « touche » ni « cadence ».

La garde EXÉCUTE les routes réelles (``fait``, ``annuler``, ``reporter``,
``sauter``, ``piece-recue``, la liste, ``suivi``, ``controle`` et
l'historique de la fiche), refus 400/409 compris, puis parcourt les VALEURS
des réponses JSON. Les clés d'API et les codes internes (chaînes sans espace
ni majuscule, ex. ``deuxieme_affaire``) ne sont pas des textes.

Dans l'historique, la garde tient les lignes écrites par ``cadence_touche`` et
``cadence_reponses``. Restent hors de sa portée les lignes des autres
écrivains (``AUTRES_ECRIVAINS``), la tête « Touche « libellé » » de la ligne de
clôture (un repère que le moteur relit sur l'historique DÉJÀ stocké) et la
route ``journal``.
"""
import datetime
import re

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm import horaires, stages
from apps.crm.cadence_config import CLE_DEVIS
from apps.crm.cadence_plan import initialiser_plan_relance
from apps.crm.cadence_reperes import FILET_JOINT_LIBELLE
from apps.crm.cadence_reponses import REPONSES_TOUCHE
from apps.crm.cadence_touche import ANNULATION_TOUCHE_HEURES, marquer_etape_relance
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.parametres.models import CompanyProfile

User = get_user_model()

MOTS_INTERDITS = re.compile(r'touche|cadence', re.IGNORECASE)
CODE_INTERNE = re.compile(r'^[a-z0-9_./:-]+$')
BASE = '/api/django/crm/relance-etapes/'
AUTRES_ECRIVAINS = (
    'Cadence ', 'Plan de relance initialisé', 'Rappel demandé',
    'WhatsApp ouvert', 'auto — ')
REPERE_STOCKE = re.compile(r'^Touche « ')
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


class _Base(TestCase):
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


class RefusAnnulerTests(_Base):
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


class RefusGestesTests(_Base):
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


class GestesAcceptesTests(_Base):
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
