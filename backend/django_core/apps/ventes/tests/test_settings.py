"""Tests des paramètres métier éditables (Paramètres → Devis / TVA).

Vérifie : les DÉFAUTS reproduisent exactement le comportement historique, et
ÉDITER un réglage change la sortie (échéancier, préfixes, TVA standard).
"""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.crm.models import Client
from apps.parametres.models import CompanyProfile
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.utils.echeancier import schedule_for_devis, creer_facture_tranche
from apps.ventes.utils.references import create_with_reference
from apps.ventes.utils.company_settings import doc_prefix, tva_standard

User = get_user_model()


def make_company(slug='set-co'):
    from authentication.models import Company
    return Company.objects.get_or_create(slug=slug, defaults={'nom': 'Set Co'})[0]


class TestDevisSettings(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='set_user', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Set', telephone='+212600000010')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-SET-0001',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'), mode_installation='residentiel')
        prod = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-S',
            prix_vente=Decimal('10000'), quantite_stock=5, tva=Decimal('20.00'))
        LigneDevis.objects.create(
            devis=self.devis, produit=prod, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('10000'),
            taux_tva=Decimal('20.00'))  # 10000 HT + 2000 TVA = 12000 TTC

    def test_default_payment_terms_unchanged(self):
        # Défaut résidentiel = 30/60/10 (comportement historique).
        sched = schedule_for_devis(self.devis)
        self.assertEqual(sched, [('acompte', 30), ('materiel', 60), ('solde', 10)])

    def test_edited_payment_terms_change_schedule_and_facture(self):
        profile = CompanyProfile.get(company=self.company)
        profile.payment_terms = {
            'residentiel': {'acompte': 40, 'materiel': 50, 'solde': 10}}
        profile.save(update_fields=['payment_terms'])
        sched = schedule_for_devis(self.devis)
        self.assertEqual(sched[0], ('acompte', 40))
        # La facture d'acompte vaut désormais 40 % de 12000 = 4800 TTC.
        facture = creer_facture_tranche(
            self.devis, self.user, self.company, create_with_reference)
        self.assertEqual(facture.montant_ttc, Decimal('4800.00'))

    def test_default_facture_prefix_is_fac(self):
        self.assertEqual(doc_prefix(self.company, 'facture'), 'FAC')
        facture = creer_facture_tranche(
            self.devis, self.user, self.company, create_with_reference)
        self.assertTrue(facture.reference.startswith('FAC-'))

    def test_edited_prefix_changes_reference(self):
        profile = CompanyProfile.get(company=self.company)
        profile.doc_prefixes = {'facture': 'FACT'}
        profile.save(update_fields=['doc_prefixes'])
        self.assertEqual(doc_prefix(self.company, 'facture'), 'FACT')
        facture = creer_facture_tranche(
            self.devis, self.user, self.company, create_with_reference)
        self.assertTrue(facture.reference.startswith('FACT-'))

    def test_tva_standard_default_is_20(self):
        self.assertEqual(tva_standard(self.company), Decimal('20'))
        # Une ligne sans taux et sans tva produit retombe sur 20 (identique).
        prod = Produit.objects.create(
            company=self.company, nom='Service', sku='SVC-S',
            prix_vente=Decimal('500'), quantite_stock=0, tva=None)
        from apps.ventes.serializers import LigneDevisSerializer
        ser = LigneDevisSerializer(data={
            'devis': self.devis.id, 'produit': prod.id,
            'designation': 'Service', 'quantite': '1', 'prix_unitaire': '500'})
        ser.is_valid(raise_exception=True)
        ligne = ser.save()
        self.assertEqual(ligne.taux_tva, Decimal('20.00'))

    def test_edited_tva_standard_applies_to_new_lines(self):
        profile = CompanyProfile.get(company=self.company)
        profile.tva_standard = Decimal('14.00')
        profile.save(update_fields=['tva_standard'])
        prod = Produit.objects.create(
            company=self.company, nom='Service2', sku='SVC2',
            prix_vente=Decimal('500'), quantite_stock=0, tva=None)
        from apps.ventes.serializers import LigneDevisSerializer
        ser = LigneDevisSerializer(data={
            'devis': self.devis.id, 'produit': prod.id,
            'designation': 'Service2', 'quantite': '1', 'prix_unitaire': '500'})
        ser.is_valid(raise_exception=True)
        ligne = ser.save()
        self.assertEqual(ligne.taux_tva, Decimal('14.00'))


