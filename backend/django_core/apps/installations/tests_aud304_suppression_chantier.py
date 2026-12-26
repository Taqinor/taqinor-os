"""AUD304 — la suppression d'un chantier est gardée par son statut.

Défaut d'origine : `InstallationViewSet` routait `destroy` vers `IsAdminRole()`
et n'avait AUCUN `perform_destroy`/`destroy` surchargé — le `perform_destroy`
nu de DRF, donc `instance.delete()`. Or 12 FK enfants sont en
`on_delete=CASCADE`, dont `CommissioningRecord` (recette IEC 62446-1),
`HandoverPack` (dossier de remise), `JalonProjet`, `DocumentProjet` et
`Intervention` : un DELETE sur un chantier RÉCEPTIONNÉ renvoyait 204 et
emportait toute la trace de conformité, sans restauration possible.

Après correctif : au-delà du seuil « Planifié » de l'entonnoir canonique, le
DELETE est refusé en 409 avec une raison FR ; en deçà il reste autorisé.

Run :
    python manage.py test apps.installations.tests_aud304_suppression_chantier -v2
"""
import itertools

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import CommissioningRecord, Installation

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers'


def make_company():
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=f'aud304-co-{n}', defaults={'nom': f'AUD304 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_admin(company):
    """Compte admin legacy (`role_legacy='admin'` → `is_admin_role` True)."""
    return User.objects.create_user(
        username=f'aud304-admin-{next(_seq)}', password='x', company=company,
        role_legacy='admin')


class SuppressionChantierGardeeTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.admin = make_admin(self.company)
        self.api = auth(self.admin)

    def _chantier(self, statut):
        return Installation.objects.create(
            company=self.company, reference=f'AUD304-{next(_seq)}',
            statut=statut)

    def test_delete_chantier_receptionne_refuse_et_conserve_la_recette(self):
        """ROUGE avant AUD304 : 204 + CommissioningRecord cascadé."""
        inst = self._chantier(Installation.Statut.RECEPTIONNE)
        record = CommissioningRecord.objects.create(
            company=self.company, installation=inst)
        r = self.api.delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('detail', r.data)
        self.assertIn('Réceptionné', r.data['detail'])
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
        self.assertTrue(CommissioningRecord.objects.filter(
            pk=record.pk).exists())

    def test_delete_refuse_au_dela_du_seuil_pour_chaque_statut(self):
        for statut in (Installation.Statut.EN_COURS,
                       Installation.Statut.INSTALLE,
                       Installation.Statut.RECEPTIONNE,
                       Installation.Statut.CLOTURE):
            with self.subTest(statut=statut):
                inst = self._chantier(statut)
                r = self.api.delete(f'{BASE}/{inst.id}/')
                self.assertEqual(r.status_code, 409, r.data)
                self.assertTrue(
                    Installation.objects.filter(pk=inst.pk).exists())

    def test_delete_refuse_sur_un_statut_herite_au_dela_du_seuil(self):
        # « Mise en service » se rabat sur « Réceptionné » (LEGACY_STATUT_MAP).
        inst = self._chantier(Installation.Statut.MISE_EN_SERVICE)
        r = self.api.delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())

    def test_liste_serveur_des_etapes_sans_gel_egale_le_contrat(self):
        """APOD13 — la liste des étapes où la suppression est permise sans
        passe-outre est la MÊME des deux côtés : celle du serveur est comparée
        au contrat que l'écran compare à la sienne. Une étape ajoutée ou
        retirée d'un seul côté rougit."""
        import json
        from pathlib import Path

        from apps.installations.views import installation as vue
        contrat = json.loads(
            (Path(vue.__file__).resolve().parent.parent / 'contract_samples'
             / 'chantier_suppression_etapes.json').read_text(encoding='utf-8'))
        self.assertEqual(
            sorted(contrat['etapes_sans_gel']),
            sorted(str(statut) for statut in vue._STATUTS_SUPPRESSION_AUTORISEE))
        # Chaque étape du contrat est une étape CANONIQUE de l'entonnoir.
        for etape in contrat['etapes_sans_gel']:
            self.assertEqual(Installation.canonical_statut(etape), etape)

    def test_delete_autorise_en_deca_du_seuil(self):
        for statut in (Installation.Statut.SIGNE,
                       Installation.Statut.MATERIEL_COMMANDE,
                       Installation.Statut.PLANIFIE,
                       Installation.Statut.A_PLANIFIER):
            with self.subTest(statut=statut):
                inst = self._chantier(statut)
                r = self.api.delete(f'{BASE}/{inst.id}/')
                self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
                self.assertFalse(
                    Installation.objects.filter(pk=inst.pk).exists())


