"""ACAL221 — ``empreinte_des_entrees`` : stable sans geste, sensible à CHAQUE
entrée d'un livrable, insensible aux champs volatils.

Le calepinage est fabriqué par les VRAIS écrivains
(``acal_livrables_helpers.calepinage_simule_reel`` : entrée électrique puis
simulation, météo rejouée), puis enregistré en base ; chaque cas modifie UNE
entrée par son écrivain réel (``enregistrer_layout``, ``modifier_resultat`` —
l'écrivain unique de ``Calepinage.resultat`` —, ORM du module pour la pose
réelle / les photos / les gabarits, sélecteurs CRM lus tels quels). La seule
substitution est le catalogue matériel (``patch_materiel``), seam documenté
des essais de livrables : la source sous test n'est jamais simulée.

Run :
    python manage.py test apps.calepinage.tests.test_acal_empreinte_livrable -v2
"""
import copy
import datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import (
    Calepinage, DossierReglementaire, GabaritDossierReglementaire, PhotoSite,
    PoseReelle,
)
from apps.calepinage.services.empreinte_livrable import empreinte_des_entrees
from apps.calepinage.services.layout import enregistrer_layout
from apps.calepinage.services.resultat import modifier_resultat
from apps.crm.models import Client, Lead
from apps.parametres.models import CompanyProfile
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.stock.models_fiche_technique import FicheTechnique
from apps.ventes.models import Devis, LigneDevis
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from authentication.models import Company
from core.models import TenantTheme

from .acal_livrables_helpers import calepinage_simule_reel, patch_materiel
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

User = get_user_model()


class VersionDuRenduTest(SimpleTestCase):
    def test_le_code_de_rendu_ne_change_pas_sans_la_version(self):
        """Une version remise est resservie tant que l'empreinte tient : un
        rapport mis en page autrement doit donc monter ``VERSION_RENDU``."""
        from apps.calepinage.services import empreinte_livrable as module
        from apps.calepinage.tests.garde_rendu import (
            COMMANDE, _empreinte_du_rendu)

        actuelle = _empreinte_du_rendu()
        self.assertEqual(
            module.EMPREINTE_DU_RENDU.get(module.VERSION_RENDU), actuelle,
            "Le code de rendu du rapport d'étude a changé. Dans "
            'services/empreinte_livrable.py : montez VERSION_RENDU d\'un cran '
            'si le document imprimé change. Puis, dans tous les cas (fusion '
            'de deux branches comprise), refigez la valeur depuis la racine '
            'du dépôt : %s. Valeur attendue : %s.' % (COMMANDE, actuelle))


