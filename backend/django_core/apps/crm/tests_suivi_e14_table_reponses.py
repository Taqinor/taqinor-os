"""SUIVI E14 — les réponses servies suivent la TABLE du parcours, étape par
étape.

SUIVI-PARCOURS 30/09/2026 (ordre fondateur : « make sure we have the right set
of answers after each step »). ``suite_touche.cles_de_reponse`` ne
connaissait que la CADENCE : une étape « Décider la suite » recevait les
réponses d'un appel générique, un débrief de visite celles du suivi de
proposition. Désormais le TYPE d'étape est reconnu comme la table le
reconnaît (``type_etape`` : la clé moteur, puis le libellé, puis cadence +
canal) et les clés servies sont EXACTEMENT celles de la table
(``frontend/src/features/crm/relances/parcours_suivi.json``), dans son ordre,
suivies de « Sauter » hors des tâches.

Cette garde LIT la table et exige :

* chaque type de la table est reconnu (étape posée depuis la clé, étape
  posée avant la clé, libellés historiques, chaque cadence et chaque canal) ;
* ``cles_de_reponse`` == les clés de la table ;
* chaque clé a une promesse NON VIDE et chaque code sa phrase d'écran ;
* le serveur ACCEPTE chaque réponse qu'il sert (restrictions par cadence,
  par CLÉ d'étape et par CANAL de ``REPONSES_TOUCHE``).

Les classes de la table ne touchent pas la base (``SimpleTestCase``).

L5S-002 (GEL) — à la suite, la table « requête → réponse HTTP → effets » de
« Fait » / « Sauter » : UNE ligne par branche de ``_marquer`` et ``_repondre``
(``cadence_views.py``), avec les étapes fermées, déplacées et nées, et les
activités écrites DANS L'ORDRE. Horloge FIXE : mercredi 23/09/2026, 10 h à
Casablanca. ``fait`` porte aussi un refus « Objet JSON attendu » qu'aucune
requête n'atteint (``CorpsTexteMixin`` refuse le corps avant) : constat.
"""
import datetime
import itertools
import json
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages, cadence_reperes
from apps.crm import cadence_reponses
from apps.crm import suite_touche as st
from apps.crm.cadence_config import (
    CADENCE_DE_LA_CLE, cle_de, ordres_appel_decision)
from apps.crm.cadence_reperes import prefixe_activite_message_ouvert
from apps.crm.cadence_signaux import TOUCHES_SIGNAL
from apps.crm.cadence_views import (
    MESSAGE_ETAPE_DEJA_TRAITEE, MESSAGE_ISSUE_APPEL_OBLIGATOIRE,
    MESSAGE_REFUS_SUR_DECIDER_SUITE, MESSAGE_TACHE_NON_SAUTABLE)
from apps.crm.models import Lead, LeadActivity, MotifPerte, RelanceEtape
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import (
    CADENCES_DEFAUT, Cadence, CadenceRelanceEtape, barreau_par_defaut)

User = get_user_model()

RACINE = Path(__file__).resolve().parents[4]
RELANCES = RACINE / 'frontend' / 'src' / 'features' / 'crm' / 'relances'
TABLE = json.loads(
    (RELANCES / 'parcours_suivi.json').read_text(encoding='utf-8'))
PHRASES = json.loads(
    (RELANCES / 'suite_phrases.json').read_text(encoding='utf-8'))['effets']

_CANAUX_ECRITS = ('whatsapp', 'email')
_ISSUES = {cle for cle, _ in LeadActivity.OUTCOMES if cle}


def _cle_de_la_reponse(reponse):
    """La clé serveur d'une réponse de la table : sa ``reponse`` si elle en a
    une, sinon son issue (``''`` → ``sans_issue``) ; ``None`` pour un geste
    sans envoi (« la date est calée », « reportée à une autre date »)."""
    modele = dict(TABLE['modeles'][reponse['modele']])
    modele.update({k: v for k, v in reponse.items() if k != 'modele'})
    if modele.get('reponse'):
        return modele['reponse']
    if 'outcome' in modele:
        return modele['outcome'] or st.CLE_SANS_ISSUE
    return None


def _cles_de_la_table(etape_table, canal):
    cles = []
    reponses = list(etape_table['reponses'])
    if canal not in _CANAUX_ECRITS:
        # Une entrée de `reponses_appel` est un identifiant de modèle ou un
        # objet `{modele, effet, suite…}` (l'étape générique décrit les siennes).
        reponses += [m if isinstance(m, dict) else {'modele': m}
                     for m in etape_table.get('reponses_appel', ())]
    for reponse in reponses:
        cle = _cle_de_la_reponse(reponse)
        if cle is not None and cle not in cles:
            cles.append(cle)
    if not etape_table.get('tache'):
        cles.append(st.CLE_SAUTER)
    return cles


def _ordres(cadence):
    return sorted(e['ordre'] for e in CADENCES_DEFAUT.get(cadence, []))


def _stage(cadence, devis):
    if cadence == 'reveil':
        return stages.COLD
    return stages.QUOTE_SENT if devis else stages.CONTACTED


def _etape(cadence, ordre, canal, libelle, cle='', devis=False):
    etape = RelanceEtape(cadence=cadence, ordre=ordre, canal=canal,
                         libelle=libelle, cle=cle,
                         statut=RelanceEtape.Statut.A_FAIRE,
                         devis_id=903 if devis else None)
    etape.lead = Lead(nom='témoin', stage=_stage(cadence, devis))
    return etape


def _representants(etape_table):
    """Chaque forme réelle sous laquelle une étape de ce type existe."""
    reconnaissance = etape_table['reconnaissance']
    if 'cles' in reconnaissance:
        for cle in reconnaissance['cles']:
            if cle not in CADENCE_DE_LA_CLE:
                # Étape du MOTEUR hors gabarit (``pieces_recues``) : elle n'existe
                # que posée DEPUIS sa clé, jamais sous un libellé par défaut.
                yield _etape('generique', 1, 'whatsapp', 'Libellé renommé',
                             cle=cle)
                continue
            gabarit = CADENCE_DE_LA_CLE[cle]
            defaut = barreau_par_defaut(gabarit, cle)
            visite = gabarit == Cadence.VISITE
            cadence = 'apres_devis' if visite else 'generique'
            ordre = cadence_reperes.VISITE_ORDRE_FILET if visite else 1
            canal = cadence_reperes._canal_configure(defaut)
            # Posée DEPUIS la clé, sous un libellé RENOMMÉ par la société…
            yield _etape(cadence, ordre, canal, 'Libellé renommé', cle=cle,
                         devis=visite)
            # … posée AVANT la clé, sous son libellé par défaut…
            yield _etape(cadence, ordre, canal, defaut['libelle'],
                         devis=visite)
            # … et sous chaque libellé historique que la table reconnaît.
            for libelle in reconnaissance.get('libelles', ()):
                yield _etape(cadence, ordre, canal, libelle, devis=visite)
        return
    if 'libelles' in reconnaissance:
        for libelle in reconnaissance['libelles']:
            yield _etape('generique', 1, 'appel', libelle, devis=True)
        return
    for cadence in reconnaissance['cadences']:
        canaux = reconnaissance.get('canaux') or ('appel', 'whatsapp')
        ordres = _ordres(cadence) or [1]
        for canal in canaux:
            # Une touche du milieu et la DERNIÈRE de la cadence.
            for ordre in sorted({ordres[0], ordres[-1]}):
                yield _etape(cadence, ordre, canal, 'Touche',
                             devis=cadence == 'apres_devis')


