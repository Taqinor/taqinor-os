"""CRX26 — la date « aujourd'hui » du CRM est celle de Casablanca, pas d'UTC.

``settings.TIME_ZONE`` valait ``'UTC'`` : ``timezone.localdate()`` rendait donc
la date UTC. Africa/Casablanca ayant été à UTC+1 la majeure partie de l'année
jusqu'au 19/09/2026 (décret n° 2.26.530 : UTC+0 depuis le 20/09),
**entre 23 h et minuit UTC il est déjà demain au Maroc** — et pendant cette
heure-là, chaque décision de date du CRM était fausse d'un jour entier :
relance « du jour », étape « en retard », signal d'intérêt « déjà noté
aujourd'hui », départ d'une cadence de relance, certification échue.

AUD836 a depuis basculé ``settings.TIME_ZONE`` sur ``'Africa/Casablanca'`` :
le fuseau ACTIF et le fuseau MÉTIER coïncident enfin. Ce module reste la
source de vérité du sujet — le helper ``aujourd_hui_local`` continue de
convertir EXPLICITEMENT (il ne dépend pas du réglage, c'est le but) et la
garde ci-dessous continue d'interdire un ``timezone.localdate()`` nu dans
``apps/crm`` : une décision de date métier se lit dans le fuseau métier, pas
dans un réglage global qu'un déploiement pourrait changer.

Ce module vérifie le helper ``core.dates.aujourd_hui_local``, deux sites
métier de bout en bout, et pose la GARDE qui empêche un nouveau
``timezone.localdate()`` nu de rentrer dans ``apps/crm``.
"""
import datetime as dt
import re
from pathlib import Path
from unittest.mock import patch

from django.test import TestCase

from apps.crm.models import Partenaire, RelanceEtape
from apps.crm.serializers_cadence import RelanceEtapeSerializer
from authentication.models import Company
from core.dates import FUSEAU_METIER, aujourd_hui_local, maintenant_local

UTC = dt.timezone.utc

#: 1ᵉʳ mai 2026, 23 h 30 UTC — à cette date Casablanca est encore à UTC+1
#: (le décret n° 2.26.530 ne ramène le pays à UTC+0 que le 20/09/2026) :
#: il est déjà le 2 mai sur le terrain. C'est LA fenêtre du défaut.
FIN_DE_SOIREE_UTC = dt.datetime(2026, 5, 1, 23, 30, tzinfo=UTC)
#: Le même jour à midi : aucune ambiguïté, les deux dates coïncident.
MIDI_UTC = dt.datetime(2026, 5, 1, 12, 0, tzinfo=UTC)


class AujourdHuiLocalTests(TestCase):
    def test_fuseau_metier_est_casablanca(self):
        self.assertEqual(FUSEAU_METIER, 'Africa/Casablanca')

    def test_avant_minuit_utc_on_est_deja_demain_au_maroc(self):
        self.assertEqual(
            aujourd_hui_local(FIN_DE_SOIREE_UTC), dt.date(2026, 5, 2))
        # Et c'est bien DIFFÉRENT de la date UTC — le défaut, en une ligne.
        self.assertNotEqual(
            aujourd_hui_local(FIN_DE_SOIREE_UTC), FIN_DE_SOIREE_UTC.date())

    def test_en_journee_les_deux_dates_coincident(self):
        self.assertEqual(aujourd_hui_local(MIDI_UTC), MIDI_UTC.date())

    def test_sans_argument_lit_l_horloge(self):
        with patch('core.dates.timezone.now', return_value=FIN_DE_SOIREE_UTC):
            self.assertEqual(aujourd_hui_local(), dt.date(2026, 5, 2))

    def test_maintenant_local_est_aware_et_decale(self):
        local = maintenant_local(FIN_DE_SOIREE_UTC)
        self.assertIsNotNone(local.tzinfo)
        self.assertEqual(local.hour, 0)   # 23 h 30 UTC = 00 h 30 à Casablanca
        self.assertEqual(local.minute, 30)

    def test_datetime_naif_est_rendu_aware_avant_conversion(self):
        """Un datetime NAÏF est interprété dans le fuseau ACTIF de Django.

        AUD836 — ce fuseau actif est désormais Africa/Casablanca (il valait
        'UTC') : 23 h 30 naïf est donc déjà une heure LOCALE marocaine, et la
        conversion vers le fuseau métier ne déplace plus rien. Ce que le test
        verrouille reste le même : jamais de datetime laissé naïf.
        """
        naif = dt.datetime(2026, 5, 1, 23, 30)
        local = maintenant_local(naif)
        self.assertIsNotNone(local.tzinfo)
        self.assertEqual(local.hour, 23)
        self.assertEqual(aujourd_hui_local(naif), dt.date(2026, 5, 1))


