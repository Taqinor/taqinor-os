"""L5S-006 — chaque tâche planifiée ``crm.*`` existe vraiment.

Lot de GEL : un seul fichier pour TOUS les noms ``crm.*``. La découverte est
celle d'un worker au démarrage (``app.loader.import_default_modules()``, ce qui
déclenche les ``autodiscover_tasks`` de ``erp_agentique/celery.py``). Aucun
planificateur n'est lancé.
"""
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