def _tous():
    for etape_table in TABLE['etapes']:
        for etape in _representants(etape_table):
            yield etape_table, etape


class TableEtMoteurTests(SimpleTestCase):

    def test_le_moteur_connait_chaque_type_de_la_table(self):
        ids = {e['id'] for e in TABLE['etapes']}
        self.assertEqual(set(st.REPONSES_PAR_TYPE), ids)
        self.assertEqual(
            set(st.TYPES_TACHE),
            {e['id'] for e in TABLE['etapes'] if e.get('tache')})

    def test_chaque_type_de_la_table_est_reconnu(self):
        for etape_table, etape in _tous():
            with self.subTest(type=etape_table['id'], cadence=etape.cadence,
                              canal=etape.canal, libelle=etape.libelle,
                              cle=etape.cle):
                self.assertEqual(st.type_etape(etape), etape_table['id'])

    def test_les_cles_servies_sont_celles_de_la_table(self):
        for etape_table, etape in _tous():
            with self.subTest(type=etape_table['id'], cadence=etape.cadence,
                              canal=etape.canal, ordre=etape.ordre):
                self.assertEqual(st.cles_de_reponse(etape),
                                 _cles_de_la_table(etape_table, etape.canal))

    def test_chaque_cle_a_une_promesse_et_chaque_code_sa_phrase(self):
        for etape_table, etape in _tous():
            promesses = st.promesses_touche(
                etape, ordres=frozenset(_ordres(etape.cadence)),
                est_actif=lambda cle: True)
            self.assertEqual(list(promesses), st.cles_de_reponse(etape))
            for cle, codes in promesses.items():
                with self.subTest(type=etape_table['id'], ordre=etape.ordre,
                                  canal=etape.canal, reponse=cle):
                    self.assertTrue(codes, 'réponse sans suite annoncée')
                    self.assertTrue(set(codes) <= set(PHRASES),
                                    f'code sans phrase : {codes}')

    def test_le_serveur_accepte_chaque_reponse_qu_il_sert(self):
        for etape_table, etape in _tous():
            for cle in st.cles_de_reponse(etape):
                with self.subTest(type=etape_table['id'], canal=etape.canal,
                                  reponse=cle):
                    if cle in cadence_reponses.REPONSES_TOUCHE:
                        self.assertIsNone(
                            cadence_reponses.refus_reponse_touche(etape, cle))
                    elif cle not in (st.CLE_SANS_ISSUE, st.CLE_SAUTER):
                        self.assertIn(cle, _ISSUES)

    def test_une_cadence_passee_en_chaine_reste_toleree(self):
        for cadence in ('contact', 'apres_devis', 'reveil', 'generique',
                        'deuxieme_affaire'):
            with self.subTest(cadence=cadence):
                self.assertEqual(
                    st.cles_de_reponse(cadence),
                    st.cles_de_reponse(RelanceEtape(
                        cadence=cadence, canal=RelanceEtape.Canal.APPEL)))


_SPEC_TEST = {'libelle': 'Réponse témoin', 'outcome': 'joint',
              'note': 'Réponse témoin', 'cadences': None, 'message': None}


class RestrictionsParCleEtParCanalTests(SimpleTestCase):
    """``refus_reponse_touche`` applique les deux bornes optionnelles de
    ``REPONSES_TOUCHE`` et son message NOMME la réponse (règle fondateur du
    08/09/2026 : jamais un refus générique)."""

    def test_une_reponse_bornee_a_une_cle_d_etape(self):
        spec = dict(_SPEC_TEST, cles=('decider_suite',))
        with mock.patch.dict(cadence_reponses.REPONSES_TOUCHE, {'temoin': spec}):
            decider = _etape('generique', 1, 'appel', '', cle='decider_suite')
            self.assertIsNone(cadence_reponses.refus_reponse_touche(decider, 'temoin'))
            devis = _etape('generique', 1, 'appel', '', cle='devis')
            refus = cadence_reponses.refus_reponse_touche(devis, 'temoin')
        self.assertIn('« Réponse témoin »', refus)
        self.assertIn('Décider la suite', refus)

    def test_une_reponse_bornee_a_des_canaux(self):
        spec = dict(_SPEC_TEST, canaux=('whatsapp', 'email'))
        with mock.patch.dict(cadence_reponses.REPONSES_TOUCHE, {'temoin': spec}):
            message = _etape('contact', 1, 'whatsapp', 'Touche')
            self.assertIsNone(cadence_reponses.refus_reponse_touche(message, 'temoin'))
            appel = _etape('contact', 2, 'appel', 'Touche')
            refus = cadence_reponses.refus_reponse_touche(appel, 'temoin')
        self.assertIn('« Réponse témoin »', refus)
        self.assertIn('WhatsApp', refus)


# ── L5S-002 — la table « requête → réponse HTTP → effets » ──────────────────

GEL = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
_A_FAIRE = RelanceEtape.Statut.A_FAIRE
_MESSAGES = {
    'deja': MESSAGE_ETAPE_DEJA_TRAITEE,
    'tache': MESSAGE_TACHE_NON_SAUTABLE,
    'decider': MESSAGE_REFUS_SUR_DECIDER_SUITE,
    'issue': MESSAGE_ISSUE_APPEL_OBLIGATOIRE,
}
#: Rappel à venir (lundi 28/09 à 11 h, dans la fenêtre d'appel) et passé.
_RAPPEL = {'rappel_le': '2026-09-28', 'rappel_heure': '11:00'}
_PASSE = {'rappel_le': '2026-09-22'}
_seq = itertools.count(1)


def L(nom, etape, corps, code=200, erreur=None, **attendu):
    """Une ligne de la table. ``etape`` décrit la touche visée (voir
    ``_touche``), ``corps`` la requête (``action='sauter'`` change de route)."""
    ligne = {'nom': nom, 'etape': etape, 'corps': corps, 'code': code,
             'erreur': erreur, 'fermees': [], 'deplacees': [], 'nees': [],
             'activites': []}
    ligne.update(attendu)
    return ligne


