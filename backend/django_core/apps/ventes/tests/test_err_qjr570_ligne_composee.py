"""ERR-QJR570 (D-QJR5-4) — la PROVENANCE d'une ligne (composée par le moteur /
ajoutée à la main) survit à l'enregistrement.

Une recomposition (Auto-remplir / Appliquer cette taille / Recalculer)
remplace les lignes posées par le moteur et garde celles que le vendeur a
ajoutées à la main. Sans marqueur PERSISTANT, un produit ajouté à la main,
enregistré puis rouvert, était pris pour une ligne composée et remplacé.
``LigneDevis.ligne_composee`` : True (moteur) / False (main) / None (inconnue).

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_err_qjr570_ligne_composee"
"""
import contextlib
import re
from decimal import Decimal
from types import SimpleNamespace

from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.stock.models import Produit
from apps.ventes.domain.lignes import CHAMPS_CLONES, CHAMPS_LIGNE
from testkit.factories import (
    CompanyFactory, DevisFactory, ProduitFactory, UserFactory,
)

COMPO_URL = '/api/django/ventes/devis/composition/'

#: Le kit minimal qui compose (même catalogue que STKCAT7).
CATALOGUE = [
    ('Panneau Canadien Solar 710W', '1450'),
    ('Onduleur réseau Huawei 5kW Monophasé', '14000'),
    ('Onduleur hybride Deye 5kW Monophasé', '17000'),
    ('Structures acier', '500'),
    ('Structures aluminium', '850'),
    ('Socles', '80'),
    ('Transport', '1000'),
]


class _Base(TestCase):

    def setUp(self):
        self.company = CompanyFactory()
        self.user = UserFactory(company=self.company, role_legacy='admin')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.produit = ProduitFactory(company=self.company)
        self.devis = DevisFactory(company=self.company)


class ReplaceLinesPersisteLaProvenance(_Base):

    def _ligne(self, **extra):
        corps = {'produit': self.produit.id, 'quantite': '1',
                 'prix_unitaire': '1000'}
        corps.update(extra)
        return corps

    def _replace(self, lignes):
        return self.api.post(
            f'/api/django/ventes/devis/{self.devis.id}/replace-lines/',
            {'lignes': lignes}, format='json')

    def test_true_false_none_persistent(self):
        r = self._replace([
            self._ligne(ordre=0, ligne_composee=True),
            self._ligne(ordre=1, ligne_composee=False),
            self._ligne(ordre=2),                       # absente ⇒ None
            self._ligne(ordre=3, ligne_composee=None),
        ])
        self.assertEqual(r.status_code, 200, r.content)
        valeurs = list(self.devis.lignes.order_by('ordre')
                       .values_list('ligne_composee', flat=True))
        self.assertEqual(valeurs, [True, False, None, None])

    def test_la_lecture_sert_la_provenance(self):
        r = self._replace([self._ligne(ordre=0, ligne_composee=False)])
        self.assertEqual(r.status_code, 200, r.content)
        lu = self.api.get(f'/api/django/ventes/devis/{self.devis.id}/')
        self.assertEqual(lu.status_code, 200, lu.content)
        self.assertIs(lu.data['lignes'][0]['ligne_composee'], False)

    def test_une_chaine_false_n_est_pas_lue_comme_composee(self):
        r = self._replace([self._ligne(ordre=0, ligne_composee='false')])
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIs(self.devis.lignes.get().ligne_composee, False)

    def test_une_section_reste_sans_provenance(self):
        r = self._replace([
            {'type_ligne': 'section', 'designation': 'Stockage', 'ordre': 0,
             'ligne_composee': None},
            self._ligne(ordre=1, ligne_composee=True),
        ])
        self.assertEqual(r.status_code, 200, r.content)
        section = self.devis.lignes.get(type_ligne='section')
        self.assertIsNone(section.ligne_composee)