# ── Le directeur peut tout (règle fondateur du 03/12/2026) ─────────────────
# Le seuil « Planifié » est un gel PAR STATUT : refusé à l'équipe, marqué
# `passe_outre` pour le Directeur, franchi avec l'en-tête. Le matériel sorti
# non revenu, les équipements du parc et les actes engagés ne se passent
# JAMAIS outre.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
#: G1 — le motif écrit dans le dialogue part dans le corps ; il est tracé.
MOTIF = {'motif_passe_outre': 'Chantier créé par erreur'}


def _role(company, nom, permissions):
    from apps.roles.models import Role
    return Role.objects.create(company=company, nom=nom, est_systeme=True,
                               permissions=list(permissions))


def make_directeur(company):
    """Rôle système « Directeur » (porte `passe_outre_directeur`) — même
    fabrique que `tests_aud326_cloture_gelee.make_directeur`."""
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    u = User.objects.create_user(
        username=f'aud304-dir-{next(_seq)}', password='x', company=company)
    u.role = _role(company, 'Directeur', DIRECTEUR_PERMISSIONS)
    u.save(update_fields=['role'])
    return u


def make_administrateur(company):
    """« Administrateur » : passe `IsAdminRole` (roles_gerer) mais n'est PAS
    Directeur (pas de `passe_outre_directeur`)."""
    from apps.roles.permissions_registre import ADMIN_PERMISSIONS
    u = User.objects.create_user(
        username=f'aud304-adm-{next(_seq)}', password='x', company=company)
    u.role = _role(company, 'Administrateur', ADMIN_PERMISSIONS)
    u.save(update_fields=['role'])
    return u


def make_responsable(company):
    return User.objects.create_user(
        username=f'aud304-resp-{next(_seq)}', password='x', company=company,
        role_legacy='responsable')


def lignes_passe_outre():
    from apps.audit.models import AuditLog
    return AuditLog.objects.filter(
        detail__startswith='Passe-outre du directeur')


class SuppressionChantierPasseOutreTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.directeur = make_directeur(self.company)
        self.administrateur = make_administrateur(self.company)
        self.responsable = make_responsable(self.company)

    def _chantier(self, statut=Installation.Statut.RECEPTIONNE):
        return Installation.objects.create(
            company=self.company, reference=f'AUD304-PO-{next(_seq)}',
            statut=statut)

    def test_sans_entete_refus_marque_pour_le_directeur(self):
        inst = self._chantier()
        CommissioningRecord.objects.create(
            company=self.company, installation=inst)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Réceptionné', r.data['detail'])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        effet = r.data['passe_outre_effet']
        self.assertIn(inst.reference, effet)
        self.assertIn('la fiche de recette', effet)
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(lignes_passe_outre().exists())

    def test_refus_non_marque_pour_un_non_directeur(self):
        inst = self._chantier()
        r = auth(self.administrateur).delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertNotIn('passe_outre_effet', r.data)

    def test_entete_et_directeur_supprime_et_journalise(self):
        inst = self._chantier(Installation.Statut.CLOTURE)
        record = CommissioningRecord.objects.create(
            company=self.company, installation=inst)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(CommissioningRecord.objects.filter(
            pk=record.pk).exists())
        ligne = lignes_passe_outre().get()
        self.assertIn(inst.reference, ligne.detail)
        self.assertEqual(ligne.action, 'delete')
        self.assertIn('— motif : Chantier créé par erreur', ligne.detail)
        self.assertEqual(ligne.user, self.directeur)
        self.assertEqual(ligne.company, self.company)

    def _abonnement(self, inst, **champs):
        from apps.monitoring.models import AbonnementMonitoring
        return AbonnementMonitoring.objects.create(
            company=self.company, client_id=1, installation_id=inst.pk,
            montant=150, **champs)

    def test_abonnement_actif_resilie_et_annonce(self):
        """APOD15 — l'abonnement de supervision ACTIF d'un chantier supprimé
        est annoncé dans l'effet relu avant le oui, puis résilié avec le
        chantier (motif qui le nomme, auteur, un seul événement)."""
        from core.events import abonnement_monitoring_resilie
        inst = self._chantier(Installation.Statut.EN_COURS)
        abonnement = self._abonnement(inst)
        autre = self._abonnement(self._chantier(Installation.Statut.EN_COURS))
        emis = []

        def _compter(sender, **kwargs):
            emis.append(kwargs['abonnement'].pk)
        abonnement_monitoring_resilie.connect(_compter)
        self.addCleanup(abonnement_monitoring_resilie.disconnect, _compter)

        api = auth(self.directeur)
        r = api.delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn("l'abonnement de supervision actif sera résilié",
                      r.data['passe_outre_effet'])
        abonnement.refresh_from_db()
        self.assertEqual(abonnement.statut, 'actif')  # rien écrit au refus
        self.assertEqual(emis, [])

        r = api.delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Installation.objects.filter(pk=inst.pk).exists())
        abonnement.refresh_from_db()
        self.assertEqual(abonnement.statut, 'resilie')
        self.assertEqual(abonnement.motif_resiliation,
                         f'Chantier {inst.reference} supprimé')
        self.assertEqual(abonnement.resilie_par, self.directeur)
        self.assertEqual(emis, [abonnement.pk])
        autre.refresh_from_db()  # l'abonnement d'un autre chantier ne bouge pas
        self.assertEqual(autre.statut, 'actif')

    def test_sans_abonnement_actif_effet_et_geste_inchanges(self):
        """APOD15 — aucun abonnement actif (aucun, ou déjà résilié) : l'effet
        n'en parle pas et la suppression passe comme avant."""
        inst = self._chantier(Installation.Statut.EN_COURS)
        resilie = self._abonnement(inst, statut='resilie')
        api = auth(self.directeur)
        r = api.delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('supervision actif', r.data['passe_outre_effet'])
        r = api.delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        resilie.refresh_from_db()
        self.assertEqual(resilie.motif_resiliation or '', '')

    def test_abonnement_actif_resilie_aussi_en_deca_de_planifie(self):
        """APOD15 (jumeau) — la suppression permise sans passe-outre résilie
        de même l'abonnement actif."""
        inst = self._chantier(Installation.Statut.PLANIFIE)
        abonnement = self._abonnement(inst)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        abonnement.refresh_from_db()
        self.assertEqual(abonnement.statut, 'resilie')
        self.assertEqual(abonnement.motif_resiliation,
                         f'Chantier {inst.reference} supprimé')

    def test_entete_sans_motif_passe_et_la_ligne_n_en_porte_pas(self):
        """G1 — le motif est tracé s'il est écrit, jamais exigé : l'en-tête
        seul (motif absent ou blanc) supprime, et la ligne n'a pas de motif."""
        for corps in (None, {'motif_passe_outre': '   '}):
            with self.subTest(corps=corps):
                inst = self._chantier()
                r = auth(self.directeur).delete(
                    f'{BASE}/{inst.id}/', corps, format='json', **ENTETE)
                self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
                self.assertFalse(
                    Installation.objects.filter(pk=inst.pk).exists())
                ligne = lignes_passe_outre().filter(
                    detail__contains=inst.reference).get()
                self.assertNotIn('motif :', ligne.detail)

    def test_entete_et_administrateur_toujours_refuse(self):
        inst = self._chantier()
        r = auth(self.administrateur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(lignes_passe_outre().exists())

    def test_entete_et_responsable_refuse_par_la_permission(self):
        """`destroy` reste `IsAdminRole` : 403 avant toute garde de statut."""
        inst = self._chantier()
        r = auth(self.responsable).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 403, r.data)
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())

    def test_materiel_sorti_non_revenu_refuse_sans_passe_outre(self):
        from decimal import Decimal
        from apps.installations.models_retour_materiel import (
            RetourMateriel, RetourMaterielLigne)
        from apps.stock.models import MouvementStock, Produit
        inst = self._chantier(Installation.Statut.INSTALLE)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau PO', prix_vente=1000,
            prix_achat=0)
        MouvementStock.objects.create(
            company=self.company, produit=produit,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE, quantite=4,
            quantite_avant=10, quantite_apres=6, reference=inst.reference,
            note=f'Consommation chantier {inst.reference}')
        for entete in ({}, ENTETE):
            with self.subTest(entete=bool(entete)):
                r = auth(self.directeur).delete(
                    f'{BASE}/{inst.id}/', **entete)
                self.assertEqual(r.status_code, 409, r.data)
                self.assertNotIn('passe_outre', r.data)
                self.assertIn('Retour de matériel', r.data['detail'])
                self.assertIn('4 × ', r.data['detail'])
                self.assertTrue(
                    Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(lignes_passe_outre().exists())
        # Le retour VALIDÉ du matériel lève le refus : le passe-outre passe.
        retour = RetourMateriel.objects.create(
            company=self.company, installation=inst,
            statut=RetourMateriel.Statut.VALIDE)
        RetourMaterielLigne.objects.create(
            retour=retour, produit=produit, quantite=Decimal('4'))
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', None))
        self.assertFalse(Installation.objects.filter(pk=inst.pk).exists())
        # Le journal de stock garde ses mouvements.
        self.assertTrue(MouvementStock.objects.filter(
            reference=inst.reference).exists())

    def test_sortie_du_magasin_pour_le_chantier_refuse_aussi(self):
        from apps.stock.models import MouvementStock, Produit
        from apps.stock.services_sortie import noter_contexte
        inst = self._chantier(Installation.Statut.INSTALLE)
        produit = Produit.objects.create(
            company=self.company, nom='Câble magasin', prix_vente=10, prix_achat=0)
        mouvement = MouvementStock.objects.create(
            company=self.company, produit=produit, type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            quantite=3, quantite_avant=10, quantite_apres=7)
        noter_contexte(mouvement, installation=inst)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('3 × Câble magasin', r.data['detail'])

    def test_equipement_du_parc_refuse_sans_passe_outre(self):
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        inst = self._chantier()
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur PO', prix_vente=1000,
            prix_achat=0)
        Equipement.objects.create(
            company=self.company, installation=inst, produit=produit)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn('équipement(s) du parc', r.data['detail'])
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(lignes_passe_outre().exists())

    def _acte_emis(self, inst):
        from apps.documents.models import ActeContractuel
        acte, _ = ActeContractuel.objects.update_or_create(
            company=self.company, chantier=inst,
            type=ActeContractuel.Type.CONTRAT_INSTALLATION, variante='',
            defaults={'reference': f'CTR-PO-{next(_seq)}',
                      'statut': ActeContractuel.Statut.EMIS})
        return acte

    def test_acte_emis_nomme_dans_le_refus_du_directeur(self):
        inst = self._chantier()
        acte = self._acte_emis(inst)
        r = auth(self.directeur).delete(f'{BASE}/{inst.id}/', MOTIF, format='json', **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertIn(acte.reference, r.data['detail'])
        self.assertIn('rouvrez', r.data['detail'])
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
        self.assertFalse(lignes_passe_outre().exists())

    def test_acte_emis_nomme_dans_le_refus_avant_planifie(self):
        """Chantier « Signé » (suppression permise à l'équipe) : la
        protection des actes engagés tient, et son refus nomme l'acte."""
        inst = self._chantier(Installation.Statut.SIGNE)
        acte = self._acte_emis(inst)
        r = auth(self.administrateur).delete(f'{BASE}/{inst.id}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(acte.reference, r.data['detail'])
        self.assertIn('Contrat', r.data['detail'])
        self.assertTrue(Installation.objects.filter(pk=inst.pk).exists())