class _Effets(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.company = Company.objects.create(
            nom=f'Suivi table {n}', slug=f'suivi-table-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        for cadence in CADENCES_DEFAUT:
            CadenceRelanceEtape.cadence_pour(self.company, cadence)
        MotifPerte.objects.get_or_create(
            company=self.company, nom='Motif essai')
        MotifPerte.objects.get_or_create(
            company=self.company, nom='Junk essai', est_junk=True)
        self.acteur = User.objects.create_user(
            username=f'suivi-table-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self.rang = itertools.count(1)

    def _ordre(self, cadence, ordre):
        ordres = sorted(e['ordre'] for e in CADENCES_DEFAUT[cadence])
        if ordre == 'premier':
            return ordres[0]
        if ordre == 'dernier':
            return ordres[-1]
        if ordre == 'decision':
            return min(ordres_appel_decision(self.company.pk))
        return ordre

    def _poser(self, lead, cadence='contact', ordre='premier', canal=None,
               cle='', statut=_A_FAIRE, jours=0):
        if cle:
            gabarit = barreau_par_defaut(CADENCE_DE_LA_CLE[cle], cle)
            ordre = 1
        else:
            ordre = self._ordre(cadence, ordre)
            gabarit = next(e for e in CADENCES_DEFAUT.get(cadence, [])
                           if e['ordre'] == ordre) if cadence != 'generique' \
                else {'canal': 'appel', 'libelle': 'Touche essai'}
        due = GEL + datetime.timedelta(days=jours)
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence=cadence, ordre=ordre,
            canal=canal or gabarit['canal'], libelle=gabarit['libelle'],
            cle=cle, statut=statut, due_at=due, due_date=due.date(),
            cadence_depart=GEL)

    def _touche(self, spec):
        """Le lead et la touche visée d'une ligne."""
        spec = dict(spec)
        champs = spec.pop('lead', {})
        autres = spec.pop('autres', [])
        message_ouvert = spec.pop('message_ouvert', False)
        n = next(self.rang)
        cadence = spec.get('cadence', 'contact')
        champs.setdefault('stage', _stage(cadence, cadence == 'apres_devis'))
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai suivi {n:03d}',
            owner=self.acteur, telephone=f'+2126000{n:05d}', **champs)
        etape = self._poser(lead, **spec)
        for autre in autres:
            self._poser(lead, **autre)
        if message_ouvert:
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.acteur,
                kind=LeadActivity.Kind.WHATSAPP,
                body=prefixe_activite_message_ouvert(etape) + ' essai')
        return lead, etape

    def _photo(self, lead):
        return {e.pk: (e.statut, e.due_at)
                for e in lead.relance_etapes.all()}

    def _effets(self, lead, etape, avant, derniere_activite):
        """Étapes fermées / déplacées / nées et activités écrites."""
        fermees, deplacees, nees = [], [], []
        for e in lead.relance_etapes.order_by('pk'):
            alias = 'visee' if e.pk == etape.pk else f'autre {e.ordre}'
            due = e.due_at.astimezone(horaires.CASABLANCA).strftime('%d/%m %H:%M')
            if e.pk not in avant:
                nees.append((cle_de(e), e.cadence, e.canal, due, e.statut))
                continue
            statut, due_avant = avant[e.pk]
            if e.statut != statut:
                fermees.append((alias, e.statut, e.outcome))
            if e.due_at != due_avant:
                deplacees.append((alias, due))
        activites = [
            (a.kind, a.outcome, a.field or '', 'acteur' if a.user_id else 'sys')
            for a in lead.activites.filter(pk__gt=derniere_activite
                                           ).order_by('pk')]
        return {'fermees': fermees, 'deplacees': deplacees, 'nees': nees,
                'activites': activites}

    def _jouer(self, ligne):
        lead, etape = self._touche(ligne['etape'])
        corps, action = ligne['corps'], 'fait'
        if isinstance(corps, dict):
            corps = dict(corps)
            action = corps.pop('action', action)
        avant = self._photo(lead)
        derniere = lead.activites.order_by('-pk').values_list(
            'pk', flat=True).first() or 0
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/{action}/',
            corps, format='json')
        return lead, etape, resp, self._effets(lead, etape, avant, derniere)

    def _erreur(self, resp):
        if resp.status_code < 400:
            return None
        if 'erreurs' in resp.data:
            return ','.join(f'erreurs.{k}' for k in resp.data['erreurs'])
        return ','.join(resp.data)

    def _verifier(self, table):
        for ligne in table:
            with self.subTest(ligne=ligne['nom']):
                lead, etape, resp, effets = self._jouer(ligne)
                self.assertEqual(resp.status_code, ligne['code'], resp.data)
                self.assertEqual(self._erreur(resp), ligne['erreur'], resp.data)
                attendu = {k: ligne[k] for k in effets}
                self.assertEqual(effets, attendu)
                self._verifier_details(ligne, lead, etape, resp)

    def _verifier_details(self, ligne, lead, etape, resp):
        if 'message' in ligne:
            [texte] = resp.data['erreurs'].values()
            self.assertEqual(texte, _MESSAGES[ligne['message']])
        etape.refresh_from_db()
        lead.refresh_from_db()
        for champ, valeur in ligne.get('lead', {}).items():
            self.assertEqual(getattr(lead, champ), valeur, champ)
        if 'note' in ligne:
            self.assertEqual(etape.note, ligne['note'])
        if 'corps_activite' in ligne:
            self.assertTrue(lead.activites.filter(
                body__contains=ligne['corps_activite']).exists())


# Les touches visées par la table (défaut : contact, premier barreau).
_MSG = {}                                             # message WhatsApp
_APPEL = {'ordre': 2}                                 # appel de contact
_SUIVI = {'cadence': 'apres_devis', 'ordre': 2}       # appel de suivi
_SUIVI_MSG = {'cadence': 'apres_devis'}
_DECISION = {'cadence': 'apres_devis', 'ordre': 'decision'}
_DEVIS = {'cadence': 'generique', 'cle': 'devis'}
_DECIDER = {'cadence': 'generique', 'cle': 'decider_suite'}
_MODIFIE = {'cadence': 'apres_devis', 'cle': 'devis_modifie'}
_PLANIFIER = {'cadence': 'apres_devis', 'cle': 'planifier'}
_CRENEAU = {'cadence': 'generique', 'cle': 'message_creneau'}
_DEBRIEF = {'cadence': 'apres_devis', 'cle': 'debrief'}


# Les effets attendus, en raccourci.
def _close(outcome='', statut='fait'):
    return [('visee', statut, outcome)]


def _nee(cadence, canal, due, cle=''):
    return [(cle, cadence, canal, due, 'a_faire')]


def _touche_faite(kind='appel', outcome='', field=''):
    """La ligne d'historique du geste, signée de l'acteur."""
    return (kind, outcome, field, 'acteur')


def _modif(champ):
    return ('modification', '', champ, 'acteur')


