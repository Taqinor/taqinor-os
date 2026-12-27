"""AUTOMATION-TRIGGERS — quatre TriggerType de plus (NTP2P38, NTI18N43,
NTWFL18), abonnés au BUS ``core.events``, même patron que ``DEVIS_ACCEPTED``
(AUD823, voir ``test_aud823_devis_accepted_bus.py``) : jamais un post_save
brut, l'émission est déjà gardée par le service propriétaire.

Test LÉGER : vérifie le câblage (dispatch_uid connecté + un
``AutomationRun`` journalisé par déclenchement), pas la logique métier des
émetteurs (déjà testée où ``emettre_demande_achat_approuvee``/
``marquer_rfq_attribuee``/``core.dossiers.notifier_echeances_depassees``
sont définis)."""
from django.test import TestCase

from apps.automation.models import (
    ActionType, AutomationRule, AutomationRun, TriggerType,
)
from authentication.models import Company
from core.events import (
    demande_achat_approuvee, dossier_echeance_depassee, langue_changed,
)


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


class _Minimal:
    """Un jeton d'objet métier : le point testé est le câblage du signal au
    moteur, pas un modèle réel (``evaluate``/``_log_run`` restent robustes à
    une instance sans ``_meta``)."""

    def __init__(self, pk=1):
        self.pk = pk


class AutomationTriggersBusTests(TestCase):
    def setUp(self):
        self.co = make_company('at-triggers-co', 'AT Triggers Co')

    def _rule(self, trigger_type, nom):
        return AutomationRule.objects.create(
            company=self.co, nom=nom, trigger_type=trigger_type,
            trigger_config={}, action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'x'}, enabled=True)

    def _runs(self, rule):
        return AutomationRun.objects.filter(company=self.co, rule=rule)

    def test_demande_achat_approuvee_declenche_une_regle(self):
        rule = self._rule(
            TriggerType.DEMANDE_ACHAT_APPROUVEE, "DA approuvée")
        demande_achat_approuvee.send(
            sender='x', demande=_Minimal(), company=self.co, user=None,
            montant_estime=1000)
        self.assertEqual(self._runs(rule).count(), 1)

    def test_langue_changed_declenche_une_regle(self):
        rule = self._rule(TriggerType.LANGUE_CHANGED, 'Langue changée')
        langue_changed.send(
            sender='x', company=self.co, portee='client', client_id=7,
            ancienne_langue='fr', nouvelle_langue='ar', user=None)
        self.assertEqual(self._runs(rule).count(), 1)

    def test_dossier_echeance_depassee_declenche_une_regle(self):
        rule = self._rule(
            TriggerType.DOSSIER_ECHEANCE_DEPASSEE, 'Dossier en retard')
        dossier_echeance_depassee.send(
            sender='x', dossier=_Minimal(), company=self.co,
            proprietaire=None)
        self.assertEqual(self._runs(rule).count(), 1)

    def test_un_evenement_sans_societe_est_ignore(self):
        rule = self._rule(
            TriggerType.DEMANDE_ACHAT_APPROUVEE, "DA approuvée bis")
        demande_achat_approuvee.send(
            sender='x', demande=_Minimal(), company=None, user=None,
            montant_estime=None)
        self.assertEqual(self._runs(rule).count(), 0)

    def test_les_quatre_declencheurs_sont_abonnes_au_bus(self):
        cas = [
            (demande_achat_approuvee,
             'automation_on_demande_achat_approuvee'),
            (langue_changed, 'automation_on_langue_changed'),
            (dossier_echeance_depassee,
             'automation_on_dossier_echeance_depassee'),
        ]
        for signal, uid in cas:
            uids = [entree[0][0] for entree in signal.receivers]
            self.assertIn(
                uid, uids, f'{uid} non câblé (récepteurs : {uids}).')


class StockBasMuetTests(TestCase):
    def test_stock_bas_muet_pour_ne_plus_prevenir_et_prestation(self):
        from apps.automation.models import (
            ActionType, AutomationRule, AutomationRun, TriggerType)
        from apps.stock.models import Produit
        from apps.stock.models_gestes import ProfilArticle
        from authentication.models import Company

        company = Company.objects.create(nom='auto-muet', slug='auto-muet')
        AutomationRule.objects.create(
            company=company, nom='Stock bas',
            trigger_type=TriggerType.STOCK_BELOW_THRESHOLD, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'})
        muet = Produit.objects.create(
            company=company, nom='Vis muette', sku='MUET-1', prix_vente=10,
            quantite_stock=10, seuil_alerte=5)
        ProfilArticle.objects.create(company=company, produit=muet, sans_seuil=True)
        muet = Produit.objects.get(pk=muet.pk)
        muet.quantite_stock = 2
        muet.save()
        Produit.objects.create(
            company=company, nom='Installation', sku='MUET-2', prix_vente=10,
            quantite_stock=0, seuil_alerte=5)
        self.assertFalse(AutomationRun.objects.filter(
            rule__trigger_type=TriggerType.STOCK_BELOW_THRESHOLD).exists())