class EmpreinteLivrableTest(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='ACAL221', slug='acal221')
        role = Role.objects.create(company=self.societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='acal221', password='x', company=self.societe,
            role=role)
        self.lead = Lead.objects.create(company=self.societe,
                                        nom='Toiture 221', adresse='Anfa')
        pivot = calepinage_simule_reel()
        self.calepinage = Calepinage.objects.create(
            company=self.societe, lead_id=self.lead.pk, titre='Villa 221',
            roof_layout=copy.deepcopy(pivot.roof_layout),
            resultat=copy.deepcopy(pivot.resultat),
            layout_hash=pivot.layout_hash or '',
            version_moteur=pivot.version_moteur or '')

    # ── outils ──────────────────────────────────────────────────────────
    def _empreinte(self, langue='fr', sections=None, dossier=None):
        calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        with patch_materiel():
            return empreinte_des_entrees(calepinage, langue, sections,
                                         dossier=dossier)

    def _piece(self, nom):
        return Attachment.objects.create(
            company=self.societe,
            content_type=ContentType.objects.get_for_model(Calepinage),
            object_id=self.calepinage.pk, file_key=f'cle/{nom}',
            filename=nom, size=10, mime='image/jpeg')

    def _saisie(self, cle, valeur):
        def poser(resultat):
            resultat[cle] = valeur
        modifier_resultat(self.calepinage, poser)

    def test_un_facteur_co2_saisi_change_l_empreinte(self):
        """ACAL765 — la ligne CO₂ change le rapport : une version remise sans
        elle n'est pas resservie ; une valeur sans source ne change rien."""
        profil = CompanyProfile.get(company=self.societe)
        profil.save()
        avant = self._empreinte()
        profil.facteur_co2_reseau_g_kwh = Decimal('630')
        profil.save()
        self.assertEqual(self._empreinte(), avant)
        profil.facteur_co2_reseau_source = 'Essai'
        profil.save()
        self.assertNotEqual(self._empreinte(), avant)

    # ── les écrivains d'UNE entrée chacun ───────────────────────────────
    def _conception(self):
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout['zones'][0]['geometry']['count'] -= 1
        with patch_materiel():
            enregistrer_layout(self.calepinage, layout, user=self.user)

    def _simulation_relancee(self):
        def relancer(resultat):
            production = copy.deepcopy(resultat.get('production') or {})
            production['acal221_relance'] = 1
            resultat['production'] = production
        modifier_resultat(self.calepinage, relancer)

    def _entree_electrique(self):
        entree = copy.deepcopy(
            self.calepinage.resultat.get('entree_electrique') or {})
        entree['dc_m'] = 42
        self._saisie('entree_electrique', entree)

    def _raccordement(self):
        self._saisie('raccordement_saisie', {'distance_m': 17})

    def _pompage(self):
        self._saisie('pompage_dernier', {'enregistre_le': '2026-12-01',
                                         'resultat': {'debit_m3_h': 12}})

    def _pompage_redimensionne(self):
        self._pompage()
        self._avant = self._empreinte()
        self._saisie('pompage_dernier', {'enregistre_le': '2026-12-01',
                                         'resultat': {'debit_m3_h': 14}})

    def _sld(self):
        self._saisie('sld_edition', {'notes': ['repère Q1 déplacé']})

    def _pose_reelle(self):
        PoseReelle.objects.create(
            company=self.societe, calepinage=self.calepinage, pan='Pan 1',
            modules_poses=9, releve_le=datetime.date(2026, 9, 1))

    def _pose_corrigee(self):
        pose = PoseReelle.objects.create(
            company=self.societe, calepinage=self.calepinage, pan='Pan 1',
            modules_poses=9, releve_le=datetime.date(2026, 9, 1))
        self._avant = self._empreinte()
        pose.modules_poses = 8
        pose.save()

    def _gabarit(self):
        GabaritDossierReglementaire.objects.create(
            company=self.societe, pays='ma', code='manuel', genre='manuel',
            intitule='Manuel', version='1')

    def _gabarit_version(self):
        gabarit = GabaritDossierReglementaire.objects.create(
            company=self.societe, pays='ma', code='dp', intitule='DP',
            version='1')
        self._avant = self._empreinte()
        gabarit.version = '2'
        gabarit.save()

    def _gabarit_fichier(self):
        gabarit = GabaritDossierReglementaire.objects.create(
            company=self.societe, pays='ma', code='dp', intitule='DP',
            version='1')
        self._avant = self._empreinte()
        gabarit.fichier = self._piece('gabarit.pdf')
        gabarit.save()

    def _photo(self):
        PhotoSite.objects.create(
            company=self.societe, calepinage=self.calepinage,
            attachment=self._piece('toit.jpg'),
            prise_le=datetime.date(2026, 8, 1))

    def _carte_de_chaleur(self):
        self._piece('image__ombrage__0123456789ab__premiere.png')

    def _carte_de_chaleur_remplacee(self):
        self._carte_de_chaleur()
        self._avant = self._empreinte()
        self._piece('image__ombrage__0123456789ab__seconde.png')

    def _titre(self):
        self.calepinage.titre = 'Villa 221 bis'
        self.calepinage.save(update_fields=['titre'])

    def _client(self):
        client = Client.objects.create(company=self.societe, nom='Atlas',
                                       adresse='Rue 1')
        self.calepinage.client = client
        self.calepinage.save(update_fields=['client'])

    def _adresse_client(self):
        client = Client.objects.create(company=self.societe, nom='Atlas',
                                       adresse='Rue 1')
        self.calepinage.client = client
        self.calepinage.save(update_fields=['client'])
        self._avant = self._empreinte()
        client.adresse = 'Rue 2'
        client.save()

    def _adresse_lead(self):
        self.lead.adresse = 'Maârif'
        self.lead.save()

    def _theme(self):
        TenantTheme.objects.create(company=self.societe,
                                   couleur_primaire='#123456',
                                   nom_affichage='Marque 221')

    # ── essais ──────────────────────────────────────────────────────────
    def test_stable_entre_deux_lectures_sans_geste(self):
        premiere = self._empreinte()
        seconde = self._empreinte()
        self.assertEqual(premiere, seconde)
        self.assertEqual(len(premiere), 64)

    def test_sensible_a_chaque_classe_d_entree(self):
        cas = {
            'conception': self._conception,
            'simulation_relancee': self._simulation_relancee,
            'entree_electrique': self._entree_electrique,
            'raccordement_saisie': self._raccordement,
            'sld_edition': self._sld,
            'carte_de_chaleur': self._carte_de_chaleur,
            'carte_de_chaleur_remplacee': self._carte_de_chaleur_remplacee,
            'pompage_dernier': self._pompage,
            'pompage_redimensionne': self._pompage_redimensionne,
            'pose_reelle_saisie': self._pose_reelle,
            'pose_reelle_corrigee': self._pose_corrigee,
            'gabarit_ajoute': self._gabarit,
            'gabarit_version': self._gabarit_version,
            'gabarit_fichier': self._gabarit_fichier,
            'photo_de_site': self._photo,
            'titre': self._titre,
            'client': self._client,
            'adresse_client': self._adresse_client,
            'adresse_lead': self._adresse_lead,
            'theme_societe': self._theme,
        }
        for nom, geste in cas.items():
            with self.subTest(entree=nom):
                sid = self._savepoint()
                try:
                    self._avant = self._empreinte()
                    geste()
                    self.assertNotEqual(self._avant, self._empreinte(),
                                        f'{nom} ne change pas l\'empreinte')
                finally:
                    self._rollback(sid)

    def test_sensible_au_materiel_du_devis_et_a_l_approbation(self):
        # ACON45 — approuver change l'empreinte (le pied perd « Conception
        # non approuvée ») ; la quantité d'une ligne du devis lié aussi ;
        # aucune des deux n'entrait dans l'empreinte.
        client = Client.objects.create(company=self.societe, nom='Atlas')
        produit = Produit.objects.create(
            company=self.societe, nom='Panneau 221', sku='ACON45-P',
            prix_vente=Decimal('1500'), quantite_stock=1)
        devis = Devis.objects.create(company=self.societe, client=client,
                                     reference='DEV-ACON45-1')
        ligne = LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('12'), prix_unitaire=Decimal('100'),
            type_ligne='produit')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            devis_id=devis.pk)
        lie = self._empreinte()

        Calepinage.objects.filter(pk=self.calepinage.pk).update(approbation={
            'etat': 'approuve',
            'empreinte_approuvee': self.calepinage.layout_hash})
        approuve = self._empreinte()
        self.assertNotEqual(lie, approuve)

        ligne.quantite = Decimal('14')
        ligne.save(update_fields=['quantite'])
        quantite = self._empreinte()
        self.assertNotEqual(approuve, quantite)
        self.assertEqual(quantite, self._empreinte())

    def _fiche_du_devis_lie(self):
        """La fiche technique d'un panneau que porte le devis lié."""
        client = Client.objects.create(company=self.societe, nom='Atlas')
        produit = Produit.objects.create(
            company=self.societe, nom='Panneau annexe', sku='ANNEXE-P',
            prix_vente=Decimal('1500'), quantite_stock=1)
        fiche = FicheTechnique.objects.create(
            company=self.societe, produit=produit, type_fiche='module',
            pmax_wc=Decimal('550'))
        devis = Devis.objects.create(company=self.societe, client=client,
                                     reference='DEV-ANNEXE-1')
        LigneDevis.objects.create(
            devis=devis, produit=produit, designation=produit.nom,
            quantite=Decimal('12'), prix_unitaire=Decimal('100'),
            type_ligne='produit')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            devis_id=devis.pk)
        return fiche

    def test_sensible_a_la_fiche_du_fabricant_annexee(self):
        """Le rapport annexe le PDF du fabricant : déposé puis remplacé, il
        change le document remis."""
        fiche = self._fiche_du_devis_lie()
        non_deposee = self._empreinte()
        fiche.pdf_key = 'fiches/premiere.pdf'
        fiche.save(update_fields=['pdf_key'])
        deposee = self._empreinte()
        fiche.pdf_key = 'fiches/seconde.pdf'
        fiche.save(update_fields=['pdf_key'])
        self.assertEqual(
            len({non_deposee, deposee, self._empreinte()}), 3)

    def test_sensible_au_catalogue_imprime_hors_simulation(self):
        """La puissance du module et le matériel électrique viennent du
        catalogue : corrigés, ils changent le rapport sans simulation."""
        from unittest import mock

        from apps.calepinage import selectors

        fiche = self._fiche_du_devis_lie()
        avant = self._empreinte()
        fiche.pmax_wc = Decimal('560')
        fiche.save(update_fields=['pmax_wc'])
        corrigee = self._empreinte()
        self.assertNotEqual(avant, corrigee)

        lire = selectors.resultat_servi

        def servi_avec(**champs):
            def servi(calepinage, **options):
                return dict(lire(calepinage, **options), **champs)
            return mock.patch('apps.calepinage.selectors.resultat_servi',
                              side_effect=servi)

        with servi_avec(electrique={'onduleur': {'nom': 'Autre onduleur'}}):
            self.assertNotEqual(corrigee, self._empreinte())
        # L'avancement d'une simulation lancée seule n'est jamais imprimé.
        with servi_avec(simulation_automatique={'etat': 'en_file'}):
            self.assertEqual(corrigee, self._empreinte())

    def test_dossier_ne_hache_que_ses_saisies_et_pieces(self):
        # ACON48 — joindre une pièce au dossier B ne périme ni A ni le pack ;
        # une saisie sur A périme A, pas B.
        def dossier(code):
            gabarit = GabaritDossierReglementaire.objects.create(
                company=self.societe, pays='ma', code=code, intitule=code,
                version='1')
            return DossierReglementaire.objects.create(
                company=self.societe, calepinage=self.calepinage,
                gabarit=gabarit)

        dossier_a, dossier_b = dossier('dp'), dossier('raccordement')
        a, b, pack = (self._empreinte(dossier=dossier_a),
                      self._empreinte(dossier=dossier_b), self._empreinte())
        self.assertNotEqual(a, b)

        dossier_b.pieces_jointes = {'plan': {'attachment_id': 7,
                                             'fichier': 'plan.pdf'}}
        dossier_b.save(update_fields=['pieces_jointes'])
        self.assertEqual(a, self._empreinte(dossier=dossier_a))
        self.assertEqual(pack, self._empreinte())
        b_jointe = self._empreinte(dossier=dossier_b)
        self.assertNotEqual(b, b_jointe)

        dossier_a.champs_saisis = {'puissance': 8.8}
        dossier_a.save(update_fields=['champs_saisis'])
        self.assertNotEqual(a, self._empreinte(dossier=dossier_a))
        self.assertEqual(b_jointe, self._empreinte(dossier=dossier_b))
        self.assertEqual(pack, self._empreinte())

    def test_la_marque_porte_la_cle_du_logo_jamais_ses_balises(self):
        """« Un seul logo partout » (24/11/2026) : les documents impriment le
        logo du devis, mais dire si un livrable est à jour ne télécharge ni
        ne traite aucune image — l'empreinte porte la CLÉ du fichier au
        profil ; un logo remplacé change l'empreinte."""
        from unittest import mock

        from apps.calepinage.services import empreinte_livrable
        from apps.parametres.models import CompanyProfile
        company = Company.objects.create(nom='Logo Empreinte',
                                         slug='logo-empreinte')
        with mock.patch('apps.ventes.selectors.logos_societe_html',
                        side_effect=AssertionError('fichier du logo lu')):
            sans_profil = empreinte_livrable._marque(company)
            profil = CompanyProfile.get(company=company)
            profil.logo_key = 'logos/premier.png'
            profil.save()
            avec = empreinte_livrable._marque(company)
            profil.logo_key = 'logos/second.png'
            profil.save()
            remplace = empreinte_livrable._marque(company)
        self.assertEqual(sans_profil['logo_cle'], '')
        self.assertEqual(avec['logo_cle'], 'logos/premier.png')
        self.assertEqual(remplace['logo_cle'], 'logos/second.png')
        for marque in (sans_profil, avec, remplace):
            self.assertEqual((marque['logo_html'], marque['logo_garde_html']),
                             ('', ''))
        self.assertEqual(empreinte_livrable._marque(None)['logo_cle'], '')
        self.assertGreaterEqual(empreinte_livrable.VERSION_RENDU, 7)

    def test_sensible_a_la_langue_et_aux_sections(self):
        base = self._empreinte('fr', None)
        self.assertNotEqual(base, self._empreinte('en', None))
        self.assertNotEqual(base, self._empreinte('fr', ['ombrage']))
        self.assertNotEqual(self._empreinte('fr', ['ombrage']),
                            self._empreinte('fr', ['ombrage', 'pertes']))

    def test_insensible_aux_champs_volatils(self):
        # Une consommation déjà saisie (sinon on ajouterait la clé
        # `consumption.source` elle-même, qui, elle, est de la conception).
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout.setdefault('consumption', {}).setdefault('source', {})[
            'saisi_le'] = '2026-01-01T00:00:00Z'
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_layout=layout)
        self.calepinage.refresh_from_db()
        avant = self._empreinte()
        # La date de saisie de la consommation (roof_layout) …
        layout = copy.deepcopy(self.calepinage.roof_layout)
        layout['consumption']['source']['saisi_le'] = '2030-01-01T00:00:00Z'
        layout['activeAreaId'] = 'autre-pan'
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_layout=layout)
        self.calepinage.refresh_from_db()

        # … et la date du calcul de simulation ne comptent pas.
        def redater(resultat):
            simulation = dict(resultat.get('simulation') or {})
            simulation['calcule_le'] = '2030-01-01T00:00:00Z'
            resultat['simulation'] = simulation
        modifier_resultat(self.calepinage, redater)
        self.assertEqual(avant, self._empreinte())

    def test_la_phrase_d_une_simulation_perimee_ne_compte_pas_sa_date(self):
        """La date du calcul est aussi DITE (« a changé depuis le calcul du … ») : la phrase compte, sa date non.
        Mutant « la phrase entière » : rouge ; mutant « aucune phrase » : rouge."""
        from types import SimpleNamespace

        from apps.calepinage.services import empreinte_livrable

        def imprime(jour, phrase='le document a changé'):
            porteur = SimpleNamespace(resultat={'simulation': {'calcule_le': '2026-12-%02dT09:00:00Z' % jour}})
            motif = 'simulation périmée : %s depuis le calcul du %02d/12/2026' % (phrase, jour)
            return empreinte_livrable._resultat_imprime(
                {'motif': motif, 'avertissements': [motif], 'simule': False}, porteur)

        self.assertEqual(imprime(3), imprime(21))
        self.assertIn('depuis le calcul', imprime(3)['motif'])
        self.assertNotEqual(imprime(3), imprime(3, 'un réglage de la société a changé'))

    # ── points de sauvegarde (un cas n'en contamine pas un autre) ───────
    @staticmethod
    def _savepoint():
        from django.db import transaction

        return transaction.savepoint()

    def _rollback(self, sid):
        from django.db import transaction

        transaction.savepoint_rollback(sid)
        self.calepinage.refresh_from_db()
        self.lead.refresh_from_db()