_SYS = ('note', '', '', 'sys')                        # note du système
_NOTE_RAPPEL = ('note', '', 'rappel_pose', 'acteur')
_J2 = _nee('contact', 'appel', '23/09 12:27')         # barreau suivant
_A_LA_DATE = _nee('contact', 'appel', '28/09 11:00')
_DEPLACEE = [('visee', '28/09 11:00')]
_DEVIS_A_FAIRE = _nee('generique', 'appel', '24/09 10:00', 'infos_devis')
_SUIVI_J = _nee('apres_devis', 'appel', '21/10 18:00')
_CONVENU = _nee('generique', 'appel', '28/09 11:00', 'rappel_convenu')


def _faite(spec):
    return dict(spec, statut=RelanceEtape.Statut.FAIT)


# L5S-219 : tous les refus répondent sous ``erreurs.<champ>``.
_REFUS_MARQUER = [
    L('déjà traitée', _faite(_APPEL), {'outcome': 'joint'}, 409,
      'erreurs.etape', message='deja'),
    L('sauter une tâche', _DEVIS, {'action': 'sauter'}, 409, 'erreurs.etape',
      message='tache'),
    L('issue inconnue', _APPEL, {'outcome': 'zzz'}, 400,
      'erreurs.outcome'),
    L('refus sur « Décider la suite »', _DECIDER, {'outcome': 'refuse'}, 409,
      'erreurs.outcome', message='decider'),
    L('motif de refus sans « refus »', _APPEL,
      {'outcome': 'joint', 'motif_refus': 'Motif essai'}, 400,
      'erreurs.motif_refus'),
    L('motif de refus hors liste', _APPEL,
      {'outcome': 'refuse', 'motif_refus': 'Inconnu'}, 400,
      'erreurs.motif_refus'),
    L('junk sans « non joint »', _APPEL,
      {'outcome': 'joint', 'perdu_junk': 'Junk essai'}, 400,
      'erreurs.perdu_junk'),
    L('junk sur « Sauter »', _APPEL,
      {'action': 'sauter', 'outcome': 'non_joint', 'perdu_junk': 'Junk essai'},
      400, 'erreurs.perdu_junk'),
    L('motif non junk', _APPEL,
      {'outcome': 'non_joint', 'perdu_junk': 'Motif essai'}, 400,
      'erreurs.perdu_junk'),
    L('appel fait sans issue', _APPEL, {}, 409, 'erreurs.outcome',
      message='issue'),
    L('rappel illisible', _APPEL, {'outcome': 'rappel', 'rappel_le': 'x'}, 400,
      'erreurs.rappel_le'),
    L('rappel passé', _APPEL, dict(_PASSE, outcome='rappel'), 400,
      'erreurs.rappel_le'),
    L('frein principal manquant', _DECISION, {'outcome': 'joint'}, 409,
      'erreurs.frein_principal'),
    L('frein principal inconnu', _DECISION,
      {'outcome': 'joint', 'frein_principal': 'zzz'}, 409,
      'erreurs.frein_principal'),
]

# Deux refus applicables à la fois : le PREMIER de la vue répond. Une ligne
# par couple de contrôles voisins (l'ordre des contrôles est figé).
_PRIORITES_MARQUER = [
    L('déjà traitée > tâche', _faite(_DEVIS), {'action': 'sauter'}, 409,
      'erreurs.etape', message='deja'),
    L('tâche > issue inconnue', _DEVIS,
      {'action': 'sauter', 'outcome': 'zzz'}, 409, 'erreurs.etape',
      message='tache'),
    L('issue inconnue > motif de refus', _APPEL,
      {'outcome': 'zzz', 'motif_refus': 'Motif essai'}, 400,
      'erreurs.outcome'),
    L('décider la suite > motif de refus', _DECIDER,
      {'outcome': 'refuse', 'motif_refus': 'Inconnu'}, 409,
      'erreurs.outcome', message='decider'),
    L('motif de refus > junk', _APPEL,
      {'outcome': 'joint', 'motif_refus': 'Motif essai',
       'perdu_junk': 'Junk essai'}, 400, 'erreurs.motif_refus'),
    L('junk > issue obligatoire', _APPEL, {'perdu_junk': 'Junk essai'}, 400,
      'erreurs.perdu_junk'),
    L('issue obligatoire > rappel', _APPEL, {'rappel_le': 'x'}, 409,
      'erreurs.outcome', message='issue'),
    L('rappel > frein principal', _DECISION,
      {'outcome': 'joint', 'rappel_le': 'x'}, 400,
      'erreurs.rappel_le'),
]