class LaCopieReprendLaProvenance(_Base):

    def test_le_champ_est_dans_les_jeux_de_champs(self):
        self.assertIn('ligne_composee', CHAMPS_LIGNE)
        self.assertIn('ligne_composee', CHAMPS_CLONES)

    def test_cloner_devis_copie_le_champ(self):
        from apps.ventes.domain.creation_clone import cloner_devis
        from apps.ventes.domain.lignes import creer_ligne

        for ordre, provenance in enumerate((True, False, None)):
            creer_ligne(
                self.devis, produit=self.produit, designation='L%d' % ordre,
                quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
                remise=Decimal('0'), ordre=ordre, ligne_composee=provenance)
        copie = cloner_devis(self.devis, user=self.user)
        self.assertEqual(
            list(copie.lignes.order_by('ordre')
                 .values_list('ligne_composee', flat=True)),
            [True, False, None])

    def test_le_modele_de_devis_capture_le_champ(self):
        from apps.ventes.domain.creation_clone import save_devis_as_preset
        from apps.ventes.domain.lignes import creer_ligne

        creer_ligne(
            self.devis, produit=self.produit, designation='Ajout main',
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'), ordre=0, ligne_composee=False)
        preset = save_devis_as_preset(self.devis, 'Provenance')
        self.assertIs(preset.lignes_snapshot[0]['ligne_composee'], False)


class LeMoteurPoseTrue(_Base):

    def test_ecrire_lignes_d_une_composition_pose_true(self):
        from apps.ventes.domain.pipeline import ecrire_lignes

        spec = SimpleNamespace(
            produit=self.produit, designation=self.produit.nom,
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'),
            variante='')
        ecrire_lignes(self.devis, [spec], company=self.company)
        self.assertIs(self.devis.lignes.get().ligne_composee, True)

    def test_ecrire_lignes_d_un_dict_ecran_garde_sa_provenance(self):
        from apps.ventes.domain.pipeline import ecrire_lignes

        ecrire_lignes(self.devis, [{
            'produit': self.produit.id, 'quantite': '1',
            'prix_unitaire': '1000', 'ligne_composee': False,
        }], company=self.company)
        self.assertIs(self.devis.lignes.get().ligne_composee, False)

    def test_le_dry_run_de_composition_rend_true(self):
        for nom, prix in CATALOGUE:
            Produit.objects.create(
                company=self.company, nom=nom, prix_vente=Decimal(prix),
                prix_achat=Decimal('1'), quantite_stock=1000)
        r = self.api.post(COMPO_URL, {
            'kwc': 5, 'panel_watt': 710, 'scenario': 'sans',
        }, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['lignes'])
        for ligne in r.data['lignes']:
            self.assertIs(ligne['ligne_composee'], True, ligne)


# ── T4-X6-012 — des lignes COMPOSÉES enregistrées depuis l'écran sont une retouche ──

def _lignes_de_l_option(devis, option):
    """Les lignes d'UNE option (désignation, quantité, prix, produit), dans l'ordre."""
    return [(li.designation, li.quantite, li.prix_unitaire, li.produit_id)
            for li in devis.lignes.filter(variante=option).order_by('ordre', 'pk')]


def _corps_de_l_ecran(devis, *, retouche_panneaux, quantite_manuelle):
    """Le corps de ``replace-lines`` que l'écran envoie (``lignesEcranVersPayload``) pour
    les lignes en base, la ligne panneau de l'option ``retouche_panneaux`` portée à +2 :
    verrou de quantité posé (case tapée) ou non (nombre de panneaux recomposé, provenance
    « composée » gardée)."""
    lignes, retouchee = [], False
    for ordre, li in enumerate(devis.lignes.select_related('produit').order_by('ordre', 'pk')):
        if li.type_ligne != 'produit':
            lignes.append({'type_ligne': li.type_ligne, 'ordre': ordre, 'designation': li.designation,
                           'ligne_composee': None})
            continue
        quantite, manuelle = li.quantite, li.quantite_manuelle
        if not retouchee and li.variante == retouche_panneaux and 'panneau' in li.designation.lower():
            quantite, manuelle, retouchee = li.quantite + 2, quantite_manuelle, True
        lignes.append({
            'produit': li.produit_id, 'designation': li.designation, 'quantite': str(quantite),
            'prix_unitaire': str(li.prix_unitaire), 'remise': str(li.remise or 0), 'taux_tva': str(li.taux_tva),
            'groupe_index': None, 'groupe_label': '', 'optionnelle': li.optionnelle, 'type_ligne': 'produit',
            'ordre': ordre, 'variante': li.variante or '', 'prix_manuel': li.prix_manuel,
            'quantite_manuelle': manuelle, 'role_devis': li.role_devis or '', 'lot': None,
            'ligne_composee': li.ligne_composee, 'tva_base_legale': li.tva_base_legale or ''})
    assert retouchee, "aucune ligne panneau dans l'option %s" % retouche_panneaux
    return {'lignes': lignes}


class EnregistrerUneRetoucheCiTests(TestCase):
    """T4-X6-012 — un brouillon C&I « Les deux » né d'une conception ; la consommation du
    lead change (v2) ; le vendeur retouche le nombre de panneaux à l'écran et « Enregistre »
    (replace-lines, comme l'écran) : l'option avec batterie ne bouge pas, ni après les tâches
    mises en file ni au suivi d'une version rangée plus tard ; la mise à jour est PROPOSÉE.
    Fabriques du module de la conception, empruntées à l'appel (jamais importées au niveau
    du module : le chargeur rejouerait leurs tests)."""

    @staticmethod
    def _tcl():
        from apps.ventes.tests import test_conception_lead as tcl
        return tcl

    def setUp(self):
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes import tasks
        self._tcl().FigeageDevisAutoTests.setUp(self)
        cache.clear()
        self.addCleanup(cache.clear)
        patcher = mock.patch.object(tasks.task_suivre_la_conception, 'apply_async')  # jamais le courtier réel
        self.suivi = patcher.start()
        self.addCleanup(patcher.stop)

    def __getattr__(self, nom):
        # Les fabriques ``_cas`` / ``_ci`` / ``_patcher`` / ``_utilisateur`` / ``_relancer`` / ``_api``.
        tcl = self._tcl()
        for classe in (tcl.FigeageDevisAutoTests, tcl.RelanceConceptionTests, tcl.ServirConceptionTests):
            for porteur in classe.__mro__:
                if nom.startswith('_') and nom in porteur.__dict__ and callable(porteur.__dict__[nom]):
                    return porteur.__dict__[nom].__get__(self)
        raise AttributeError(nom)

    def _enregistrer_une_retouche_ci(self, verrou):
        from apps.crm.models import Lead
        from apps.ventes import tasks
        from apps.ventes.conception.brouillons import brouillons_a_mettre_a_jour, suivre_la_conception
        from apps.ventes.models import Devis
        from apps.ventes.services import build_devis_auto

        tcl = self._tcl()
        company, lead = self._cas('ci_commercial_deux_options')
        tcl._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with self.captureOnCommitCallbacks(execute=True):
            devis = build_devis_auto(lead=lead, user=user, company=company)
        self.assertEqual(sorted({li.variante for li in devis.lignes.all()} - {''}), ['avec', 'sans'])
        Lead.objects.filter(pk=lead.pk).update(conso_mensuelle_kwh=Decimal('14000'))
        lead.refresh_from_db()
        v2 = self._relancer(lead, company, tcl._declencheur('lead_entrees_modifiees')).conception
        self.assertGreater(v2.version, devis.conception_source['version'])
        avec_avant = _lignes_de_l_option(devis, 'avec')
        corps = _corps_de_l_ecran(devis, retouche_panneaux='sans', quantite_manuelle=verrou)
        self.suivi.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/replace-lines/' % devis.pk,
                                           corps, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        for appel in self.suivi.call_args_list:
            tasks.task_suivre_la_conception(**appel.kwargs['kwargs'])
        # Le suivi qu'une version rangée plus tard met en file (relance de la lecture, autre
        # onglet) : mutant « aucun marqueur à l'enregistrement » : l'option avec recomposée.
        self.assertEqual(suivre_la_conception(v2), [])
        self.assertEqual(_lignes_de_l_option(Devis.objects.get(pk=devis.pk), 'avec'), avec_avant)
        self.assertIn(devis.pk, [b['devis'] for b in brouillons_a_mettre_a_jour(company.pk, lead.pk, v2.version)])

    def test_x6_012_retouche_ci_case_quantite_tapee(self):
        self._enregistrer_une_retouche_ci(True)

    def test_x6_012_retouche_ci_nombre_de_panneaux_recompose(self):
        self._enregistrer_une_retouche_ci(False)


class MarquerRetoucheSousVerrouTests(TestCase):
    """T4-X6-012 / check_read_modify_write — ``marquer_retouche_ecran`` relit le statut
    sous le verrou de la ligne : un devis parti (envoyé en base) alors que l'instance
    en mémoire dit encore « brouillon » n'est ni marqué ni dit marqué."""

    def _devis(self):
        return DevisFactory(company=CompanyFactory(), conception_source={'version': 1})

    def test_brouillon_marque(self):
        from apps.ventes.conception.brouillons import CLE_RETOUCHE_ECRAN, marquer_retouche_ecran
        devis = self._devis()
        self.assertTrue(marquer_retouche_ecran(devis, [('autre',)]))
        devis.refresh_from_db()
        self.assertIs(devis.conception_source.get(CLE_RETOUCHE_ECRAN), True)
        self.assertEqual(devis.statut, 'brouillon')

    def test_devis_parti_en_base_jamais_marque(self):
        from apps.ventes.conception.brouillons import CLE_RETOUCHE_ECRAN, marquer_retouche_ecran
        from apps.ventes.models import Devis
        devis = self._devis()
        Devis.objects.filter(pk=devis.pk).update(statut='envoye')
        self.assertEqual(devis.statut, 'brouillon')  # l'instance périmée
        self.assertFalse(marquer_retouche_ecran(devis, [('autre',)]))
        self.assertNotIn(CLE_RETOUCHE_ECRAN, devis.conception_source)
        devis.refresh_from_db()
        self.assertEqual((devis.statut, devis.conception_source), ('envoye', {'version': 1}))

    def test_pointeur_change_entre_temps_jamais_ecrase(self):
        """Un suivi de la conception committe un nouveau pointeur (v2) après la lecture
        de l'instance (encore v1) : le marquage garde v2, jamais l'ancien pointeur."""
        from apps.ventes.conception.brouillons import CLE_RETOUCHE_ECRAN, marquer_retouche_ecran
        from apps.ventes.models import Devis
        devis = self._devis()
        Devis.objects.filter(pk=devis.pk).update(conception_source={'version': 2})
        self.assertEqual(devis.conception_source, {'version': 1})  # l'instance périmée
        self.assertTrue(marquer_retouche_ecran(devis, [('autre',)]))
        attendu = {'version': 2, CLE_RETOUCHE_ECRAN: True}
        self.assertEqual(devis.conception_source, attendu)
        devis.refresh_from_db()
        self.assertEqual(devis.conception_source, attendu)


class ReviserHybrideDesigneTests(TestCase):
    """R27-3 — « Réviser le devis » (atelier, ``sur_la_conception``) sur un devis ENVOYÉ à onduleur
    hybride Deye 5 kW + batterie, l'onduleur DÉSIGNÉ à la main (marqueur d'imposition de la
    version, sans batterie) : la recomposition refaisait l'imposition sans batterie et refusait
    (409 « … indiquez la capacité de la batterie … »), aucune version créée. Voulu : la batterie
    de la V1 reprise ; le devis envoyé intact au dirham près. Fabriques empruntées à l'appel."""

    _tcl = staticmethod(EnregistrerUneRetoucheCiTests._tcl)
    __getattr__ = EnregistrerUneRetoucheCiTests.__getattr__

    def setUp(self):
        EnregistrerUneRetoucheCiTests.setUp(self)

    def test_r27_3_la_v2_reprend_la_batterie_de_la_v1(self):
        from django.utils import timezone

        from apps.ventes.domain.composition_imposee import CLE_MARQUEUR
        from apps.ventes.models import ConceptionLead, Devis
        from apps.ventes.services import build_devis_auto

        company, lead = self._cas('res_batterie_avec')
        self._tcl()._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with self.captureOnCommitCallbacks(execute=True):
            v1 = build_devis_auto(lead=lead, user=user, company=company)
        hybride = Produit.objects.get(company=company, nom='Onduleur hybride Deye 5kW Monophasé')
        designations = [li.designation for li in v1.lignes.all()]
        self.assertIn(hybride.nom, designations)
        batterie = next(li.produit_id for li in v1.lignes.all() if 'atterie' in li.designation)
        version = ConceptionLead.objects.filter(company=company, lead_id=lead.pk).order_by('-version').first()
        blocs = dict(version.blocs or {})
        table = (version.valeurs or {}).get('avec') or next(iter((version.valeurs or {}).values()))
        blocs[CLE_MARQUEUR] = {'demande': {'onduleur_produit_id': hybride.pk,  # désigné à la main, sans batterie
                                           'nb_panneaux': table['nb_panneaux']['valeur'],
                                           'panneau_produit_id': next(li.produit_id for li in v1.lignes.all()
                                                                      if 'anneau' in li.designation)},
                               'produits': {}}
        # Les deux options rangées, comme au rejeu (l'hybride désigné sert l'option avec batterie).
        valeurs = {'sans': dict(table), 'avec': dict(table), **(version.valeurs or {})}
        ConceptionLead.objects.filter(pk=version.pk).update(blocs=blocs, valeurs=valeurs)
        Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now())

        def figes():  # le devis envoyé, au dirham près : ses lignes et ses montants rangés
            return (list(v1.lignes.order_by('ordre', 'pk').values_list(
                'designation', 'quantite', 'prix_unitaire', 'remise')),
                Devis.objects.filter(pk=v1.pk).values_list('remise_globale', 'total_affiche_range').get())
        avant = figes()
        reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % v1.pk,
                                       {'sur_la_conception': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        v2 = Devis.objects.get(pk=reponse.data['id'])
        self.assertIn(batterie, [li.produit_id for li in v2.lignes.all()])
        self.assertIn(hybride.pk, [li.produit_id for li in v2.lignes.all()])
        self.assertEqual(figes(), avant)


class ReviserSansPerdreUneLigneTests(TestCase):
    """Lot 90, A2 — « Réviser le devis » sur une conception qui a changé : la V2 perdait sans le dire les
    lignes que le vendeur avait ajoutées (provenance inconnue), et attendait la source météo en panne."""

    _tcl = staticmethod(EnregistrerUneRetoucheCiTests._tcl)
    __getattr__ = EnregistrerUneRetoucheCiTests.__getattr__

    def setUp(self):
        EnregistrerUneRetoucheCiTests.setUp(self)

    def _envoye_puis_conception_changee(self):
        from django.utils import timezone

        from apps.crm.models import Lead
        from apps.ventes.models import Devis, LigneDevis
        from apps.ventes.services import build_devis_auto

        company, lead = self._cas('res_batterie_avec')
        tcl = self._tcl()
        tcl._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with self.captureOnCommitCallbacks(execute=True):
            v1 = build_devis_auto(lead=lead, user=user, company=company)
        for ordre, (nom, prix) in enumerate((('Coffret parafoudre maison', 700), ('Smart Meter', 900)), 90):
            produit = ProduitFactory(company=company, nom=nom, prix_vente=Decimal(prix))
            LigneDevis.objects.create(devis=v1, produit=produit, designation=nom, quantite=Decimal('1.5'),
                                      prix_unitaire=produit.prix_vente, ordre=ordre)
        LigneDevis.objects.filter(devis=v1).update(ligne_composee=None)  # des lignes d'avant la provenance
        Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now(), conception_source=None)
        Lead.objects.filter(pk=lead.pk).update(
            facture_hiver=Decimal('3600'), roof_point={'lat': 33.5731, 'lng': -7.5898},
            gps_lat=Decimal('33.5731'), gps_lng=Decimal('-7.5898'))
        lead.refresh_from_db()
        self._relancer(lead, company, tcl._declencheur(
            'lead_entrees_modifiees', facture_hiver=(Decimal('1800'), Decimal('3600'))))
        return v1, user

    @staticmethod
    def _figes(devis):
        from apps.ventes.models import Devis
        return (list(devis.lignes.order_by('pk').values()), list(Devis.objects.filter(pk=devis.pk).values(
            'statut', 'remise_globale', 'total_affiche_range', 'etude_params', 'conception_source')))

    def test_lot90_reviser_garde_les_lignes_a_la_main_dit_le_reste_et_n_attend_la_meteo_qu_une_fois(self):
        import urllib.error
        from unittest import mock

        from django.core.cache import cache

        from apps.ventes.models import Devis

        v1, user = self._envoye_puis_conception_changee()
        avant, appels = self._figes(v1), []

        def panne(requete, timeout=None, **_):
            appels.append(timeout)
            raise urllib.error.HTTPError(getattr(requete, 'full_url', requete), 302, 'boucle', {}, None)
        cache.clear()
        with mock.patch('urllib.request.urlopen', panne), self.captureOnCommitCallbacks(execute=True):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % v1.pk,
                                           {'sur_la_conception': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        v2, bilan = Devis.objects.get(pk=reponse.data['id']), reponse.data['revision']
        noms = {li.designation: li for li in v2.lignes.all()}
        # (b) le coffret n'est pas décidé par la conception : gardé, au prix et à la quantité vendus.
        coffret = noms['Coffret parafoudre maison']
        self.assertEqual((coffret.quantite, coffret.prix_unitaire), (Decimal('1.5'), Decimal('700')))
        # Le Smart Meter ne sert que derrière un onduleur Huawei : retiré, et dit.
        self.assertNotIn('Smart Meter', noms)
        changees = {(li['designation'], li['variante']): (li['avant'], li['apres'])
                    for li in bilan['lignes_changees']}
        self.assertEqual(changees[('Smart Meter', '')], ('1.5', None))
        panneau = next(nom for nom in noms if 'anneau' in nom)
        self.assertEqual(changees[(panneau, '')], (
            str(int(v1.lignes.get(designation=panneau).quantite)), str(int(noms[panneau].quantite))))
        # Aucune ligne ne disparaît sans être dite.
        dites = {nom for nom, _option in changees}
        self.assertLessEqual({li.designation for li in v1.lignes.all()} - set(noms), dites)
        self.assertNotIn('Coffret parafoudre maison', dites)
        # (c) la source en panne n'est attendue qu'une fois, quelques secondes, et le bilan le dit.
        self.assertEqual(len(appels), 1, appels)
        self.assertLessEqual(appels[0], 6)
        self.assertTrue(bilan['simulation_a_relancer'])
        self.assertIn('Simulation à relancer', bilan['message_simulation'])
        self.assertEqual(self._figes(v1), avant)  # le devis envoyé, au bit près

    def _avec_nettoyage(self, envoye=True):
        """Un devis dont l'article « Installation », renommé, vend « Nettoyage des panneaux » × 2."""
        from django.utils import timezone

        from apps.ventes.models import Devis
        from apps.ventes.services import build_devis_auto

        company, lead = self._cas('res_batterie_avec')
        self._tcl()._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with self.captureOnCommitCallbacks(execute=True):
            v1 = build_devis_auto(lead=lead, user=user, company=company)
        article = Produit.objects.filter(company=company, nom='Installation').first() or ProduitFactory(
            company=company, nom='Installation', prix_vente=Decimal('600'))
        reponse = self._api(user).post('/api/django/ventes/devis-lignes/', {
            'devis': v1.pk, 'produit': article.pk, 'designation': 'Nettoyage des panneaux, 1re année',
            'quantite': '2', 'prix_unitaire': '600'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        if envoye:
            Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now())
        return Devis.objects.get(pk=v1.pk), user

    def test_lot90_un_nettoyage_des_panneaux_n_est_pas_un_panneau(self):
        from django.utils import timezone

        from apps.ventes.models import Devis, LigneDevis
        from apps.ventes.quote_engine.builder import build_quote_data

        v1, _user = self._avec_nettoyage(envoye=False)
        poses = sum(int(li.quantite) for li in v1.lignes.all() if li.designation.startswith('Panneau'))

        def imprime():
            donnees = build_quote_data(Devis.objects.get(pk=v1.pk))
            return donnees['nb_panneaux'], round(donnees['puissance_kwc'], 2)
        self.assertEqual(imprime(), (poses, round(poses * 0.55, 2)))
        LigneDevis.objects.filter(devis=v1, quantite=2, designation__startswith='Nettoyage').update(
            role_devis='panneau')  # un brouillon d'hier : le rôle rangé sur le seul mot « panneaux »
        self.assertEqual(imprime(), (poses, round(poses * 0.55, 2)))
        Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now())
        self.assertEqual(imprime(), (poses + 2, round((poses + 2) * 0.55, 2)))  # parti avant : inchangé

    def test_lot90_dry_run_n_ecrit_rien_et_liste_les_prestations_rangees_panneau(self):
        from io import StringIO
        from unittest import mock

        from django.core.management import call_command
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.ventes.models import Devis, LigneDevis

        devis, _user = self._avec_nettoyage(envoye=False)
        nettoyage = devis.lignes.get(designation__startswith='Nettoyage')

        def liste():
            sortie = StringIO()
            with CaptureQueriesContext(connection) as capture, self.captureOnCommitCallbacks() as en_file, \
                    mock.patch('celery.app.task.Task.apply_async') as tache:
                call_command('acal_dryrun_prestation_panneau', '--dry-run', stdout=sortie)
            self.assertEqual(en_file, [])
            tache.assert_not_called()
            for requete in capture.captured_queries:
                self.assertRegex(
                    requete['sql'], r'^(SELECT|DECLARE|FETCH|CLOSE|SET TRANSACTION READ ONLY|SAVEPOINT|RELEASE)')
            return sortie.getvalue()
        self.assertIn('brouillon : 0 devis, 0 ligne(s)', liste())  # les vrais panneaux ne sont pas listés
        LigneDevis.objects.filter(pk=nettoyage.pk).update(role_devis='panneau')
        avant = list(LigneDevis.objects.order_by('pk').values()), list(Devis.objects.order_by('pk').values())
        texte = liste()
        self.assertIn('%d | %s | brouillon | %d | 2' % (devis.pk, devis.reference, nettoyage.pk), texte)
        self.assertIn('brouillon : 1 devis, 1 ligne(s)', texte)
        self.assertNotIn(devis.client.nom, texte)
        self.assertEqual(
            (list(LigneDevis.objects.order_by('pk').values()), list(Devis.objects.order_by('pk').values())), avant)

    def test_d_acal_384_les_douze_barres_suivent_l_etude_horaire(self):
        """Lot 90, D-ACAL-384 — sans pose simulée, le PDF et la page du client répartissaient l'année selon le profil
        du pays : douze autres mois que l'étude heure par heure du même devis. Un devis envoyé avant la mise en
        service (ou tant que la clé manque) garde les siens ; l'année imprimée ne bouge pas."""
        from unittest import mock

        from django.utils import timezone

        from apps.ventes.models import Devis, ShareLink
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.productible import production_mensuelle
        from apps.ventes.quote_engine.residential import charts, render, renderer

        devis, _user = self._avec_nettoyage(envoye=False)
        devis.lignes.filter(designation__startswith='Nettoyage').delete()  # sa propre coupure change l'année
        lien = ShareLink.objects.create(devis=devis, company=devis.company)
        bloc = devis.etude_params['etude_horaire']
        etude = [m['production_kwh'] for m in bloc['mois']]
        pays = production_mensuelle(bloc['annuel']['production_kwh'])

        def lues():
            relu = Devis.objects.get(pk=devis.pk)
            with mock.patch.object(charts, 'production_mensuelle', wraps=charts.production_mensuelle) as barres:
                render.build_html(renderer._augment(build_quote_data(relu)))
            page = self.client.get('/api/django/ventes/proposal/%s/' % lien.token).json()
            return {'pdf': barres.call_args.args[0], 'page': page.get('monthly_production'),
                    'rangé': [m['production_kwh'] for m in relu.etude_params['etude_horaire']['mois']]}

        def verifier(attendus, sources):
            servies = lues()
            for source in sources:
                self.assertEqual(len(servies[source]), 12)
                for lu, attendu in zip(servies[source], attendus):
                    self.assertAlmostEqual(lu, attendu, delta=1, msg=source)
        self.assertGreater(max(abs(a - b) for a, b in zip(etude, pays)), 50)
        with mock.patch('apps.ventes.selectors_deploiement.instant_barres_de_la_pose', return_value=None) as cle:
            verifier(etude, ('pdf', 'rangé'))  # brouillon
            Devis.objects.filter(pk=devis.pk).update(statut='envoye', date_envoi=timezone.now())
            verifier(pays, ('pdf', 'page'))  # envoyé, clé absente
            cle.return_value = timezone.now() + timezone.timedelta(hours=1)
            verifier(pays, ('pdf', 'page'))  # envoyé avant la mise en service
            cle.return_value = timezone.now() - timezone.timedelta(days=1)
            verifier(etude, ('pdf', 'page', 'rangé'))  # envoyé après

    def test_lot90_un_devis_deja_parti_avec_nettoyage_garde_son_html_et_ses_garanties(self):
        """Lot 90, A42 — les garanties lisent le nom d'un item sans connaître le devis. L'étalon est le rendu de
        l'ancien code (aucune ligne n'est une prestation), en résidentiel et en pompage."""
        from django.utils import timezone

        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.builder import build_quote_data, empreinte_donnees_pdf
        from apps.ventes.quote_engine.generate_devis_premium import render_html_for
        from apps.ventes.utils.garanties import garanties_de_la_vente

        v1, _user = self._avec_nettoyage(envoye=False)
        Produit.objects.filter(company=v1.company).update(garantie_mois=None, garantie_production_mois=None)
        Produit.objects.filter(lignes_devis__devis=v1, nom='Installation').update(
            nom='Entretien panneaux', garantie_mois=84, garantie='7 ans')  # la seule durée d'un « panneau »

        def rendu(mode, hier):
            Devis.objects.filter(pk=v1.pk).update(mode_installation=mode)
            devis = Devis.objects.get(pk=v1.pk)
            if not hier:
                donnees = build_quote_data(devis)
                return (render_html_for(donnees) if mode == 'residentiel' else '', empreinte_donnees_pdf(donnees),
                        garanties_de_la_vente(devis))
            with self._regles_d_hier():
                return rendu(mode, False)
        for mode in ('residentiel', 'agricole'):
            with self.subTest(mode=mode):
                Devis.objects.filter(pk=v1.pk).update(statut='brouillon', date_envoi=None)
                brouillon = rendu(mode, hier=False)
                self.assertNotIn('7 ans', str(brouillon[2]))  # une prestation n'est plus la garantie des panneaux
                Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now())
                etalon, parti = rendu(mode, hier=True), rendu(mode, hier=False)
                self.assertIn('7 ans', str(etalon[2]))
                self.assertEqual(parti[2], etalon[2])
                self.assertEqual(parti[1], etalon[1])
                self.assertTrue(parti[0] == etalon[0], 'le HTML du devis déjà parti a changé')

    @contextlib.contextmanager
    def _regles_d_hier(self):
        """Le code d'avant C8 : aucun nom n'est celui d'une prestation."""
        from unittest import mock

        from apps.ventes.domain.catalogue import classer_produit
        classer_produit.cache_clear()
        with mock.patch('core.product_roles.est_prestation', return_value=False), \
                mock.patch('apps.ventes.domain.catalogue._est_prestation', return_value=False), \
                mock.patch('apps.ventes.solar_classification.est_prestation', return_value=False):
            yield
        classer_produit.cache_clear()

    def test_lot90_une_prestation_sans_role_range_actes_batterie_et_page_d_un_devis_deja_parti(self):
        """Lot 90, A50 — sans rôle rangé, les lecteurs du nom : puissance et prestations des actes de chantier,
        capacité batterie, matériel des cartes de la page. Déjà parti : la lecture d'hier ; brouillon : ni un
        panneau, ni la batterie que la ligne cite."""
        from django.utils import timezone

        from apps.documents.builders import _est_service
        from apps.ventes.horaire.batterie_lignes import capacite_batterie_du_devis
        from apps.ventes.models import Devis, LigneDevis
        from apps.ventes.offres_tailles import _materiel_du_devis
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.generate_devis_premium import render_html_for
        from apps.ventes.selectors_puissance import lignes_vendues_du_devis, puissance_des_lignes

        v1, _user = self._avec_nettoyage(envoye=False)
        ligne = LigneDevis.objects.get(devis=v1, designation__startswith='Nettoyage')
        # La puce « structure et pose » du PDF ne dépend que de cette ligne : une structure, aucune autre pose.
        LigneDevis.objects.filter(devis=v1, designation__iregex='install|pose').exclude(pk=ligne.pk).delete()
        LigneDevis.objects.create(devis=v1, produit=ligne.produit, designation='Structure acier', quantite=1,
                                  prix_unitaire=100, role_devis='structure_acier')

        def lus(designation):
            LigneDevis.objects.filter(pk=ligne.pk).update(designation=designation, produit=None, role_devis=None)
            devis = Devis.objects.get(pk=v1.pk)
            donnees = build_quote_data(devis)
            return (puissance_des_lignes(lignes_vendues_du_devis(devis), devis)[0],
                    _est_service(None, None, designation, devis), capacite_batterie_du_devis(devis),
                    _materiel_du_devis(devis, 'avec'), render_html_for(donnees), donnees['avec_bullets'])
        temoin = lus('Transport')
        self.assertGreater(temoin[2], 0)
        for designation in ('Installation des panneaux', 'Pose et installation panneaux + batterie 5 kWh'):
            with self.subTest(designation=designation):
                Devis.objects.filter(pk=v1.pk).update(statut='brouillon', date_envoi=None)
                brouillon = lus(designation)
                self.assertEqual(brouillon[:3], temoin[:3])
                Devis.objects.filter(pk=v1.pk).update(statut='envoye', date_envoi=timezone.now())
                with self._regles_d_hier():
                    etalon = lus(designation)
                parti = lus(designation)
                self.assertEqual(parti[:4] + parti[5:], etalon[:4] + etalon[5:])
                puce = 'Structures + installation complète'  # « pose » la donnait déjà ; « installation », non
                self.assertEqual((puce in brouillon[5], puce in etalon[5]), (True, designation.startswith('Pose')))
                self.assertTrue(parti[4] == etalon[4], 'le HTML du devis déjà parti a changé')
                self.assertNotEqual(etalon[:2], brouillon[:2])

    def test_lot90_a52_les_quatre_lecteurs_de_batterie_changent_de_classe_jamais_de_chiffre(self):
        """Lot 90, A52 — un cas par lecteur recapturé dans ``split_eh_bat`` : la prestation passe de « panneau » à son
        travail sur un brouillon, reste « panneau » sur un devis déjà parti, et n'entre jamais dans la batterie."""
        from django.utils import timezone

        from apps.ventes.domain.role_ligne import role_de_ligne
        from apps.ventes.horaire import batterie_lignes as lecteurs
        from apps.ventes.models import Devis, LigneDevis

        v1, _user = self._avec_nettoyage(envoye=False)
        ligne = LigneDevis.objects.get(devis=v1, designation__startswith='Nettoyage')
        cas = (
            (lecteurs.capacite_batterie_du_devis, 'Pose et installation panneaux + batterie 5 kWh', 'installation'),
            (lecteurs.banque_batterie_du_devis, "Main d'oeuvre pose panneaux et batterie 10 kWh", None),
            (lambda devis: lecteurs.puissances_batterie_des_lignes(list(devis.lignes.all()), devis=devis),
             'Transport des panneaux et de la batterie', 'transport'),
            (lambda devis: lecteurs.rendement_batterie_des_lignes(list(devis.lignes.all())),
             'Maintenance panneaux et batterie', None))

        def lu(lecteur, designation, **etat):
            Devis.objects.filter(pk=v1.pk).update(**etat)
            LigneDevis.objects.filter(pk=ligne.pk).update(designation=designation, produit=None, role_devis=None)
            devis = Devis.objects.get(pk=v1.pk)
            return role_de_ligne(devis.lignes.get(pk=ligne.pk), designation, devis=devis), lecteur(devis)
        brouillon = {'statut': 'brouillon', 'date_envoi': None}
        envoye = {'statut': 'envoye', 'date_envoi': timezone.now()}
        for lecteur, designation, role in cas:
            with self.subTest(designation=designation):
                _role, sans_elle = lu(lecteur, 'Transport', **brouillon)
                self.assertTrue(sans_elle)
                self.assertEqual(lu(lecteur, designation, **brouillon), (role, sans_elle))
                with self._regles_d_hier():
                    self.assertEqual(lu(lecteur, designation, **brouillon), ('panneau', sans_elle))
                    etalon = lu(lecteur, designation, **envoye)
                self.assertEqual(etalon[0], 'panneau')
                self.assertEqual(lu(lecteur, designation, **envoye), etalon)

    def test_lot90_un_vrai_panneau_reste_un_panneau_une_prestation_jamais_une_batterie(self):
        from apps.ventes.domain.catalogue import classer_produit
        attendus = {'Module Jinko 550 W garantie maintenance': 'panneau',
                    'Fourniture et pose de panneaux photovoltaïques': 'panneau',
                    'Module PV Jinko 550W (pose comprise)': 'panneau', 'Nettoyage des panneaux': None,
                    'Pose et installation panneaux + batterie': 'installation', 'Batterie Deye 5 kWh': 'batterie',
                    'Transport des panneaux et de la batterie': 'transport'}
        self.assertEqual({nom: classer_produit(nom) for nom in attendus}, attendus)

    def test_lot90_a61_un_panneau_qui_parle_d_entretien_reste_un_panneau(self):
        """Lot 90, A61 — sans puissance dans son nom, un vrai panneau devenait une prestation."""
        from apps.ventes.domain.catalogue import classer_produit
        panneaux = (  # les sept premiers : les noms du critique, « panneau » sur main
            'Panneau solaire Jinko Tiger Neo, entretien offert', 'Panneau solaire bifacial sans maintenance',
            'Panneau photovoltaïque monocristallin - entretien facile',
            'Panneau solaire Longi Hi-MO 6 (visite technique offerte)',
            'Panneaux solaires Canadian Solar - maintenance incluse 2 ans',
            'Module photovoltaïque bifacial maintenance réduite', 'Kit installation solaire 3 kWc : 6 panneaux',
            "Panneaux solaires et main d'œuvre", 'Panneau solaire, installation et maintenance comprises',
            'Sans entretien : panneau solaire noir', 'Fourniture et entretien de panneaux solaires')
        prestations = ('Nettoyage des panneaux', 'Nettoyage panneaux, 1re année', 'Entretien panneau 550 W',
                       'Installation de panneaux solaires 6 kWc', 'Installation panneaux + maintenance',
                       'Pose de panneaux solaires', 'Dépose et repose des panneaux', 'Livraison panneaux sur site',
                       'Visite annuelle des panneaux sans nettoyage')
        for noms, attendu in ((panneaux, True), (prestations, False)):
            for nom in noms:
                with self.subTest(nom=nom):
                    self.assertEqual(classer_produit(nom) == 'panneau', attendu)

    def test_lot90_a63_meme_reponse_que_le_produit_soit_charge_ou_non(self):
        """Lot 90, A63 — ligne rangée « panneau » sur un article de service, renommée « Nettoyage annuel » : une
        prestation dans les deux cas ; un vrai panneau n'ouvre jamais son produit."""
        from apps.ventes.domain.classe_ligne import role_range, vend_une_prestation
        from apps.ventes.models import Devis, LigneDevis

        v1, _user = self._avec_nettoyage(envoye=False)
        ligne = LigneDevis.objects.get(devis=v1, designation__startswith='Nettoyage')
        for designation in ('Nettoyage annuel', 'Forfait de la 1re année'):
            LigneDevis.objects.filter(pk=ligne.pk).update(designation=designation, role_devis='panneau')
            lues = [LigneDevis.objects.get(pk=ligne.pk), LigneDevis.objects.select_related('produit').get(pk=ligne.pk)]
            with self.subTest(designation=designation):
                self.assertEqual([(vend_une_prestation(li), role_range(li)) for li in lues], [(True, None)] * 2)
        ligne.delete()
        devis = Devis.objects.get(pk=v1.pk)
        with self.assertNumQueries(1):
            [vend_une_prestation(li) for li in devis.lignes.all()]

    def test_lot90_a65_un_panneau_renomme_est_compte_par_l_etude_economique(self):
        """Lot 90, A65 — un vrai panneau dont la LIGNE s'appelle « Entretien inclus » compte dans l'étude C&I comme
        sur le devis ; un devis déjà parti garde les mots-clés d'hier."""
        from django.utils import timezone

        from apps.ventes.economie_ci import lignes_pour_economie_ci
        from apps.ventes.models import Devis, LigneDevis
        from testkit.time import frozen

        v1, _user = self._avec_nettoyage(envoye=False)
        ligne = next(li for li in v1.lignes.all() if li.designation.startswith('Panneau'))
        Produit.objects.filter(pk=ligne.produit_id).update(role_devis='', categorie=None)

        def panneaux(**etat):
            Devis.objects.filter(pk=v1.pk).update(**etat)
            return sum(li['quantite'] for li in lignes_pour_economie_ci(Devis.objects.get(pk=v1.pk)) if li['panneau'])
        for role in ('panneau', None):
            LigneDevis.objects.filter(pk=ligne.pk).update(designation='Entretien inclus', role_devis=role)
            with self.subTest(role=role), frozen('2026-12-27 10:00:00'):
                self.assertEqual(panneaux(statut='brouillon', date_envoi=None), float(ligne.quantite))
                parti = {'statut': 'envoye', 'date_envoi': timezone.now()}
                self.assertEqual(panneaux(**parti), 2.0)  # le seul nettoyage

    def test_lot90_a65_la_structure_pour_panneaux_suit_sa_regle_jamais_le_compte(self):
        """Lot 90, A65 — « Structure de montage pour panneaux » est la structure du devis : une par panneau au sol,
        zéro en affleurant ; elle n'est ni un panneau ni un travail. Un devis déjà parti garde sa lecture."""
        from django.utils import timezone

        from apps.ventes.domain.catalogue import classer_produit
        from apps.ventes.domain.pipeline import _reecrire_quantites_soeurs
        from apps.ventes.models import Devis

        structures = ('Structure de montage pour panneaux', 'Structure aluminium pour pose de panneaux')
        self.assertEqual([classer_produit(nom) for nom in structures], ['structure'] * 2)
        self.assertEqual([classer_produit(nom) for nom in (
            'Pose de la structure et des panneaux', 'Installation de panneaux sur structure')], [None, 'installation'])
        v1, _user = self._avec_nettoyage(envoye=False)

        def reecrite(affleurants, **etat):
            Devis.objects.filter(pk=v1.pk).update(**etat)
            specs = [{'designation': nom, 'quantite': '3'} for nom in structures]
            _reecrire_quantites_soeurs(specs, 10, affleurants, devis=Devis.objects.get(pk=v1.pk))
            return [spec['quantite'] for spec in specs]
        self.assertEqual(reecrite(0, statut='brouillon', date_envoi=None), ['10', '10'])
        self.assertEqual(reecrite(10), ['0', '0'])
        parti = {'statut': 'envoye', 'date_envoi': timezone.now()}
        with self._regles_d_hier():
            hier = reecrite(10, **parti)
        self.assertEqual(reecrite(10, **parti), hier)
        self.assertNotEqual(hier, ['0', '0'])

    def test_lot90_reviser_un_devis_avec_nettoyage_garde_les_panneaux(self):
        from apps.ventes.models import Devis

        v1, user = self._avec_nettoyage()
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % v1.pk,
                                           {'sur_la_conception': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        v2 = Devis.objects.get(pk=reponse.data['id'])
        self.assertEqual(reponse.data['revision']['lignes_changees'], [])
        self.assertEqual({li.designation: li.quantite for li in v2.lignes.all()},
                         {li.designation: li.quantite for li in v1.lignes.all()})
        self.assertEqual([reponse.data['revision'][cle] for cle in ('total_ttc_avant', 'total_ttc_apres')],
                         ['%.2f' % v1.total_ttc] * 2)
        with self.captureOnCommitCallbacks(execute=True):  # C10 : la version révisée part
            envoi = self._api(user).post('/api/django/ventes/devis/%d/share-link/' % v2.pk,
                                         {'envoi': True}, format='json')
        self.assertEqual(envoi.status_code, 200, envoi.data)
        v2.refresh_from_db()
        self.assertEqual(v2.statut, 'envoye')

    def test_lot90_calepinage_occupe_aucune_version_creee(self):
        from unittest import mock

        from apps.ventes.models import Devis

        v1, user = self._envoye_puis_conception_changee()
        with mock.patch('apps.calepinage.services.liens.verrouiller_calepinage_du_devis', return_value=False):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % v1.pk,
                                           {'sur_la_conception': True}, format='json')
        self.assertEqual((reponse.status_code, reponse.data['code']), (409, 'calepinage_occupe'))
        self.assertFalse(Devis.objects.filter(version_parent=v1).exists())

    def test_lot90_lignes_changees_par_option(self):
        from apps.ventes.domain.revision_lignes import lignes_changees

        company = CompanyFactory()
        v1, v2 = DevisFactory(company=company), DevisFactory(company=company)
        for devis, lignes in ((v1, (('Batterie', 2, 'avec'), ('Socles', 4, ''), ('Pose', 1, ''))),
                              (v2, (('Batterie', 1, 'avec'), ('Socles', 4, 'sans'), ('Socles', 6, 'avec'),
                                    ('Pose', 1, 'sans'), ('Pose', 1, 'avec'), ('Câble', 60, '')))):
            for nom, quantite, variante in lignes:
                devis.lignes.create(designation=nom, quantite=quantite, prix_unitaire=1, variante=variante)

        def dites():
            return [tuple(li[cle] for cle in ('designation', 'avant', 'apres', 'prix_avant', 'prix_apres', 'variante'))
                    for li in lignes_changees(v1, v2)]
        quantites = [('Batterie', '2', '1', '1.00', '1.00', 'avec'), ('Socles', '4', '6', '1.00', '1.00', 'avec')]
        cable = ('Câble', None, '60', None, '1.00', '')
        self.assertEqual(dites(), [*quantites, cable])
        # C11 : même quantité, autre prix (dans une option), puis une remise de ligne : dits aussi.
        v2.lignes.filter(designation='Pose', variante='avec').update(prix_unitaire=3)
        self.assertEqual(dites(), [*quantites, ('Pose', '1', '1', '1.00', '3.00', 'avec'), cable])
        v2.lignes.filter(designation='Pose').update(prix_unitaire=2, remise=25)
        self.assertEqual(dites(), [*quantites, ('Pose', '1', '1', '1.00', '1.50', ''), cable])

    def test_lot90_contredite_par_le_role_ou_la_fiche_avant_le_nom(self):
        """Lot 90, C3 — « Onduleur … SUN2000-8KTL-M1 » et « … Powerwall 10 kWh » ne disent pas leur classe par leur
        nom : à côté du matériel décidé, la version 2 vendait deux onduleurs et deux batteries."""
        from apps.stock.models import Categorie, FicheTechnique
        from apps.ventes.domain.revision_lignes import garder_les_lignes_non_decidees

        company = CompanyFactory()
        devis = DevisFactory(company=company)
        for rang, nom in enumerate(('Onduleur réseau Huawei 10kW Triphasé', 'Batterie Dyness 10 kWh')):
            devis.lignes.create(designation=nom, quantite=1, prix_unitaire=1, ordre=rang,
                                produit=ProduitFactory(company=company, nom=nom))

        def produit(nom, fiche=None, type_equipement=None, **champs):
            if type_equipement:
                champs['categorie'] = Categorie.objects.create(company=company, nom=nom,
                                                               type_equipement=type_equipement)
            cree = ProduitFactory(company=company, nom=nom, **champs)
            if fiche:
                FicheTechnique.objects.update_or_create(
                    produit=cree, defaults={'company': company, 'type_fiche': fiche})
            return Produit.objects.get(pk=cree.pk)

        def gardees(designation, article=None):
            devis.lignes.filter(ordre__gt=1).delete()
            ancien = DevisFactory(company=company)
            ancien.lignes.create(designation=designation, quantite=1, prix_unitaire=1, produit=article)
            gardees = garder_les_lignes_non_decidees(devis, list(ancien.lignes.select_related('produit')))
            return [nom for nom, _double in gardees]
        sun, wall = 'Onduleur Huawei SUN2000-8KTL-M1', 'Tesla Powerwall 10 kWh'
        for nom, article in (
                (sun, produit(sun, role_devis='onduleur_reseau')), (sun, produit(sun + ' b', fiche='onduleur')),
                (sun, produit(sun + ' c', type_equipement='onduleur')), (sun, produit(sun + ' d')), (sun, None),
                (wall, produit(wall, role_devis='batterie')), (wall, produit(wall + ' b', fiche='batterie')),
                (wall, produit(wall + ' c', type_equipement='batterie')), (wall, None)):
            with self.subTest(nom=nom, article=getattr(article, 'nom', None)):
                self.assertEqual(gardees(nom, article), [])
        # Le rôle prime aussi dans l'autre sens : un coffret nommé d'après la batterie qu'il protège reste.
        coffret = produit('Coffret pour batterie', role_devis='accessoires')
        self.assertEqual(gardees('Coffret pour batterie', coffret), ['Coffret pour batterie'])

    def _recompose_un_brouillon_ancien(self, cas):
        """Un brouillon automatique du marché de ``cas``, ses lignes sans provenance, deux ajouts du vendeur et un
        matériel décidé que la conception ne vend plus, recomposé comme « Réviser » / « Mettre à jour »."""
        from apps.ventes.conception.brouillons import _recomposer_par_la_decision
        from apps.ventes.models import ConceptionLead, Devis
        from apps.ventes.services import build_devis_auto

        company, lead = self._cas(cas)
        self._tcl()._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        with self.captureOnCommitCallbacks(execute=True):
            devis = build_devis_auto(lead=lead, user=user, company=company)
        composees = sorted(devis.lignes.values_list('designation', 'quantite', 'variante'))
        retire = {'role_pompage': 'pompe'} if cas.startswith('agr') else {'role_ci': 'onduleur_string_tri'}
        for ordre, (nom, champs) in enumerate((('Gravier de propreté', {}), ('Ancien matériel XZ-9', retire)), 90):
            article = ProduitFactory(company=company, nom=nom, prix_vente=Decimal('700'), **champs)
            devis.lignes.create(produit=article, designation=nom, quantite=Decimal('1.5'),
                                prix_unitaire=Decimal('700'), ordre=ordre)
        devis.lignes.create(designation='Remise en état du mur', quantite=1, prix_unitaire=Decimal('300'), ordre=95)
        devis.lignes.update(ligne_composee=None)
        version = ConceptionLead.objects.filter(company=company, lead_id=lead.pk).order_by('-version').first()
        devis = Devis.objects.get(pk=devis.pk)
        avertissements = _recomposer_par_la_decision(devis, version, user)
        return composees, Devis.objects.get(pk=devis.pk), avertissements

    def _ligne_inconnue_gardee(self, cas):
        composees, devis, avertissements = self._recompose_un_brouillon_ancien(cas)
        ajouts = {'Gravier de propreté': Decimal('1.5'), 'Remise en état du mur': Decimal('1')}
        lignes = list(devis.lignes.all())
        self.assertEqual({li.designation: li.quantite for li in lignes if li.designation in ajouts}, ajouts)
        self.assertEqual(sorted((li.designation, li.quantite, li.variante) for li in lignes
                                if li.designation not in ajouts), composees)  # rien en double, l'ancien matériel parti
        self.assertEqual(avertissements, ['%s : ligne hors conception, gardée' % nom for nom in ajouts])

    def test_lot90_ligne_inconnue_gardee_commercial(self):
        self._ligne_inconnue_gardee('ci_commercial_deux_options')

    def test_lot90_ligne_inconnue_gardee_industriel(self):
        self._ligne_inconnue_gardee('ci_industriel')

    def test_lot90_ligne_inconnue_gardee_agricole(self):
        self._ligne_inconnue_gardee('agr_pompe_courbe')

    def _reviser_avec(self, cas, ajouts, catalogue=(), *, retouche=False, sur_la_conception=True, pose=None):
        """« Réviser » par la route, sur un devis envoyé du marché de ``cas`` où ``ajouts`` (``{nom: champs du produit,
        dont ``fiche``}``) sont des lignes déjà là, de provenance inconnue ; ``catalogue`` : les
        articles que la composition trouve en plus ; ``retouche`` : les quantités d'``ajouts`` sont tapées à la main ;
        ``pose`` : le document de pose que le devis porte.
        Rend le devis révisé et son bilan."""
        from django.utils import timezone

        from apps.stock.models import FicheTechnique
        from apps.ventes.models import Devis
        from apps.ventes.services import build_devis_auto

        company, lead = self._cas(cas)
        self._tcl()._reglages_de_la_societe(company)
        user = self._utilisateur(company)
        for nom in catalogue:
            ProduitFactory(company=company, nom=nom, prix_vente=Decimal('1500'))
        with self.captureOnCommitCallbacks(execute=True):
            devis = build_devis_auto(lead=lead, user=user, company=company)
        for ordre, (nom, champs) in enumerate(ajouts.items(), 90):
            fiche = (champs := dict(champs)).pop('fiche', None)
            article = company.produits.filter(
                nom=champs.get('nom', '')).first() or ProduitFactory(
                company=company, **{'nom': nom, 'prix_vente': Decimal('700'), **champs})
            if fiche:
                FicheTechnique.objects.update_or_create(produit=article, defaults={'company': company, **fiche})
            devis.lignes.create(produit=article, designation=nom, quantite=1, prix_unitaire=Decimal('700'), ordre=ordre)
        devis.lignes.update(ligne_composee=None)
        devis.lignes.filter(designation__in=ajouts).update(quantite_manuelle=retouche)
        Devis.objects.filter(pk=devis.pk).update(statut='envoye', date_envoi=timezone.now(), conception_source=None,
                                                 roof_layout=pose)
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % devis.pk,
                                           {'sur_la_conception': sur_la_conception}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        return Devis.objects.get(pk=reponse.data['id']), reponse.data['revision']

    def test_lot90_pompage_ni_onduleur_ni_batterie_ni_accessoire_de_batterie_garde(self):
        """Lot 90, C6 — une composition de pompage n'a ni onduleur ni batterie : l'ancienne ligne part et c'est dit,
        quel que soit le champ qui porte le rôle. Mutant : ``role_ci`` jamais lu en agricole ⇒ gardées."""
        retirees = {
            'Boîtier de contrôle haute tension Deye BOS-B-PDU-2-A': {'role_ci': 'boitier_batterie_ht'},
            'Rack et câblage de puissance Deye BOS-B Pro': {'role_ci': 'rack_batterie_ht'},
            'Ancien matériel XZ-9': {'role_ci': 'onduleur_string_tri'}, 'Stockage XZ-10': {'role_ci': 'batterie_ci'},
            'Coffret pour batterie': {'role_devis': 'accessoires'}}
        devis, bilan = self._reviser_avec('agr_pompe_courbe', {**retirees, 'Gravier de propreté': {}})
        noms = set(devis.lignes.values_list('designation', flat=True))
        self.assertEqual(noms & {*retirees, 'Gravier de propreté'}, {'Gravier de propreté'})
        dites = {li['designation']: (li['avant'], li['apres']) for li in bilan['lignes_changees']}
        self.assertEqual({nom: dites.get(nom) for nom in retirees}, dict.fromkeys(retirees, ('1', None)))

    def test_d_acal_387_l_ancienne_ligne_qui_fait_double_part_et_c_est_dit(self):
        """Lot 90, D-ACAL-387 — à la révision qui recompose, « Coffret… » et « Main d'oeuvre… » partent (sans rôle,
        à fiche « protection » ou classés), dites avec leur prix et la ligne composée ; ce qui ne ressemble à rien
        de composé reste ; le total est la somme de ce qui reste."""
        from django.db import transaction

        from apps.ventes.domain.modifiabilite import ttc_du_devis

        coffret, pose, transport = 'Coffret de protection AC/DC', "Main d'oeuvre et pose", 'Livraison sur site'
        tableau, installation = 'Tableau De Protection AC/DC', 'Installation'
        restent = {'Gravier de propreté': {}, 'Nettoyage des panneaux': {}, transport: {}}
        for cas, champs in (('sans rôle', ({}, {})), ('fiche', ({'fiche': {'type_fiche': 'protection'}}, {})),
                            ('classés', ({'role_devis': 'accessoires'}, {'role_devis': 'installation'})),
                            ('L92K-1', ({'nom': 'Coffret DC 2 strings'}, {}))):  # un nombre de chaînes est un calibre
            with self.subTest(cas=cas), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', {
                    coffret: champs[0], pose: champs[1], **restent}, (tableau, installation))
                lignes = {li.designation: li for li in devis.lignes.all()}
                attendues = {tableau, installation, *restent}
                self.assertEqual(set(lignes) & {coffret, pose, *attendues}, attendues)
                self.assertEqual({li['designation']: (li['apres'], li['prix_avant'], li['motif'])
                                  for li in bilan['lignes_changees'] if li['motif']}, {
                    nom: (None, '700.00', 'retirée : faisait double avec « %s »' % double)
                    for nom, double in ((coffret, tableau), (pose, installation))})
                self.assertFalse([n for n in bilan['non_appliquees'] if 'faire double' in n['raison']])
                self.assertIn('Gravier de propreté : ligne hors conception, gardée',
                              [n['raison'] for n in bilan['non_appliquees']])
                self.assertEqual(bilan['total_ttc_apres'], '%.2f' % ttc_du_devis(devis))
                self.assertAlmostEqual(devis.total_ht, sum(  # à l'arrondi du TTC à la centaine près
                    li.quantite * li.prix_unitaire for li in lignes.values() if li.variante != 'sans'), delta=100)
                transaction.set_rollback(True)

    def test_lot92_un_toit_incline_affleurant_garde_son_kit_a_la_revision(self):
        """Lot 92, U4 (D-ACAL-39) — la révision d'un toit en pente à panneaux affleurants remplaçait le kit par des
        structures et des socles de terrasse. Le kit suit les panneaux, même à un autre compte que la pose ; une pose
        sur châssis garde structures et socles."""
        from django.db import transaction

        kit = 'Kit fixation toiture'
        for affleurant in (True, False):
            with self.subTest(affleurant=affleurant), transaction.atomic():
                devis, _bilan = self._reviser_avec(
                    'res_batterie_avec', {kit: {}}, ('Structures acier', 'Socles'),
                    pose={'zones': [{'id': 'A', 'geometry': {'count': 3, 'flush': affleurant}}]})
                panneaux = sum(li.quantite for li in devis.lignes.all() if li.designation.startswith('Panneau'))
                self.assertGreater(panneaux, 3)
                fixation = {li.designation: li.quantite for li in devis.lignes.all()
                            if re.match('Structure|Socle|Kit fixation', li.designation) and li.quantite}
                if affleurant:
                    self.assertEqual(fixation, {kit: panneaux})
                else:
                    self.assertEqual(sorted(n.split()[0] for n in fixation), ['Kit', 'Socles', 'Structures'])
                transaction.set_rollback(True)

    def test_lot91_seul_un_nom_qui_ne_dit_que_son_genre_est_retire(self):
        """Lot 91 (D-ACAL-387) — un mot commun suffisait à RETIRER du travail vendu (« Pose d'un garde-corps »). Par la
        route : ce qui nomme autre chose reste, signalé ; l'entretien reste sans faux avis ; une option reste."""
        from django.db import transaction

        from apps.ventes.domain.modifiabilite import ttc_du_devis

        tableau, pose = 'Tableau De Protection AC/DC', 'Installation'
        signales = {"Pose d'un garde-corps": pose, "Pose d'une borne de recharge": pose, 'Montage échafaudage': pose,
                    'Grille de protection anti-oiseaux': tableau, 'Installation, entretien compris': pose}
        muets = ("Contrat annuel de nettoyage de l'installation", 'Maintenance du tableau de protection')
        partent = ('Coffret de protection AC/DC', "Main d'oeuvre et pose", 'Coffret de protection AC/DC 63A')
        champs = {tableau: {'fiche': {'type_fiche': 'protection'}}, pose: {'role_devis': 'installation'}}
        for classes in (False, True):  # sans rôle ni fiche, puis l'article classé comme la ligne composée
            ajouts = {nom: champs[double] if classes else {} for nom, double in (
                *signales.items(), *dict.fromkeys(muets, pose).items(),
                *zip(partent, (tableau, pose, tableau), strict=True))}
            with self.subTest(classes=classes), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', ajouts, (tableau, pose))
                lignes = {li.designation: li for li in devis.lignes.all()}
                self.assertEqual(set(lignes) & set(ajouts), {*signales, *muets})
                self.assertEqual({li['designation'] for li in bilan['lignes_changees'] if li['motif']}, set(partent))
                self.assertEqual(sorted(n['raison'] for n in bilan['non_appliquees'] if 'faire double' in n['raison']),
                                 sorted('%s : gardée, à vérifier : peut faire double avec « %s »' % paire
                                        for paire in signales.items()))
                self.assertEqual(sum(lignes[nom].prix_unitaire for nom in {*signales, *muets}), Decimal('4900'))
                self.assertEqual(bilan['total_ttc_apres'], '%.2f' % ttc_du_devis(devis))
                self.assertAlmostEqual(devis.total_ht, sum(  # à l'arrondi du TTC à la centaine près
                    li.quantite * li.prix_unitaire for li in lignes.values() if li.variante != 'sans'), delta=100)
                transaction.set_rollback(True)

    def test_lot91_n1_le_double_est_dit_quel_que_soit_l_article_porteur(self):
        """Lot 91, N1 (L90I-3) — « Main d'oeuvre et pose » vendue sous l'article de suivi restait à côté
        d'« Installation » sans un mot : le rôle de l'article cachait ce que dit la ligne. Par la route."""
        from django.db import transaction

        pose, tableau, transport = 'Installation', 'Tableau De Protection AC/DC', 'Transport'
        suivi = 'Suivi journalier, maintenance chaque 12 mois pendant 2 ans'
        ajoutees = {"Main d'oeuvre et pose": pose, 'Protection anti-oiseaux': tableau,
                    'Installation borne de recharge': pose, 'Transport de gravats': transport}
        for porteur in ({'nom': suivi}, {'nom': suivi, 'role_devis': 'suivi'}, {'nom': suivi, 'role_devis': 'panneau'},
                        {'nom': 'Câble solaire 6 mm²', 'role_devis': 'cable_dc'}):
            with self.subTest(porteur=porteur), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', dict.fromkeys(ajoutees, porteur),
                                                  (tableau, pose, transport))
                noms = list(devis.lignes.filter(designation__in=ajoutees).values_list('designation', flat=True))
                self.assertEqual(sorted(noms), sorted(ajoutees))
                self.assertEqual(sorted(n['raison'] for n in bilan['non_appliquees'] if 'faire double' in n['raison']),
                                 sorted('%s : gardée, à vérifier : peut faire double avec « %s »' % paire
                                        for paire in ajoutees.items()))
                transaction.set_rollback(True)
        # La ligne qui nomme un matériel, ou qui reprend son article, reste jugée sur l'article.
        from types import SimpleNamespace as N

        from apps.ventes.domain.revision_lignes import _genre_du_nom_seul
        for nom, article, rang in (("Main d'oeuvre et pose", 'Câble 6 mm²', 1),
                                   ('Structure de montage', 'Rail alu', None),
                                   ('Kit de montage', 'Kit de fixation', None),
                                   ('Rails de montage', 'Structure acier galva', None),
                                   ('Support de montage', 'Kit toiture', None),
                                   ('Fixation et pose sur toiture', 'Structure acier galva', None)):
            self.assertEqual(_genre_du_nom_seul(N(designation=nom, produit=N(nom=article)), 'structure'), rang, nom)

    def test_lot92_critique_une_fixation_de_montage_part_avec_l_ancienne_structure(self):
        """Critique du lot 92 — « Rails de montage », « Support de montage » ou « Fixation et pose… » sous un article de
        structure restaient à côté de la nouvelle structure, prises pour de la main d'œuvre. Par la route."""
        ajoutees = ('Rails de montage', 'Support de montage', 'Fixation et pose sur toiture')
        article = {'nom': 'Structure acier galva', 'role_devis': 'structure_acier'}
        devis, bilan = self._reviser_avec('res_batterie_avec', dict.fromkeys(ajoutees, article),
                                          ('Installation', 'Structures acier'))
        self.assertFalse(devis.lignes.filter(designation__in=ajoutees).exists())
        self.assertFalse([n for n in bilan['non_appliquees'] if 'montage' in n['raison'] or 'Fixation' in n['raison']])

    def test_lot93_une_fixation_sans_role_fait_double_avec_le_kit_jamais_avec_la_pose(self):
        """Lot 93, P2 (D-ACAL-387) — « Rails de montage » vendue sous un article sans rôle restait à côté du kit et
        l'avis nommait « Installation ». Recomposée, elle part, dite avec le kit ; gardée (quantités retouchées ou
        version copiée), l'avis nomme la structure. Un support qui dit autre chose reste."""
        from django.db import transaction

        kit, rails, autre = 'Kit fixation toiture', 'Rails de montage', 'Support pour écran de suivi'
        pose = {'zones': [{'id': 'A', 'geometry': {'count': 3, 'flush': True}}]}
        for article in ({}, {'nom': kit}):
            with self.subTest(article=article), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', {rails: article, autre: {}},
                                                  (kit, 'Installation'), pose=pose)
                noms = set(devis.lignes.values_list('designation', flat=True))
                self.assertEqual(noms & {kit, rails, autre}, {kit, autre})
                self.assertEqual({li['designation']: li['motif'] for li in bilan['lignes_changees'] if li['motif']},
                                 {rails: 'retirée : faisait double avec « %s »' % kit})
                transaction.set_rollback(True)
        for etat in ({'retouche': True}, {'sur_la_conception': False}):
            with self.subTest(etat=etat), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', {rails: {}},
                                                  (kit, 'Installation', 'Structures acier'), **etat)
                self.assertEqual([n['raison'] for n in bilan['non_appliquees'] if 'faire double' in n['raison']],
                                 ['%s : gardée, à vérifier : peut faire double avec « Structures acier »' % rails])
                transaction.set_rollback(True)

    def test_lot93_le_devis_envoye_ou_signe_reste_tel_quel_quand_sa_revision_retire_une_ligne(self):
        """Lot 93, P2 — la ligne en double ne part QUE de la nouvelle version, un brouillon : le devis envoyé, et le
        devis signé, gardent chaque ligne, prix, total, statut et date. Le bilan dit le prix retiré et les totaux."""
        from unittest import mock

        from django.db import transaction

        from apps.ventes.conception import brouillons
        from apps.ventes.models import Devis, LigneDevis

        kit, rails = 'Kit fixation toiture', 'Rails de montage'
        pose = {'zones': [{'id': 'A', 'geometry': {'count': 3, 'flush': True}}]}
        reviser, photos = brouillons.reviser_et_dire, []

        def photo(pk):
            devis = Devis.objects.get(pk=pk)
            return ({'statut': devis.statut, 'total_ht': devis.total_ht, 'total_ttc': devis.total_ttc,
                     **Devis.objects.filter(pk=pk).values('date_envoi', 'date_acceptation', 'etude_params',
                                                          'roof_layout', 'remise_globale').get()},
                    list(LigneDevis.objects.filter(devis_id=pk).order_by('pk').values()))

        for statut in ('envoye', 'accepte'):
            def depuis_ce_statut(ancien, *args, **options):
                Devis.objects.filter(pk=ancien.pk).update(statut=statut)
                ancien.refresh_from_db()
                photos[:] = [ancien.pk, photo(ancien.pk)]
                return reviser(ancien, *args, **options)

            with self.subTest(statut=statut), transaction.atomic(), \
                    mock.patch.object(brouillons, 'reviser_et_dire', depuis_ce_statut):
                nouveau, bilan = self._reviser_avec('res_batterie_avec', {rails: {}}, (kit, 'Installation'), pose=pose)
                ancien, avant = photos
                self.assertEqual((avant[0]['statut'], nouveau.statut), (statut, 'brouillon'))
                self.assertIn(rails, [ligne['designation'] for ligne in avant[1]])
                self.assertEqual(photo(ancien), avant)
                self.assertFalse(nouveau.lignes.filter(designation=rails).exists())
                retiree, = [li for li in bilan['lignes_changees'] if li['designation'] == rails]
                self.assertEqual((retiree['avant'], retiree['apres'], retiree['prix_avant']), ('1', None, '700.00'))
                self.assertTrue(bilan['total_ttc_avant'] and bilan['total_ttc_apres'])
                transaction.set_rollback(True)

    def test_lot93_fixation_et_pose_ne_part_que_si_les_deux_sont_deja_vendues(self):
        """Critique du lot 93 — « Fixation et pose des panneaux » vend aussi la main d'œuvre : elle part
        quand la version vend le kit ET l'installation ; sans ligne d'installation, elle reste (la pose ne serait plus vendue)."""
        from django.db import transaction

        kit, ligne = 'Kit fixation toiture', 'Fixation et pose des panneaux'
        pose = {'zones': [{'id': 'A', 'geometry': {'count': 3, 'flush': True}}]}
        for catalogue, reste in (((kit, 'Installation'), False), ((kit,), True)):
            with self.subTest(catalogue=catalogue), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', {ligne: {}}, catalogue, pose=pose)
                noms = set(devis.lignes.values_list('designation', flat=True))
                self.assertEqual({'Installation' in noms, kit in noms}, {not reste, True}, noms)
                self.assertEqual(ligne in noms, reste)
                self.assertEqual([li['motif'] for li in bilan['lignes_changees'] if li['designation'] == ligne],
                                 [] if reste else ['retirée : faisait double avec « %s »' % kit])
                transaction.set_rollback(True)

    def test_lot93_une_structure_en_remplace_une_autre(self):
        """Lot 93, P2 — la révision qui compose une structure retire l'ancienne d'une autre matière : une seule reste,
        aux panneaux de la version, et le retrait est dit."""
        ancienne = 'Structure aluminium sur mesure'
        devis, bilan = self._reviser_avec('res_batterie_avec', {ancienne: {'role_devis': 'structure_alu'}},
                                          ('Installation', 'Structures acier'))
        structures = list(devis.lignes.filter(designation__startswith='Structure'))
        panneaux = sum(li.quantite for li in devis.lignes.all() if li.designation.startswith('Panneau'))
        self.assertEqual([(li.designation, li.quantite) for li in structures], [('Structures acier', panneaux)])
        self.assertIn((ancienne, None), [(li['designation'], li['apres']) for li in bilan['lignes_changees']])

    def test_lot91_une_ligne_en_option_n_est_jamais_retiree(self):
        """Lot 91 — hors total, une option ne vend rien deux fois : gardée, même de l'article composé."""
        from apps.ventes.domain.revision_lignes import doubles_retires, garder_les_lignes_non_decidees

        company = CompanyFactory()
        article = ProduitFactory(company=company, nom='Installation')
        devis, ancien = DevisFactory(company=company), DevisFactory(company=company)
        devis.lignes.create(produit=article, designation='Installation', quantite=1, prix_unitaire=1, variante='avec')
        for nom, optionnelle in (('Pose', True), ("Main d'oeuvre", False)):
            ancien.lignes.create(produit=article, designation=nom, quantite=1, prix_unitaire=1, variante='sans',
                                 optionnelle=optionnelle)
        with doubles_retires():
            gardees = garder_les_lignes_non_decidees(devis, list(ancien.lignes.select_related('produit')))
        self.assertEqual([nom for nom, _double in gardees], ['Pose'])
        self.assertTrue(devis.lignes.get(designation='Pose').optionnelle)

    def test_lot90_c15_l_avis_de_double_est_dit_quel_que_soit_le_chemin_de_la_revision(self):
        """Lot 90, C15 — l'avis n'existait que dans la recomposition : une V1 dont le vendeur a verrouillé les
        quantités, ou révisée sans suivre la conception, gardait les deux lignes sans un mot. D-ACAL-387 : elle les
        garde toujours. Une fois par ligne, par la route."""
        from django.db import transaction

        coffret, pose = 'Coffret de protection AC/DC', "Main d'oeuvre et pose"
        tableau, installation = 'Tableau De Protection AC/DC', 'Installation'
        avis = '%s : gardée, à vérifier : peut faire double avec « %s »'
        for chemin, etat in (('retouchée', {'retouche': True}), ('copie', {'sur_la_conception': False})):
            with self.subTest(chemin=chemin), transaction.atomic():
                devis, bilan = self._reviser_avec(
                    'res_batterie_avec', {coffret: {}, pose: {}, 'Gravier de propreté': {}}, (tableau, installation),
                    **etat)
                self.assertLessEqual({coffret, pose}, set(devis.lignes.values_list('designation', flat=True)))
                doubles = [n['raison'] for n in bilan['non_appliquees'] if 'faire double' in n['raison']]
                self.assertEqual(sorted(doubles), [avis % (coffret, tableau), avis % (pose, installation)])
                transaction.set_rollback(True)

    def test_lot90_c18_le_double_est_dit_meme_quand_l_article_est_classe(self):
        """Lot 90, C18 — l'avis ne sortait que si l'article de la ligne n'était classé nulle part ; C19 — un nettoyage
        vendu sous l'article « Installation » n'est jamais le double de la main-d'œuvre."""
        from django.db import transaction

        coffret, pose, nettoyage = 'Coffret de protection AC/DC', "Main d'oeuvre et pose", 'Nettoyage des panneaux'
        tableau, installation = 'Tableau De Protection AC/DC', 'Installation'
        avis = '%s : gardée, à vérifier : peut faire double avec « %s »'
        ajouts = {coffret: {'role_devis': 'accessoires'}, pose: {'role_devis': 'installation'},
                  nettoyage: {'role_devis': 'installation'}}
        attendus = [avis % (coffret, tableau), avis % (pose, installation)]
        for chemin, etat in (('retouchée', {'retouche': True}), ('copie', {'sur_la_conception': False})):
            with self.subTest(chemin=chemin), transaction.atomic():
                devis, bilan = self._reviser_avec('res_batterie_avec', ajouts, (tableau, installation), **etat)
                self.assertEqual(sorted(n['raison'] for n in bilan['non_appliquees'] if 'faire double' in n['raison']),
                                 attendus)
                self.assertIn(pose, set(devis.lignes.values_list('designation', flat=True)))
                transaction.set_rollback(True)

    def test_lot90_c18_un_devis_automatique_ne_se_double_pas_lui_meme(self):
        from django.db import transaction

        from apps.ventes.domain.revision_lignes import doubles_possibles
        from apps.ventes.models import Devis
        from apps.ventes.services import build_devis_auto

        for cas in ('res_batterie_avec', 'agr_pompe_courbe', 'ci_commercial', 'ci_fiches_completes',
                    'ci_industriel'):
            with self.subTest(cas=cas), transaction.atomic():
                company, lead = self._cas(cas)
                self._tcl()._reglages_de_la_societe(company)
                devis = build_devis_auto(lead=lead, user=self._utilisateur(company), company=company)
                devis.lignes.update(ligne_composee=None)
                self.assertEqual(doubles_possibles(Devis.objects.get(pk=devis.pk)), [])
                transaction.set_rollback(True)

    def test_lot90_c19_un_nettoyage_n_herite_pas_du_bareme_de_l_installation(self):
        """Lot 90, C19 — le nettoyage vendu 350 sous l'article « Installation » prenait son barème (5 000)."""
        v1, user = self._avec_nettoyage(envoye=False)
        lignes = v1.lignes.filter(designation__startswith='Nettoyage')
        lignes.update(prix_unitaire=Decimal('350'), prix_manuel=False)
        Produit.objects.filter(pk=lignes.get().produit_id).update(
            prix_fixe_ht=Decimal('5000'), prix_par_panneau_ht=Decimal('0'))
        for nom in ("Main d'oeuvre et pose", 'Installation'):
            reponse = self._api(user).post('/api/django/ventes/devis-lignes/', {
                'devis': v1.pk, 'produit': lignes.get().produit_id, 'designation': nom, 'quantite': '1',
                'prix_unitaire': '4000'}, format='json')
            self.assertEqual(reponse.status_code, 201, reponse.data)
            v1.lignes.filter(pk=reponse.data['id']).update(prix_manuel=False)
        self.assertEqual(lignes.get().prix_unitaire, Decimal('350'))
        self.assertEqual(v1.lignes.get(designation="Main d'oeuvre et pose").prix_unitaire, Decimal('5000'))

    def test_lot90_c16_une_prestation_rangee_panneau_hier_reste_a_la_revision(self):
        """Lot 90, C16 — un « Nettoyage des panneaux » créé avant C8 porte encore le rôle rangé « panneau » : la
        révision le prenait pour un panneau décidé par la conception, donc le retirait de la V2."""
        from apps.ventes.models import Devis

        v1, user = self._avec_nettoyage()
        nettoyage = 'Nettoyage des panneaux, 1re année'
        v1.lignes.update(ligne_composee=None, quantite_manuelle=False, prix_manuel=False)
        v1.lignes.filter(designation=nettoyage).update(role_devis='panneau')
        Devis.objects.filter(pk=v1.pk).update(conception_source=None)
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self._api(user).post('/api/django/ventes/devis/%d/reviser/' % v1.pk,
                                           {'sur_la_conception': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        v2 = Devis.objects.get(pk=reponse.data['id'])
        lignes = {li.designation: li.quantite for li in v2.lignes.all()}
        self.assertEqual(lignes.pop(nettoyage), Decimal('2'))
        panneau = next(li for li in v1.lignes.all() if li.designation.startswith('Panneau'))
        self.assertEqual(lignes[panneau.designation], panneau.quantite)

    def test_lot90_c17_pompage_onduleur_et_batterie_ajoutes_a_la_main(self):
        """Lot 90, C17 — ce que la révision d'un pompage fait d'un onduleur et d'une batterie ajoutés à la main : la
        recomposition les retire et le dit ; une quantité tapée, ou une simple copie, les garde."""
        from django.db import transaction

        ajouts = {'Onduleur réseau Huawei 10 kW': {}, 'Batterie Deye 5 kWh': {}}
        for etat, gardees in (({}, False), ({'retouche': True}, True), ({'sur_la_conception': False}, True)):
            with self.subTest(**etat), transaction.atomic():
                devis, bilan = self._reviser_avec('agr_pompe_courbe', ajouts, **etat)
                noms = set(devis.lignes.values_list('designation', flat=True))
                self.assertEqual(noms & set(ajouts), set(ajouts) if gardees else set())
                self.assertEqual({li['designation'] for li in bilan['lignes_changees']} & set(ajouts),
                                 set() if gardees else set(ajouts))
                transaction.set_rollback(True)