class SitesMetierTests(TestCase):
    """Deux sites réels, pris à la fenêtre 23 h-minuit UTC."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor CRX26', slug='taqinor-crx26')

    def test_certification_expire_le_jour_marocain(self):
        """Certification échéant le 2 mai, horloge au 2 mai 23 h 30 UTC : il
        est le 3 mai au Maroc, la certification est ÉCHUE. En date UTC elle
        aurait encore été valide pendant une heure."""
        partenaire = Partenaire(
            company=self.company, nom='Installateur CRX26',
            token_acces='crx26-token',
            date_expiration_certification=dt.date(2026, 5, 2))
        soir = dt.datetime(2026, 5, 2, 23, 30, tzinfo=UTC)

        with patch('core.dates.timezone.now', return_value=soir):
            self.assertTrue(partenaire.certification_expiree)

        # Contrôle : à midi le même jour, elle est encore valide.
        midi = dt.datetime(2026, 5, 2, 12, 0, tzinfo=UTC)
        with patch('core.dates.timezone.now', return_value=midi):
            self.assertFalse(partenaire.certification_expiree)

    def test_etape_de_relance_en_retard_sur_le_jour_marocain(self):
        """Étape due le mardi 5 mai, horloge au 5 mai 23 h 30 UTC : au Maroc
        on est le mercredi 6, l'étape est EN RETARD. La date UTC l'aurait
        dite à l'heure. (ALEA32 : « en retard » se compte en jours OUVRÉS —
        l'ancienne échéance d'un samedi n'est plus en retard un dimanche ;
        la preuve du fuseau se fait donc sur deux jours ouvrés.)"""
        from apps.crm.models import Lead

        lead = Lead.objects.create(company=self.company, nom='Lead CRX26')
        etape = RelanceEtape.objects.create(
            company=self.company, lead=lead, ordre=1,
            due_date=dt.date(2026, 5, 5),
            canal=RelanceEtape.Canal.APPEL, libelle='Relancer')
        soir = dt.datetime(2026, 5, 5, 23, 30, tzinfo=UTC)

        with patch('core.dates.timezone.now', return_value=soir):
            self.assertTrue(RelanceEtapeSerializer(etape).data['overdue'])

        midi = dt.datetime(2026, 5, 5, 12, 0, tzinfo=UTC)
        with patch('core.dates.timezone.now', return_value=midi):
            self.assertFalse(RelanceEtapeSerializer(etape).data['overdue'])


class BasculeDuJourListeTests(TestCase):
    """L5F-312 — « Aujourd'hui » et « En retard » de la liste des leads
    changent de jour à MINUIT AU MAROC (UTC+0 depuis le 20/09/2026), pas une
    heure plus tôt : à 23 h 30 UTC le jour est encore le même, à 00 h 30 UTC
    il a changé. Horloge entière figée (``testkit.time.frozen``).

    Avec une base de fuseaux d'avant le décret (UTC+1), 23 h 30 UTC serait
    déjà « demain » : tout ce qui était dû aujourd'hui passerait en retard —
    c'est ce que l'essai du 28/12 a montré (« Aujourd'hui 0 / En retard 613 »
    à 23 h 21 UTC)."""

    JOUR = dt.date(2026, 12, 16)  # un mercredi ; le jeudi 17 est ouvré aussi
    SOIR = dt.datetime(2026, 12, 16, 23, 30, tzinfo=UTC)
    NUIT = dt.datetime(2026, 12, 17, 0, 30, tzinfo=UTC)

    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.records.models import Activity, ActivityType

        self.company = Company.objects.create(
            nom='Taqinor L5F-312', slug='taqinor-l5f-312')
        self.user = get_user_model().objects.create_user(
            username='l5f312', password='x', role_legacy='admin',
            company=self.company)

        def lead(nom, **champs):
            return Lead.objects.create(
                company=self.company, nom=nom, owner=self.user, **champs)

        self.rappel = lead('Rappel du jour', relance_date=self.JOUR)
        self.touche = lead('Touche du jour')
        RelanceEtape.objects.create(
            company=self.company, lead=self.touche, ordre=1,
            due_date=self.JOUR,
            due_at=dt.datetime(2026, 12, 16, 9, 0, tzinfo=UTC),
            canal=RelanceEtape.Canal.APPEL, libelle='Relancer')
        self.activite = lead('Activité du jour')
        Activity.objects.create(
            company=self.company, object_id=self.activite.pk,
            content_type=ContentType.objects.get_for_model(Lead),
            activity_type=ActivityType.objects.create(
                company=self.company, nom='Appel'),
            summary='Rappeler', due_date=self.JOUR)

    def _lectures(self, instant):
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.crm.selectors import relances_du_jour
        from testkit.time import frozen

        with frozen(instant):
            api = APIClient()
            api.credentials(HTTP_AUTHORIZATION=(
                f'Bearer {AccessToken.for_user(self.user)}'))
            compteurs = api.get('/api/django/crm/leads/compteurs/').json()
            liste = api.get(
                '/api/django/crm/leads/', {'ordering': 'urgence'}).json()
            lignes = {ligne['id']: ligne for ligne in liste['results']}

            def portee(scope):
                return set(relances_du_jour(
                    self.company, self.user, scope=scope
                ).values_list('pk', flat=True))

            return {
                'jour': aujourd_hui_local(),
                'rappels_du_jour': portee('today'),
                'rappels_en_retard': portee('overdue'),
                'compteur_aujourdhui': compteurs['aujourdhui'],
                'compteur_en_retard': compteurs['en_retard'],
                'touche_en_retard':
                    lignes[self.touche.pk]['touche_en_retard'],
                'etat_activite':
                    lignes[self.activite.pk]['next_activity']['state'],
            }

    def test_a_23h30_utc_le_jour_n_a_pas_change(self):
        self.assertEqual(self._lectures(self.SOIR), {
            'jour': self.JOUR,
            'rappels_du_jour': {self.rappel.pk},
            'rappels_en_retard': set(),
            'compteur_aujourdhui': 1,
            'compteur_en_retard': 0,
            'touche_en_retard': False,
            'etat_activite': 'today',
        })

    def test_a_00h30_utc_le_jour_a_change(self):
        self.assertEqual(self._lectures(self.NUIT), {
            'jour': self.JOUR + dt.timedelta(days=1),
            'rappels_du_jour': set(),
            'rappels_en_retard': {self.rappel.pk},
            'compteur_aujourdhui': 0,
            'compteur_en_retard': 1,
            'touche_en_retard': True,
            'etat_activite': 'overdue',
        })


# ── Garde : aucun nouveau `timezone.localdate()` nu dans apps/crm ────────────

_RACINE_CRM = Path(__file__).resolve().parent

#: Les deux formes qui rendent la date UTC au lieu de la date marocaine.
_FORMES_NUES = re.compile(
    r'timezone\.localdate\s*\(|timezone\.now\s*\(\s*\)\s*\.date\s*\(')


def _fichiers_de_production():
    """Modules de PRODUCTION d'``apps/crm`` (hors migrations et tests)."""
    for chemin in sorted(_RACINE_CRM.rglob('*.py')):
        parties = chemin.relative_to(_RACINE_CRM).parts
        if 'migrations' in parties:
            continue
        nom = chemin.name
        if (nom.startswith(('test_', 'tests_')) or nom == 'tests.py'
                or 'tests' in parties):
            continue
        yield chemin