_EFFETS_MARQUER = [
    L('pas de réponse : barreau suivant', _APPEL, {'outcome': 'non_joint'},
      fermees=_close('non_joint'), nees=_J2,
      activites=[_touche_faite(outcome='non_joint')]),
    L('saut humain', _APPEL, {'action': 'sauter'},
      fermees=_close(statut='sautee'), nees=_J2,
      activites=[_touche_faite('note')]),
    L('joint : filet devis', _APPEL, {'outcome': 'joint'},
      fermees=_close('joint'), nees=_DEVIS_A_FAIRE,
      activites=[_touche_faite(outcome='joint'), _SYS]),
    L('refus avec motif', _APPEL,
      {'outcome': 'refuse', 'motif_refus': 'motif essai'},
      corps_activite='Motif essai', fermees=_close('refuse'),
      nees=_nee('generique', 'appel', '24/09 10:00', 'decider_suite'),
      activites=[_touche_faite(outcome='refuse'), _SYS]),
    L('canal déclaré « appel »', _MSG,
      {'outcome': 'joint', 'canal_reel': 'appel'},
      fermees=_close('joint'), nees=_DEVIS_A_FAIRE,
      activites=[_touche_faite(outcome='joint'), _SYS]),
    L('message fait sans issue', _MSG, {}, fermees=_close(),
      nees=_nee('contact', 'appel', '23/09 10:03'),
      activites=[_touche_faite('whatsapp')]),
    L('filet generique sans issue', {'cadence': 'generique', 'ordre': 1}, {},
      fermees=_close(), nees=_nee('generique', 'whatsapp', '28/09 10:00'),
      activites=[_touche_faite()]),
    L('devis modifié sans issue', _MODIFIE, {}, fermees=_close(),
      nees=_nee('apres_devis', 'whatsapp', '24/09 09:30'),
      activites=[_touche_faite(), _SYS]),
    L('appel traité par message', dict(_APPEL, message_ouvert=True), {},
      fermees=_close(), nees=_J2, activites=[_touche_faite()]),
    L('frein principal posé', _DECISION,
      {'outcome': 'joint', 'frein_principal': 'prix'},
      lead={'frein_principal': 'prix'}, fermees=_close('joint'),
      nees=_SUIVI_J,
      activites=[_modif('frein_principal'), _touche_faite(outcome='joint'),
                 _modif('stage')]),
    L('frein déjà connu', dict(_DECISION, lead={'frein_principal': 'prix'}),
      {'outcome': 'joint'}, fermees=_close('joint'), nees=_SUIVI_J,
      activites=[_touche_faite(outcome='joint'), _modif('stage')]),
    L('frein ignoré ailleurs', _APPEL,
      {'outcome': 'joint', 'frein_principal': 'zzz'},
      lead={'frein_principal': None}, fermees=_close('joint'),
      nees=_DEVIS_A_FAIRE,
      activites=[_touche_faite(outcome='joint'), _SYS]),
    L('planifier sans réponse', _PLANIFIER, {'outcome': 'non_joint'},
      fermees=_close('non_joint'),
      nees=_nee('apres_devis', 'appel', '24/09 09:00', 'planifier'),
      activites=[_touche_faite(outcome='non_joint'), _SYS]),
    L('planifier sans réponse, date', _PLANIFIER,
      dict(_RAPPEL, outcome='non_joint'), fermees=_close('non_joint'),
      nees=_nee('apres_devis', 'appel', '28/09 11:00', 'planifier'),
      activites=[_touche_faite(outcome='non_joint'), _SYS, _NOTE_RAPPEL]),
    L('créneau convenu', _CRENEAU, dict(_RAPPEL, outcome='rappel'),
      fermees=_close('rappel'), nees=_CONVENU,
      activites=[_touche_faite('whatsapp', 'rappel', 'rappel_pose'), _SYS]),
    L('dernier réveil', {'cadence': 'reveil', 'ordre': 'dernier'},
      dict(_RAPPEL, outcome='rappel'), fermees=_close('rappel'),
      nees=_CONVENU,
      activites=[_touche_faite('whatsapp', 'rappel', 'rappel_pose'),
                 _modif('stage'), _SYS]),
    L('dernière touche de contact', {'ordre': 'dernier'},
      dict(_RAPPEL, outcome='rappel'), fermees=_close('rappel'),
      nees=_CONVENU,
      activites=[_touche_faite('whatsapp', 'rappel', 'rappel_pose'), _SYS]),
    L('dernière touche deuxième affaire',
      {'cadence': 'deuxieme_affaire', 'ordre': 'dernier'},
      dict(_RAPPEL, outcome='rappel'), fermees=_close('rappel'),
      nees=_CONVENU,
      activites=[_touche_faite('appel', 'rappel', 'rappel_pose'), _SYS]),
    L('dernière touche du suivi',
      {'cadence': 'apres_devis', 'ordre': 'dernier'},
      dict(_RAPPEL, outcome='rappel'), fermees=_close('rappel'),
      nees=_CONVENU,
      activites=[_touche_faite('appel', 'rappel', 'rappel_pose'), _SYS]),
    L('filet : l’étape est déplacée', _DEVIS,
      dict(_RAPPEL, outcome='rappel', note='Essai note'), note='Essai note',
      deplacees=_DEPLACEE, activites=[_NOTE_RAPPEL]),
    L('visite : l’étape est déplacée', _DEBRIEF,
      dict(_RAPPEL, outcome='rappel'), deplacees=_DEPLACEE,
      activites=[_NOTE_RAPPEL]),
    L('rappel ordinaire : la suivante à la date', _APPEL,
      dict(_RAPPEL, outcome='rappel'), fermees=_close('rappel'),
      nees=_A_LA_DATE,
      activites=[_touche_faite(outcome='rappel'), _NOTE_RAPPEL]),
    L('pas de réponse avec date', _APPEL, dict(_RAPPEL, outcome='non_joint'),
      fermees=_close('non_joint'), nees=_A_LA_DATE,
      activites=[_touche_faite(outcome='non_joint'), _NOTE_RAPPEL]),
    L('perdu junk', _APPEL,
      {'outcome': 'non_joint', 'perdu_junk': 'junk essai'},
      lead={'perdu': True, 'motif_perte': 'Junk essai'},
      fermees=_close('non_joint'),
      activites=[_touche_faite(outcome='non_joint'), _modif('perdu'),
                 _modif('motif_perte')]),
]


def _R(nom, etape, reponse, code=200, erreur=None, corps=None, **attendu):
    return L(nom, etape, dict(corps or {}, reponse=reponse), code, erreur,
             **attendu)


_REFUS_REPONDRE = [
    _R('déjà traitée', _faite(_APPEL), 'ne_plus_contacter', 409,
       'erreurs.etape', message='deja'),
    _R('réponse inconnue', _APPEL, 'zzz', 400, 'erreurs.reponse'),
    _R('réponse sans valeur ici', _DECIDER, 'question_prix', 409,
       'erreurs.reponse'),
    _R('motif de perte absent', _DECIDER, 'perdu', 409,
       'erreurs.motif_perte'),
    _R('motif de perte hors liste', _DECIDER, 'perdu', 409,
       'erreurs.motif_perte', {'motif_perte': 'Inconnu'}),
    _R('date convenue absente', _APPEL, 'plus_tard', 409, 'erreurs.rappel_le'),
    _R('raison d’attente absente', _APPEL, 'attente_accord', 409,
       'erreurs.raison_attente', _RAPPEL),
    _R('raison d’attente inconnue', _APPEL, 'attente_accord', 400,
       'erreurs.raison_attente', dict(_RAPPEL, raison_attente='zzz')),
    _R('date illisible', _APPEL, 'plus_tard', 400, 'erreurs.rappel_le',
       {'rappel_le': 'x'}),
    _R('date passée', _APPEL, 'plus_tard', 400, 'erreurs.rappel_le', _PASSE),
]

_PRIORITES_REPONDRE = [
    _R('déjà traitée > réponse inconnue', _faite(_APPEL), 'zzz', 409,
       'erreurs.etape', message='deja'),
    _R('réponse refusée > motif de perte', _APPEL, 'perdu', 409,
       'erreurs.reponse'),
    _R('motif de perte > date illisible', _DECIDER, 'perdu', 409,
       'erreurs.motif_perte', {'rappel_le': 'x'}),
    _R('date absente > raison', _APPEL, 'attente_accord', 409,
       'erreurs.rappel_le'),
    _R('raison > date illisible', _APPEL, 'attente_accord', 409,
       'erreurs.raison_attente', {'rappel_le': 'x'}),
]

