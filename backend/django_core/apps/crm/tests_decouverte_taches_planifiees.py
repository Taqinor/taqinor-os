"""L5S-006 — chaque tâche planifiée ``crm.*`` existe vraiment.

Lot de GEL : un seul fichier pour TOUS les noms ``crm.*``. La découverte est
celle d'un worker au démarrage (``app.loader.import_default_modules()``, ce qui
déclenche les ``autodiscover_tasks`` de ``erp_agentique/celery.py``). Aucun
planificateur n'est lancé.
"""
from celery.schedules import crontab
from django.test import SimpleTestCase

from erp_agentique.celery import app

#: Les douze noms ``crm.*`` du calendrier. ``crm.appointment_reminders`` vit
#: dans ``apps/ventes/scheduled.py`` : il compte comme les autres.
NOMS_AU_CALENDRIER = (
    'crm.appointment_reminders',
    'crm.attribuer_leads_echus',
    'crm.bilan_hebdo_relances',
    'crm.escalader_premier_contact',
    'crm.escalader_rappels_demandes',
    'crm.notifier_relances_dues',
    'crm.poser_reveils_saisonniers',
    'crm.reancrer_relances_demo',
    'crm.recalculer_scores_obsoletes',
    'crm.recycler_leads_non_travailles',
    'crm.snapshot_forecast_hebdo',
    'crm.traiter_chaine_acceptation',
)

#: Les trois noms ``crm.*`` enregistrés HORS calendrier.
NOMS_HORS_CALENDRIER = (
    'crm.assembler_photos_toit',
    'crm.chercher_emprise_toit',
    'crm.sync_odoo_leads',
)


def _taches_crm_enregistrees():
    app.loader.import_default_modules()
    return {nom for nom in app.tasks if nom.startswith('crm.')}


def _noms_crm_du_calendrier():
    return {entree['task'] for entree in app.conf.beat_schedule.values()
            if entree['task'].startswith('crm.')}


class DecouverteDesTachesCrmTests(SimpleTestCase):

    def test_les_deux_listes_ecrites_font_douze_et_trois(self):
        self.assertEqual(len(set(NOMS_AU_CALENDRIER)), 12)
        self.assertEqual(len(set(NOMS_HORS_CALENDRIER)), 3)
        self.assertEqual(
            set(NOMS_AU_CALENDRIER) & set(NOMS_HORS_CALENDRIER), set())

    def test_le_calendrier_porte_les_douze_noms_ecrits(self):
        self.assertEqual(sorted(_noms_crm_du_calendrier()),
                         sorted(NOMS_AU_CALENDRIER))

    def test_chaque_tache_crm_du_calendrier_est_enregistree(self):
        absentes = sorted(
            _noms_crm_du_calendrier() - _taches_crm_enregistrees())
        self.assertEqual(
            absentes, [],
            f'Tâches planifiées absentes du registre Celery : {absentes}')

    def test_les_quinze_noms_ecrits_sont_enregistres(self):
        attendues = set(NOMS_AU_CALENDRIER) | set(NOMS_HORS_CALENDRIER)
        absentes = sorted(attendues - _taches_crm_enregistrees())
        self.assertEqual(
            absentes, [],
            f'Tâches `crm.*` absentes du registre Celery : {absentes}')

    def test_aucune_tache_crm_hors_des_listes_ecrites(self):
        attendues = set(NOMS_AU_CALENDRIER) | set(NOMS_HORS_CALENDRIER)
        nouvelles = sorted(_taches_crm_enregistrees() - attendues)
        self.assertEqual(
            nouvelles, [],
            f'Tâches `crm.*` enregistrées mais non listées ici : {nouvelles}')


# ── L5S-007 — le calendrier des tâches ``crm.*`` est GELÉ ───────────────────
#
# Horaire crontab : (minute, hour, day_of_week, day_of_month, month_of_year),
# en heure ``Africa/Casablanca``. Aucune entrée ``crm.*`` ne porte d'arguments ;
# la seule option posée est la péremption ``expires`` (en secondes).