# ── Profil société (revue, lot 10) — les lectures ne créent jamais le profil ──
# ``CompanyProfile.get`` est un get_or_create : sur une société SANS profil,
# accepter un devis (``accept_devis`` → ``build_quote_data`` pour détecter les
# options, puis le rendu de l'exemplaire signé) écrivait la ligne au fuseau par
# défaut, et toutes les simulations de calepinage de la société devenaient
# périmées. Chaque lecteur passe par ``CompanyProfile.lire`` (lecture qui
# n'écrit pas). Sans base : ``get`` lève, ``lire`` sert l'objet par défaut NON
# enregistré, aux valeurs que l'ancien code lisait sur la ligne fraîchement
# créée.

def _societe():
    return SimpleNamespace(pk=7, id=7, nom='Sans Profil')


class LecturesMoteurSansCreationTests(SimpleTestCase):

    def _sans_get(self, lecture, **valeurs):
        """Lance ``lecture(company, defaut)`` avec ``get`` interdit ; rend
        ``(résultat, company, defaut, mock lire)``."""
        company = _societe()
        defaut = CompanyProfile(company_id=None, nom=company.nom, **valeurs)
        with mock.patch.object(CompanyProfile, 'get',
                               side_effect=AssertionError('get')) as get, \
                mock.patch.object(CompanyProfile, 'lire',
                                  return_value=defaut) as lu:
            resultat = lecture(company)
        get.assert_not_called()
        self.assertTrue(lu.called)
        servi = lu.call_args.kwargs.get('company') or lu.call_args.args[0]
        self.assertIs(servi, company)
        return resultat, defaut

    def test_langue_de_sortie_repli_societe(self):
        from apps.parametres.i18n_resolver import (
            LANGUE_PAR_DEFAUT, _valide, resolve_langue_sortie)
        langue, defaut = self._sans_get(
            lambda c: resolve_langue_sortie(client=None, company=c))
        attendu = _valide(defaut.langue_repli) or LANGUE_PAR_DEFAUT
        self.assertEqual(langue, attendu)

    def test_delais_commerciaux_du_devis(self):
        from apps.ventes.quote_engine import conditions_commerciales as cc

        def lecture(c):
            devis = SimpleNamespace(company=c, date_validite=None,
                                    date_creation=None)
            try:
                return cc.delais_validite_et_kit(
                    _blob={}, _items_libres=[], avec_items=False,
                    avec_lignes=False, avec_ok=False, client=None,
                    deux_options=False, devis=devis, has_batterie=False,
                    has_reseau=False, option_servie='', opts={},
                    sans_items=True, scenario='')
            except Exception:  # noqa: BLE001 — seul l'accès au profil compte
                return None
        self._sans_get(lecture)

    def test_logo_du_rendu_de_l_affiche(self):
        from apps.ventes.quote_engine.conditions_commerciales import (
            _entreprise_avec_logo)
        entreprise = {'nom': 'Sans Profil'}
        servi, defaut = self._sans_get(lambda c: _entreprise_avec_logo(
            SimpleNamespace(company=c), entreprise,
            {'_embed_roof_render': True}))
        self.assertFalse(defaut.logo_key)
        self.assertEqual(servi, entreprise)

    def test_duree_de_validite_du_devis(self):
        from apps.ventes.utils.expiry import _validity_days
        jours, defaut = self._sans_get(_validity_days)
        self.assertEqual(jours, int(defaut.quote_validity_days or 30))

    def test_contexte_societe_des_pdf(self):
        from apps.ventes.utils.pdf import _COULEUR_DEFAUT, _company_context
        ctx, defaut = self._sans_get(lambda c: _company_context(company=c))
        self.assertEqual(ctx['entreprise_nom'], 'Sans Profil')
        self.assertEqual(ctx['couleur_principale'],
                         defaut.couleur_principale or _COULEUR_DEFAUT)
        self.assertEqual(ctx['entreprise_ice'], defaut.ice)
        self.assertIsNone(ctx['logo_uri'])
        self.assertIsNone(ctx['signature_uri'])

    def test_identite_vendeur_figee(self):
        from apps.ventes.utils.pdf import identite_vendeur_courante
        identite, defaut = self._sans_get(identite_vendeur_courante)
        self.assertEqual(identite['entreprise_nom'], 'Sans Profil')
        self.assertEqual(identite['logo_key'], defaut.logo_key or '')
        self.assertEqual(identite['signature_key'], '')

    def test_nom_de_fichier_des_telechargements(self):
        from apps.ventes.utils.filenames import _company_slug
        slug, defaut = self._sans_get(_company_slug)
        self.assertEqual(slug, 'Sans-Profil')

    def test_pack_pays_de_la_facture_electronique(self):
        from apps.ventes.quote_engine.facturx import pack_pays_de
        pack, defaut = self._sans_get(pack_pays_de)
        self.assertEqual(pack, str(getattr(defaut, 'pack_pays', '') or '').upper())

    def test_dgi_profil_vendeur_export_et_validation(self):
        from apps.ventes.dgi import dgi_export, dgi_validator
        for module in (dgi_export, dgi_validator):
            servi, defaut = self._sans_get(
                lambda c, m=module: m._resolve_profile(
                    SimpleNamespace(company=c), None))
            self.assertIs(servi, defaut)

    def test_arrondi_caisse_et_credit_hold(self):
        from decimal import Decimal
        from apps.ventes.domain.encaissements import proposer_arrondi_caisse
        from apps.ventes.domain.recouvrement import verifier_credit_hold
        res, defaut = self._sans_get(lambda c: proposer_arrondi_caisse(
            SimpleNamespace(company=c), "virement", reste=Decimal("10")))
        self.assertFalse(res["applicable"])
        self.assertEqual(res["pas"], defaut.arrondi_caisse or Decimal("0"))
        res, defaut = self._sans_get(
            lambda c: verifier_credit_hold(SimpleNamespace(company=c)))
        self.assertIsNone(res)
        self.assertFalse(defaut.credit_hold_actif)

    def test_seuil_de_remise_et_reservation_bc(self):
        from apps.ventes.domain.tarification import seuil_approbation_remise
        from apps.ventes.views.bon_commande import _reserver_stock_bc_actif
        seuil, defaut = self._sans_get(seuil_approbation_remise)
        self.assertEqual(seuil, defaut.discount_approval_threshold)
        reserve, defaut = self._sans_get(_reserver_stock_bc_actif)
        self.assertEqual(reserve, bool(defaut.reserver_stock_bc))

    def test_devise_par_defaut_des_devis(self):
        from apps.ventes.domain.creation import devise_par_defaut
        devise, defaut = self._sans_get(devise_par_defaut)
        self.assertEqual(devise, defaut.devise_defaut or 'MAD')

    def test_profil_des_totaux_de_la_liste(self):
        from apps.ventes.selectors_listes import profil_pour_les_totaux
        servi, defaut = self._sans_get(profil_pour_les_totaux)
        # Sans ligne en base : pas de relecture, les valeurs du lecteur et
        # de l ecrivain (meme helper) sont celles du defaut du modele.
        self.assertIs(servi, defaut)
        self.assertIsNone(servi.pk)

    def test_anomalies_d_emission_seuil_de_remise(self):
        from apps.ventes.domain.recouvrement import anomalies_emission_facture
        anomalies, defaut = self._sans_get(lambda c: anomalies_emission_facture(
            SimpleNamespace(company=c, total_ttc=0, client_id=None,
                            remise_globale=Decimal('10'))),
            remise_max_pct=Decimal('5'))
        self.assertEqual([a['code'] for a in anomalies], ['remise_excessive'])

    def test_main_d_oeuvre_du_ticket_sav(self):
        from apps.ventes.domain import facturation_ops
        from apps.ventes.domain.facturation_ticket_sav import lignes_ticket_sav
        main_oeuvre = SimpleNamespace(nom="Main-d'œuvre")
        ticket = SimpleNamespace(heures_main_oeuvre=Decimal('2'))

        def lecture(c):
            ticket.company = c
            with mock.patch.object(facturation_ops, '_main_oeuvre_produit',
                                   return_value=main_oeuvre):
                return lignes_ticket_sav(ticket=ticket, sous_garantie=False,
                                         pieces=[])
        lignes, _ = self._sans_get(lecture, taux_horaire_sav=Decimal('250'))
        self.assertEqual([(li['quantite'], li['prix_unitaire']) for li in lignes],
                         [(Decimal('2'), Decimal('250'))])

    def test_main_d_oeuvre_de_l_intervention(self):
        from apps.ventes.domain import facturation_ops
        capture = {}

        def ecrire(creer, lignes):
            capture['lignes'] = lignes
            return SimpleNamespace(id=1, reference='FAC-TEST')

        def lecture(c):
            installation = SimpleNamespace(
                client_id=1, client=SimpleNamespace(), company=c,
                reference='CH-1')
            intervention = SimpleNamespace(
                id=3, ticket_id=None, installation=installation, company=c,
                consommation=None, save=lambda **kw: None)
            with mock.patch.object(facturation_ops,
                                   '_facture_generee_sous_verrou',
                                   return_value=None), \
                    mock.patch.object(facturation_ops, '_main_oeuvre_produit',
                                      return_value=SimpleNamespace()), \
                    mock.patch.object(facturation_ops,
                                      'ecrire_facture_generee', ecrire), \
                    mock.patch('apps.installations.field_capture.crew_time',
                               return_value={'duree_sur_site_min': 90}):
                # Le corps sans son ``transaction.atomic`` (qui ouvre la base).
                return facturation_ops.generer_facture_intervention.__wrapped__(
                    intervention=intervention, user=None)
        self._sans_get(lecture, taux_horaire_sav=Decimal('250'))
        self.assertEqual(
            [(li['quantite'], li['prix_unitaire']) for li in capture['lignes']],
            [(Decimal('1.50'), Decimal('250'))])

    def test_commande_d_export_dgi(self):
        from apps.ventes.management.commands import dgi_export_facture
        from apps.ventes.models import Facture

        def lecture(c):
            factures = mock.Mock()
            factures.filter.return_value = [
                SimpleNamespace(company=c, reference='FAC-1')]
            with mock.patch.object(Facture, 'objects', factures), \
                    mock.patch('apps.ventes.dgi.is_dgi_enabled',
                               return_value=True), \
                    mock.patch('apps.ventes.dgi.validate_dgi_conformity',
                               return_value=[]) as conformite:
                dgi_export_facture.Command().handle(
                    reference='FAC-1', company=None, out=None,
                    check_only=True)
            return conformite.call_args.args[1]
        servi, defaut = self._sans_get(lecture)
        self.assertIs(servi, defaut)