_EFFETS_REPONDRE = [
    _R('ne plus contacter', _APPEL, 'ne_plus_contacter',
       lead={'ne_plus_contacter': True}, fermees=_close('refuse'),
       activites=[_modif('ne_plus_contacter'),
                  _touche_faite(outcome='refuse')]),
    _R('plus tard', _APPEL, 'plus_tard', corps=_RAPPEL,
       deplacees=_DEPLACEE,
       activites=[_touche_faite(outcome='rappel'), _modif('parc_raison')]),
    _R('attente d’un accord', _APPEL, 'attente_accord',
       corps=dict(_RAPPEL, raison_attente='financement'),
       deplacees=_DEPLACEE,
       activites=[_modif('tags'), _touche_faite(outcome='rappel')]),
    _R('question de prix', _SUIVI, 'question_prix',
       fermees=_close('rappel'),
       nees=_nee('generique', 'appel', '24/09 10:00'),
       activites=[_touche_faite(outcome='rappel'), _SYS]),
    _R('devis modifié', _SUIVI, 'devis_modifie', fermees=_close('rappel'),
       nees=_nee('apres_devis', 'appel', '24/09 09:00', 'devis_modifie'),
       activites=[_touche_faite(outcome='rappel')]),
    _R('décision en famille', _SUIVI, 'decision_famille',
       fermees=_close('rappel'),
       nees=_nee('apres_devis', 'whatsapp', '27/09 16:00'),
       activites=[_modif('tags'), _touche_faite(outcome='rappel')]),
    _R('décision du propriétaire', _SUIVI, 'decision_proprietaire',
       fermees=_close('rappel'),
       nees=_nee('apres_devis', 'whatsapp', '27/09 16:00'),
       activites=[_modif('tags'), _touche_faite(outcome='rappel')]),
    _R('perdu', _DECIDER, 'perdu', corps={'motif_perte': 'motif essai'},
       lead={'perdu': True, 'motif_perte': 'Motif essai'},
       fermees=_close('refuse'),
       activites=[_modif('perdu'), _modif('motif_perte'),
                  _touche_faite(outcome='refuse')]),
    _R('visite abandonnée', _DEBRIEF, 'visite_abandonnee',
       fermees=_close('joint'), nees=_DEVIS_A_FAIRE,
       activites=[_touche_faite(outcome='joint'), _modif('stage'), _SYS,
                  _SYS]),
    _R('joint au téléphone', _MSG, 'joint_telephone',
       fermees=_close('joint'), nees=_DEVIS_A_FAIRE,
       activites=[_touche_faite(outcome='joint'), _SYS]),
]

# ``fait`` avant et après les deux branches ci-dessus. Constat : le refus
# « Objet JSON attendu » (clé ``corps``) de la vue n'est jamais atteint, le
# contrôle commun des corps répond avant lui, sous ``detail``.
_ACTION_FAIT = [
    L('texte attendu (note nulle)', _APPEL, {'note': None}, 400,
      'erreurs.note'),
    L('corps qui n’est pas un objet', _APPEL, ['essai'], 400, 'detail,error'),
    L('corps vide sur un appel', _APPEL, {}, 409, 'erreurs.outcome',
      message='issue'),
    L('langue inconnue', _APPEL, {'outcome': 'joint', 'langue': 'zz'}, 400,
      'erreurs.langue'),
    L('langue posée après le geste', _APPEL,
      {'outcome': 'non_joint', 'langue': 'darija'},
      lead={'langue_preferee': 'darija'}, fermees=_close('non_joint'),
      nees=_J2,
      activites=[_touche_faite(outcome='non_joint'),
                 _modif('langue_preferee')]),
    L('langue non posée sur un refus', _APPEL, {'langue': 'darija'}, 409,
      'erreurs.outcome', message='issue', lead={'langue_preferee': None}),
]


class TableDesEffetsTests(_Effets):

    def test_les_refus_de_marquer(self):
        self._verifier(_REFUS_MARQUER)

    def test_l_ordre_des_refus_de_marquer(self):
        self._verifier(_PRIORITES_MARQUER)

    def test_les_effets_de_marquer(self):
        self._verifier(_EFFETS_MARQUER)

    def test_les_refus_de_repondre(self):
        self._verifier(_REFUS_REPONDRE)

    def test_l_ordre_des_refus_de_repondre(self):
        self._verifier(_PRIORITES_REPONDRE)

    def test_les_effets_de_repondre(self):
        self._verifier(_EFFETS_REPONDRE)

    def test_l_action_fait_autour_des_deux_branches(self):
        self._verifier(_ACTION_FAIT)

    def test_chaque_reponse_du_serveur_a_sa_ligne(self):
        self.assertEqual({ligne['corps']['reponse']
                          for ligne in _EFFETS_REPONDRE},
                         set(cadence_reponses.REPONSES_TOUCHE))


# ── L5S-077 — les quatre réponses du client, sur chaque type d'étape ───────

_QUATRE = {
    'intéressé': {'outcome': 'joint'},
    'à rappeler': dict(outcome='rappel', **_RAPPEL),
    'question de prix': {'reponse': 'question_prix'},
    'ne veut plus': {'outcome': 'refuse'},
}
_TYPES_OU_LE_CLIENT_REPOND = {
    'contact_appel': _APPEL,
    'contact_message': {'ordre': 1},
    'suivi_appel': _SUIVI,
    'suivi_message': {'cadence': 'apres_devis', 'ordre': 1},
    'reveil_appel': {'cadence': 'reveil', 'ordre': 1},
    'reveil_message': {'cadence': 'reveil', 'ordre': 2},
    'generique': {'cadence': 'generique', 'ordre': 1},
    **{cle: {'cadence': 'generique', 'cle': cle} for cle in (
        'appel_apres_reponse', 'message_creneau', 'dernier_appel',
        'rappel_convenu')},
    # Clés du moteur hors gabarit : posées par leur clé.
    'pieces_recues': {'cadence': 'generique', 'ordre': 1,
                      'canal': 'whatsapp'},
    'infos_devis': {'cadence': 'generique', 'ordre': 1},
    'confirmation': {'cadence': 'apres_devis', 'cle': 'confirmation'},
    'debrief': {'cadence': 'apres_devis', 'cle': 'debrief'},
}