#: Échantillons de code que la garde DOIT capturer, et ceux qu'elle doit
#: laisser passer. Déclarés ici, hors de toute ligne d'assertion : le balayage
#: `check_test_determinism` cherche un appel d'horloge VIVANT à côté d'un
#: `assert…`, et prendrait ces chaînes littérales pour tel (elles ne sont que
#: des entrées de la regex — ce module ne lit jamais l'heure).
_EXEMPLES_INTERDITS = (
    'today = timezone.localdate()',
    'd = timezone.now().date()',
    'self.lead.stage_date = timezone.localdate( )',
)
_EXEMPLES_LEGITIMES = (
    'd = aujourd_hui_local()',
    # Un horodatage technique reste parfaitement légitime.
    'quand = timezone.now()',
    'if lead.stage == timezone_label:',
)


def _lignes_de_code(texte):
    """Lignes NON commentées (une mention d'une forme interdite dans un
    commentaire explicatif ne doit pas faire rougir la garde)."""
    for numero, ligne in enumerate(texte.splitlines(), start=1):
        if ligne.lstrip().startswith('#'):
            continue
        yield numero, ligne


class GardeDateMetierTests(TestCase):
    def test_aucune_forme_nue_dans_apps_crm(self):
        fautes = []
        for chemin in _fichiers_de_production():
            texte = chemin.read_text(encoding='utf-8')
            for numero, ligne in _lignes_de_code(texte):
                if _FORMES_NUES.search(ligne):
                    fautes.append(
                        f'{chemin.relative_to(_RACINE_CRM)}:{numero}: '
                        f'{ligne.strip()}')
        self.assertEqual(
            fautes, [],
            "CRX26 — date UTC utilisée comme date métier dans apps/crm. "
            "settings.TIME_ZONE vaut 'UTC' : entre 23 h et minuit ces appels "
            "rendent la veille du jour marocain. Utiliser "
            "`from core.dates import aujourd_hui_local` puis "
            "`aujourd_hui_local()`.\n" + '\n'.join(fautes))

    def test_la_garde_sait_rougir(self):
        """Une garde qui ne peut plus rougir est inutilisable."""
        for exemple in _EXEMPLES_INTERDITS:
            self.assertIsNotNone(_FORMES_NUES.search(exemple), exemple)
        for exemple in _EXEMPLES_LEGITIMES:
            self.assertIsNone(_FORMES_NUES.search(exemple), exemple)

    def test_la_garde_ignore_les_commentaires(self):
        lignes = list(_lignes_de_code('# timezone.localdate() interdit\nx = 1'))
        self.assertEqual(lignes, [(2, 'x = 1')])

    def test_la_garde_couvre_les_quatre_modules_convertis(self):
        """Filet anti-régression du filtre : si ``_fichiers_de_production``
        cessait de voir ces modules, la garde deviendrait verte à vide."""
        vus = {c.name for c in _fichiers_de_production()}
        for attendu in ('selectors.py', 'services.py', 'models.py',
                        'serializers.py'):
            self.assertIn(attendu, vus)