class LecturesProfilEnBaseTests(TestCase):
    """Profil société — en base (CI) : une société SANS profil reste sans
    profil après la lecture ; ``lire`` sert la lecture."""

    def setUp(self):
        self.company = make_company(slug='set-sans-profil')
        CompanyProfile.objects.filter(company=self.company).delete()

    def _lu_sans_ligne(self, geste):
        with mock.patch.object(CompanyProfile, 'lire',
                               wraps=CompanyProfile.lire) as lu:
            resultat = geste()
        self.assertTrue(any(
            (appel.kwargs.get('company') or appel.args[0]) == self.company
            for appel in lu.call_args_list))
        self.assertFalse(
            CompanyProfile.objects.filter(company=self.company).exists())
        return resultat

    def test_encaissement_partiel(self):
        from datetime import date
        from apps.ventes.domain.encaissements import encaisser_sur_facture
        from apps.ventes.domain.facturation_ops import facturer_devis_complet
        user = User.objects.create_user(
            username='set-sans-profil', password='x', role_legacy='admin',
            company=self.company)
        client = Client.objects.create(company=self.company, nom='Sans Profil')
        kit = Produit.objects.create(
            company=self.company, nom='Kit', sku='SET-KIT',
            prix_vente=Decimal('1000'), quantite_stock=100)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-SET-SP-1', client=client,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20.00'),
            mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=devis, produit=kit, designation='Kit', quantite=Decimal('1'),
            prix_unitaire=Decimal('1000'), taux_tva=Decimal('20'))
        facture, _ = facturer_devis_complet(
            devis=devis, user=user, company=self.company, paiements=[])
        CompanyProfile.objects.filter(company=self.company).delete()
        self._lu_sans_ligne(lambda: encaisser_sur_facture(
            facture=facture, user=user, confirmer_doublon=True, donnees={
                'montant': Decimal('100'), 'date_paiement': date.today(),
                'mode': 'virement', 'reference': ''}))