class QuatreReponsesPartoutTests(_Effets):

    def test_reponse_x_type_d_etape(self):
        self.assertEqual(set(_TYPES_OU_LE_CLIENT_REPOND),
                         set(st.REPONSES_PAR_TYPE) - st.TYPES_TACHE)
        for type_id, spec in _TYPES_OU_LE_CLIENT_REPOND.items():
            for nom, corps in _QUATRE.items():
                with self.subTest(type=type_id, reponse=nom):
                    lead, etape = self._touche(spec)
                    if type_id in ('infos_devis', 'pieces_recues'):
                        etape.cle = type_id
                        etape.save(update_fields=['cle'])
                    self.assertEqual(st.type_etape(etape), type_id)
                    cle = corps.get('reponse') or corps['outcome']
                    # « Fait — passer à la suite » tient lieu d'« intéressé »
                    # sur une étape générique.
                    if (type_id, cle) != ('generique', 'joint'):
                        self.assertIn(cle, st.REPONSES_PAR_TYPE[type_id])
                    resp = self.api.post(
                        f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
                        corps, format='json')
                    self.assertEqual(resp.status_code, 200, resp.data)
                    lead.refresh_from_db()
                    ouvertes = lead.relance_etapes.filter(statut=_A_FAIRE)
                    self.assertTrue(ouvertes.exists()
                                    or lead.stage == stages.COLD)
                    encore = {e.cadence for e in ouvertes
                              if st.nature_touche(e) == st.NATURE_BARREAU}
                    etait = ({etape.cadence} if st.nature_touche(etape)
                             == st.NATURE_BARREAU else set())
                    self.assertEqual(
                        {a['cle'] for a in resp.data['relances_arretees']},
                        etait - encore)
                    self.assertTrue(all(
                        a['nom'] for a in resp.data['relances_arretees']))
                    if nom in ('question de prix', 'ne veut plus'):
                        self.assertFalse(encore)

    def _fiche_a_plusieurs_etapes(self, spec):
        """L'étape répondue, et un suivi de proposition ouvert dans deux jours."""
        lead, etape = self._touche(dict(
            spec, lead={'stage': stages.QUOTE_SENT}, autres=[
                {'cadence': 'apres_devis', 'ordre': 2, 'jours': -1,
                 'statut': RelanceEtape.Statut.FAIT},
                {'cadence': 'apres_devis', 'ordre': 7, 'jours': 2}]))
        # Posées la veille : l'horloge gelée les ferait croire nées du geste.
        lead.relance_etapes.update(
            created_at=GEL - datetime.timedelta(days=1))
        return lead, etape, lead.relance_etapes.get(
            cadence='apres_devis', ordre=7)

    def _poster(self, etape, corps, action='fait'):
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/{action}/',
            corps, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp

    def test_la_question_de_prix_met_en_pause_le_suivi_ouvert_a_cote(self):
        """L'historique dit « Aucun message de relance ne part » : vrai depuis
        n'importe quelle étape, puis le suivi reprend À SA PLACE."""
        for type_id, spec in _TYPES_OU_LE_CLIENT_REPOND.items():
            if type_id in ('suivi_appel', 'suivi_message', 'infos_devis',
                           'pieces_recues'):
                continue
            with self.subTest(type=type_id):
                lead, etape, suivi = self._fiche_a_plusieurs_etapes(spec)
                prevu = suivi.due_at
                resp = self._poster(etape, {'reponse': 'question_prix'})
                self.assertIn('apres_devis', {
                    a['cle'] for a in resp.data['relances_arretees']})
                [question] = lead.relance_etapes.filter(statut=_A_FAIRE)
                self.assertEqual(st.type_etape(question), 'question_prix')
                self.assertTrue(lead.activites.filter(
                    body__startswith='Suivi de proposition en pause').exists())
                self._poster(question, {})
                [reprise] = lead.relance_etapes.filter(statut=_A_FAIRE)
                self.assertEqual((reprise.pk, reprise.due_at),
                                 (suivi.pk, prevu))

    def test_annuler_la_question_de_prix_rend_le_suivi(self):
        lead, etape, suivi = self._fiche_a_plusieurs_etapes(
            _TYPES_OU_LE_CLIENT_REPOND['confirmation'])
        self._poster(etape, {'reponse': 'question_prix'})
        self._poster(etape, {}, 'annuler')
        self.assertEqual(
            set(lead.relance_etapes.filter(statut=_A_FAIRE)
                .values_list('pk', flat=True)), {etape.pk, suivi.pk})

    def test_une_pause_plus_longue_que_la_date_prevue_ne_reprend_pas_en_retard(
            self):
        lead, etape, suivi = self._fiche_a_plusieurs_etapes(
            _TYPES_OU_LE_CLIENT_REPOND['rappel_convenu'])
        self._poster(etape, {'reponse': 'question_prix'})
        question = lead.relance_etapes.get(statut=_A_FAIRE)
        RelanceEtape.objects.filter(pk=suivi.pk).update(
            due_at=GEL - datetime.timedelta(days=1),
            due_date=(GEL - datetime.timedelta(days=1)).date())
        self._poster(question, {})
        reprise = lead.relance_etapes.get(statut=_A_FAIRE)
        self.assertEqual(reprise.pk, suivi.pk)
        self.assertGreaterEqual(reprise.due_at, GEL)
        lead.refresh_from_db()
        self.assertEqual(lead.relance_date, reprise.due_date)


# ── L5S-088 — le passage d'étape causé par un geste ───────────────────────

class PassageTests(_Effets):

    def _passage(self, spec, corps, action='fait', etape=None):
        if etape is None:
            _lead, etape = self._touche(spec)
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/{action}/',
            corps, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return etape, resp.data['passage']

    def test_un_geste_qui_deplace_la_fiche_dit_d_ou_vers_ou_et_pourquoi(self):
        issues = dict(LeadActivity.OUTCOMES)
        nouveau = dict(_APPEL, lead={'stage': stages.NEW})
        froid = {'cadence': 'reveil', 'ordre': 1,
                 'lead': {'stage': stages.COLD}}
        propose = dict(_SUIVI, lead={'stage': stages.QUOTE_SENT})
        devis = {'cadence': 'generique', 'cle': 'devis',
                 'lead': {'stage': stages.CONTACTED}}
        for nom, spec, corps, avant, apres, raison in (
                ('joint', nouveau, {'outcome': 'joint'},
                 stages.NEW, stages.CONTACTED, issues['joint']),
                ('question de prix', nouveau, {'reponse': 'question_prix'},
                 stages.NEW, stages.CONTACTED,
                 'Question de prix — veut négocier'),
                ('réveil', froid, {'outcome': 'joint'},
                 stages.COLD, stages.CONTACTED, issues['joint']),
                ('suivi', propose, {'outcome': 'joint'},
                 stages.QUOTE_SENT, stages.FOLLOW_UP, issues['joint']),
                ('devis envoyé', devis, {},
                 stages.CONTACTED, stages.QUOTE_SENT, 'Étape faite')):
            with self.subTest(geste=nom):
                _etape, passage = self._passage(spec, corps)
                self.assertEqual(passage, {
                    'avant': avant, 'apres': apres, 'raison': raison})

    def test_annuler_le_geste_rend_le_passage_inverse(self):
        etape, _ = self._passage(
            dict(_APPEL, lead={'stage': stages.NEW}), {'outcome': 'joint'})
        _etape, passage = self._passage(None, {}, 'annuler', etape=etape)
        self.assertEqual(passage, {
            'avant': stages.CONTACTED, 'apres': stages.NEW,
            'raison': 'Geste annulé'})

    def test_un_geste_qui_ne_deplace_pas_la_fiche_rend_null(self):
        spec = dict(_APPEL, lead={'stage': stages.CONTACTED})
        for action, corps in (('fait', {'outcome': 'non_joint'}),
                              ('sauter', {}),
                              ('reporter', _RAPPEL)):
            with self.subTest(action=action):
                _etape, passage = self._passage(spec, corps, action)
                self.assertIsNone(passage)


# ── L5S-053 — un appel « fait » porte toujours une issue ────────────────────

#: Les appels de filet ou de visite auxquels l'écran n'offre aucune réponse
#: sans issue (jusqu'ici acceptés vides, parce que leur cadence).
_FILETS_A_ISSUE = ('appel_apres_reponse', 'dernier_appel', 'rappel_convenu',
                   'infos_devis', 'planifier', 'confirmation', 'debrief')