def _fige(tache, minute='*', hour='*', day_of_week='*', day_of_month='*',
          month_of_year='*', expire=None):
    return {
        'tache': tache,
        'horaire': ('crontab', minute, hour, day_of_week, day_of_month,
                    month_of_year),
        'args': (),
        'kwargs': {},
        'options': {} if expire is None else {'expires': expire},
    }


CALENDRIER_GELE = {
    'crm-appointment-reminders': _fige(
        'crm.appointment_reminders', minute='*/15', expire=900),
    'crm-recalculer-scores-obsoletes': _fige(
        'crm.recalculer_scores_obsoletes', minute='10', hour='4'),
    'crm-recycler-leads-non-travailles': _fige(
        'crm.recycler_leads_non_travailles', minute='0', expire=3600),
    'crm-notifier-relances-dues': _fige(
        'crm.notifier_relances_dues', minute='30', hour='8'),
    'crm-escalader-premier-contact': _fige(
        'crm.escalader_premier_contact', minute='*/5', expire=300),
    'crm-traiter-chaine-acceptation': _fige(
        'crm.traiter_chaine_acceptation', minute='45', hour='8'),
    'crm-attribuer-leads-echus': _fige(
        'crm.attribuer_leads_echus', expire=60),
    'crm-bilan-hebdo-relances': _fige(
        'crm.bilan_hebdo_relances', minute='0', hour='7', day_of_week='1'),
    'crm-poser-reveils-saisonniers': _fige(
        'crm.poser_reveils_saisonniers', minute='0', hour='9',
        month_of_year='6-9'),
    'crm-escalader-rappels-demandes': _fige(
        'crm.escalader_rappels_demandes', minute='*/30', expire=1800),
    'crm-snapshot-forecast-hebdo': _fige(
        'crm.snapshot_forecast_hebdo', minute='0', hour='5', day_of_week='1'),
    'crm-reancrer-relances-demo': _fige(
        'crm.reancrer_relances_demo', minute='30', hour='5'),
}

_CLES_D_ENTREE_CONNUES = {'task', 'schedule', 'args', 'kwargs', 'options'}


def _horaire_lisible(horaire):
    if isinstance(horaire, crontab):
        return ('crontab',) + tuple(
            str(getattr(horaire, f'_orig_{champ}'))
            for champ in ('minute', 'hour', 'day_of_week', 'day_of_month',
                          'month_of_year'))
    secondes = getattr(horaire, 'run_every', horaire)
    if hasattr(secondes, 'total_seconds'):
        secondes = secondes.total_seconds()
    return ('intervalle', secondes)


def _calendrier_crm_reel():
    reel = {}
    for cle, entree in app.conf.beat_schedule.items():
        if not (entree['task'].startswith('crm.') or cle.startswith('crm-')):
            continue
        ligne = {
            'tache': entree['task'],
            'horaire': _horaire_lisible(entree['schedule']),
            'args': tuple(entree.get('args', ())),
            'kwargs': dict(entree.get('kwargs', {})),
            'options': dict(entree.get('options', {})),
        }
        inconnues = sorted(set(entree) - _CLES_D_ENTREE_CONNUES)
        if inconnues:
            ligne['cles_inconnues'] = inconnues
        reel[cle] = ligne
    return reel


class CalendrierCrmGeleTests(SimpleTestCase):
    maxDiff = None

    def test_aucune_entree_ajoutee_ou_retiree(self):
        reel = _calendrier_crm_reel()
        absentes = sorted(set(CALENDRIER_GELE) - set(reel))
        nouvelles = sorted(set(reel) - set(CALENDRIER_GELE))
        self.assertEqual(
            (absentes, nouvelles), ([], []),
            f'Entrées disparues : {absentes} ; entrées nouvelles : {nouvelles}')

    def test_chaque_entree_est_inchangee(self):
        reel = _calendrier_crm_reel()
        for cle, attendu in CALENDRIER_GELE.items():
            with self.subTest(entree=cle):
                self.assertEqual(
                    reel.get(cle), attendu,
                    f"L'entrée « {cle} » du calendrier a changé")

    def test_les_horaires_sont_en_heure_de_casablanca(self):
        self.assertEqual(app.conf.timezone, 'Africa/Casablanca')