class AppelFermeAvecIssueTests(_Effets):
    """Un test par chemin qui ferme (ou ne ferme pas) une étape d'appel."""

    def _appel_de_filet(self, cle):
        if cle in CADENCE_DE_LA_CLE:
            return self._touche(
                {'cadence': 'generique', 'cle': cle, 'canal': 'appel'})
        # Étape du moteur hors gabarit (``infos_devis``) : posée par sa clé.
        lead, etape = self._touche({'cadence': 'generique', 'ordre': 1})
        etape.cle = cle
        etape.save(update_fields=['cle'])
        return lead, etape

    def _post(self, etape, action, corps=None):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/{action}/',
            corps or {}, format='json')

    def _assert_close_avec(self, etape, issue):
        etape.refresh_from_db()
        self.assertEqual((etape.statut, etape.outcome),
                         (RelanceEtape.Statut.FAIT, issue))

    def _assert_refusee_sans_issue(self, etape, resp):
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['erreurs'],
                         {'outcome': MESSAGE_ISSUE_APPEL_OBLIGATOIRE})
        etape.refresh_from_db()
        self.assertEqual(etape.statut, _A_FAIRE)

    def test_fait_sans_issue_refuse_sur_un_appel_de_filet_ou_de_visite(self):
        for cle in _FILETS_A_ISSUE:
            with self.subTest(cle=cle):
                _lead, etape = self._appel_de_filet(cle)
                self._assert_refusee_sans_issue(
                    etape, self._post(etape, 'fait'))

    def _signal(self, libelle, **champs):
        lead, etape = self._touche({'cadence': 'generique', 'ordre': 1})
        RelanceEtape.objects.filter(pk=etape.pk).update(
            **{'libelle': libelle, 'cle': '', 'ordre': 0, 'canal': 'appel',
               **champs})
        etape.refresh_from_db()
        return lead, etape

    def test_un_signal_appeler_exige_son_issue(self):
        """D-SUIVI-28 — « Proposition rouverte » et « Questionnaire complété »
        sont de vrais appels : jamais « Fait » à vide, et « Client joint » y
        est promis à la place."""
        for libelle in TOUCHES_SIGNAL.values():
            with self.subTest(libelle=libelle):
                lead, etape = self._signal(libelle)
                self.assertNotIn('sans_issue', st.cles_de_reponse(etape))
                self.assertEqual(st.promesses_touche(etape)['joint'],
                                 [st.ETAPE_INFOS_DEVIS_SAUF_SUIVI])
                self._assert_refusee_sans_issue(
                    etape, self._post(etape, 'fait'))
                resp = self._post(etape, 'fait', {'outcome': 'joint'})
                self.assertEqual(resp.status_code, 200, resp.data)
                self._assert_close_avec(etape, 'joint')
                self.assertEqual(
                    [e.cle for e in lead.relance_etapes.filter(
                        statut=_A_FAIRE)], ['infos_devis'])

    def test_annuler_client_joint_sur_un_signal_defait_tout(self):
        """D-SUIVI-28 — le signal redevient à faire sans issue, la suite née
        du geste disparaît, l'étape de la fiche revient ; l'issue reste exigée."""
        for libelle in TOUCHES_SIGNAL.values():
            with self.subTest(libelle=libelle):
                lead, etape = self._signal(libelle)
                Lead.objects.filter(pk=lead.pk).update(stage=stages.NEW)
                avant = list(lead.relance_etapes.order_by('pk').values_list(
                    'pk', 'cle', 'statut', 'outcome', 'due_at'))
                resp = self._post(etape, 'fait', {'outcome': 'joint'})
                self.assertEqual(resp.status_code, 200, resp.data)
                lead.refresh_from_db()
                self.assertEqual(lead.stage, stages.CONTACTED)
                resp = self._post(etape, 'annuler')
                self.assertEqual(resp.status_code, 200, resp.data)
                lead.refresh_from_db()
                self.assertEqual(lead.stage, stages.NEW)
                self.assertEqual(avant, list(
                    lead.relance_etapes.order_by('pk').values_list(
                        'pk', 'cle', 'statut', 'outcome', 'due_at')))
                self._assert_refusee_sans_issue(
                    etape, self._post(etape, 'fait'))

    def test_le_signal_ecrit_et_les_taches_restent_libres(self):
        """D-SUIVI-28 — un signal posé en WhatsApp n'est pas un appel ; les
        tâches (devis, devis modifié) gardent leur « Fait » sans issue."""
        [rouverte, _questionnaire] = TOUCHES_SIGNAL.values()
        ecrite = self._signal(rouverte, canal='whatsapp')[1]
        taches = [self._appel_de_filet(cle)[1]
                  for cle in ('devis', 'devis_modifie')]
        for etape in (ecrite, *taches):
            with self.subTest(cle=etape.cle, canal=etape.canal):
                self.assertIn('sans_issue', st.cles_de_reponse(etape))
                resp = self._post(etape, 'fait')
                self.assertEqual(resp.status_code, 200, resp.data)

    def test_un_appel_declare_sans_issue_est_refuse(self):
        for spec in (_MSG, _DEVIS):
            with self.subTest(spec=spec):
                _lead, etape = self._touche(spec)
                self._assert_refusee_sans_issue(etape, self._post(
                    etape, 'fait', {'canal_reel': 'appel'}))

    def test_chaque_reponse_du_client_deduit_une_issue(self):
        for cle, spec in cadence_reponses.REPONSES_TOUCHE.items():
            with self.subTest(reponse=cle):
                self.assertIn(spec['outcome'], _ISSUES)

    def test_la_piece_recue_ferme_l_appel_joint(self):
        _lead, etape = self._appel_de_filet('infos_devis')
        resp = self._post(etape, 'piece-recue', {'type_piece': 'facture'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self._assert_close_avec(etape, 'joint')

    def test_la_visite_planifiee_ferme_l_appel_visite_acceptee(self):
        lead, etape = self._touche(_APPEL)
        resp = self.api.post(
            f'/api/django/crm/leads/{lead.pk}/visites/planifier/',
            {'date_prevue': '2026-09-28', 'etape': etape.pk}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self._assert_close_avec(etape, 'visite_acceptee')

    def test_reporter_ne_ferme_rien_puis_la_reponse_porte_l_issue(self):
        _lead, etape = self._touche(_APPEL)
        resp = self._post(etape, 'reporter', _RAPPEL)
        self.assertEqual(resp.status_code, 200, resp.data)
        etape.refresh_from_db()
        self.assertEqual((etape.statut, etape.outcome), (_A_FAIRE, ''))
        self._assert_refusee_sans_issue(etape, self._post(etape, 'fait'))
        resp = self._post(etape, 'fait', {'reponse': 'ne_plus_contacter'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self._assert_close_avec(etape, 'refuse')

    def test_composer_puis_quitter_laisse_l_appel_a_faire(self):
        lead, etape = self._touche(_APPEL)
        avant = self._photo(lead)
        resp = self._post(etape, 'appel-compose')
        self.assertEqual(resp.status_code, 204)
        self.assertEqual(self._photo(lead), avant)
