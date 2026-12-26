# GEL K10 — une lane de correction ne modifie jamais ce fichier ; un changement voulu est
# nommé au journal de docs/audits/l5-chantiers/contrat-de-sortie.md §4
"""Gel K10 du module Chantiers : tests de caractérisation, écrits AVANT tout
code de la campagne L5. Ils décrivent ce que le serveur fait AUJOURD'HUI ; un
comportement surprenant est figé tel quel (voir docs/audits/l5-chantiers/lot1/
GEL-K10.md), jamais corrigé ici. Nouveau fichier car : gel K10 de campagne,
verrouillé en bloc.
"""
import datetime
import hashlib
import itertools
import json
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Client, Lead
from apps.installations import services
from apps.installations.models import (
    Installation, StageModele, StockReservation,
)
from apps.parametres.models import CompanyProfile
from apps.stock.models import MouvementStock, Produit
from apps.ventes.models import Devis, LigneDevis
from core import passe_outre
from core.events import devis_accepted

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations'
S = Installation.Statut

APP = Path(__file__).resolve().parent
ECHANTILLONS = APP / 'contract_samples'
ACTE_PUBLIC = APP.parent / 'documents' / 'contract_samples' / 'acte_public.json'

ORDRE = ['signe', 'materiel_commande', 'planifie', 'en_cours', 'installe',
         'receptionne', 'cloture']
LIBELLES = {
    'signe': 'Signé', 'materiel_commande': 'Matériel commandé',
    'planifie': 'Planifié', 'en_cours': 'En cours', 'installe': 'Installé',
    'receptionne': 'Réceptionné', 'cloture': 'Clôturé',
}
TXT_ANNULE = "Chantier annulé : réactivez-le avant de changer son statut."
TXT_REOUV_SANS_MOTIF = (
    "Ce chantier est CLÔTURÉ : sa réouverture exige un motif explicite "
    "(`motif_reouverture`), journalisé à l'historique.")
TXT_REOUV_NON_DIRECTEUR = (
    "Ce chantier est CLÔTURÉ : seul un Directeur peut le rouvrir "
    "(facturation, garantie et parc en aval le considèrent clos).")
TXT_ACOMPTE = (
    "Planification refusée : l'acompte de ce devis n'est pas encore "
    "encaissé (réglage société « acompte avant planification »).")


def _pas(old, new):
    return (f"Passage de {LIBELLES[old]} à {LIBELLES[new]} refusé : un pas "
            f"à la fois.")


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    n = next(_seq)
    return Company.objects.create(slug=f'gel-k10-{n}', nom=f'Gel K10 {n}')


def _responsable(company):
    return User.objects.create_user(
        username=f'gel-resp-{next(_seq)}', password='x', company=company,
        role_legacy='responsable')


def _directeur(company):
    from apps.roles.models import Role
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    role = Role.objects.create(
        company=company, nom='Directeur', est_systeme=True,
        permissions=list(DIRECTEUR_PERMISSIONS))
    u = User.objects.create_user(
        username=f'gel-dir-{next(_seq)}', password='x', company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


def _notes(inst):
    return [a.body or '' for a in inst.activites.all()]


# ─────────────────────────────────────────────────────────────────────────
# 1. Les sept pas et leur ordre
# ─────────────────────────────────────────────────────────────────────────
class SeptPasFigesTests(SimpleTestCase):
    def test_ordre_canonique_et_libelles(self):
        self.assertEqual([str(s) for s in Installation.STATUT_ORDER], ORDRE)
        libelles = dict(S.choices)
        for cle, libelle in LIBELLES.items():
            self.assertEqual(libelles[cle], libelle)

    def test_statuts_herites_et_rabattement(self):
        libelles = dict(S.choices)
        self.assertEqual(
            {k: libelles[k] for k in ('a_planifier', 'pose_en_cours', 'pose',
                                      'raccordement_onee', 'mise_en_service')},
            {'a_planifier': 'À planifier', 'pose_en_cours': 'Pose en cours',
             'pose': 'Posé', 'raccordement_onee': 'Raccordement ONEE',
             'mise_en_service': 'Mise en service'})
        self.assertEqual(
            {k: str(v) for k, v in Installation.LEGACY_STATUT_MAP.items()},
            {'a_planifier': 'signe', 'pose_en_cours': 'en_cours',
             'pose': 'installe', 'raccordement_onee': 'en_cours',
             'mise_en_service': 'receptionne'})
        self.assertEqual(len(libelles), 12)


class MatriceTransitionsTests(TestCase):
    """`raison_machine_etats` : 7 x 7, texte mot pour mot."""

    def setUp(self):
        self.company = _company()

    def _inst(self, statut, annule=False):
        return Installation.objects.create(
            company=self.company, reference=f'GEL-M-{next(_seq)}',
            statut=statut, annule=annule)

    def test_matrice_sept_par_sept(self):
        for old in ORDRE:
            inst = self._inst(old)
            for new in ORDRE:
                with self.subTest(old=old, new=new):
                    i, j = ORDRE.index(old), ORDRE.index(new)
                    attendu = None
                    if abs(i - j) > 1 and old != 'cloture':
                        attendu = _pas(old, new)
                    self.assertEqual(
                        services.raison_machine_etats(inst, new), attendu)

    def test_chantier_annule_refuse_tout_autre_statut(self):
        for old in ORDRE:
            inst = self._inst(old, annule=True)
            for new in ORDRE:
                with self.subTest(old=old, new=new):
                    attendu = None if old == new else TXT_ANNULE
                    self.assertEqual(
                        services.raison_machine_etats(inst, new), attendu)

    def test_statut_herite_compte_comme_son_canonique(self):
        inst = self._inst('mise_en_service')
        self.assertIsNone(services.raison_machine_etats(inst, 'receptionne'))
        self.assertIsNone(services.raison_machine_etats(inst, 'cloture'))
        self.assertEqual(services.raison_machine_etats(inst, 'signe'),
                         _pas('receptionne', 'signe'))


# ─────────────────────────────────────────────────────────────────────────
# 2. HTTP : refus, codes et textes ; réouverture du clôturé
# ─────────────────────────────────────────────────────────────────────────
def _bon_envoye():
    """Le chantier a un bon de commande fournisseur envoyé (ACHT1531)."""
    return mock.patch(
        'apps.installations.regles_etape.bon_envoye_existe', return_value=True)


class RefusHttpTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.resp = _responsable(self.company)
        self.dir = _directeur(self.company)
        self.inst = Installation.objects.create(
            company=self.company, reference=f'GEL-H-{next(_seq)}',
            statut=S.SIGNE)

    def _patch(self, user, corps, inst=None):
        inst = inst or self.inst
        return _api(user).patch(f'{BASE}/chantiers/{inst.id}/', corps,
                                format='json')

    def test_saut_en_avant_409_texte_exact(self):
        r = self._patch(self.resp, {'statut': 'receptionne'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(list(r.data['statut']), [_pas('signe', 'receptionne')])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'signe')

    def test_un_pas_en_avant_puis_recul_permis(self):
        # ACHT1531 (Reda, 24/12/2026) : ce pas manuel exige un bon envoyé.
        with _bon_envoye():
            r = self._patch(self.resp, {'statut': 'materiel_commande'})
        self.assertEqual(r.status_code, 200, r.data)
        r = self._patch(self.resp, {'statut': 'signe'})
        self.assertEqual(r.status_code, 200, r.data)

    def test_recul_de_deux_rangs_409(self):
        Installation.objects.filter(pk=self.inst.pk).update(statut='installe')
        r = self._patch(self.resp, {'statut': 'planifie'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(list(r.data['statut']), [_pas('installe', 'planifie')])

    def test_annule_409_texte_exact(self):
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        r = self._patch(self.resp, {'statut': 'materiel_commande'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(list(r.data['statut']), [TXT_ANNULE])


class ReouvertureClotureTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.resp = _responsable(self.company)
        self.dir = _directeur(self.company)
        self.inst = Installation.objects.create(
            company=self.company, reference=f'GEL-C-{next(_seq)}',
            statut=S.RECEPTIONNE)
        r = _api(self.resp).patch(f'{BASE}/chantiers/{self.inst.id}/',
                                  {'statut': 'cloture'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()

    def _patch(self, user, corps, **entete):
        return _api(user).patch(f'{BASE}/chantiers/{self.inst.id}/', corps,
                                format='json', **entete)

    def test_verrou_pose_a_l_entree_et_date_cloture(self):
        self.assertTrue(self.inst.cloture_verrouillee)
        self.assertIsNotNone(self.inst.date_cloture)

    def test_sans_motif_409_texte_exact_pour_tous(self):
        for user in (self.resp, self.dir):
            with self.subTest(user=user.username):
                r = self._patch(user, {'statut': 'en_cours'})
                self.assertEqual(r.status_code, 409, r.data)
                self.assertEqual(list(r.data['statut']),
                                 [TXT_REOUV_SANS_MOTIF])

    def test_non_directeur_avec_motif_403(self):
        r = self._patch(self.resp, {'statut': 'en_cours',
                                    'motif_reouverture': 'Réserve'})
        self.assertEqual(r.status_code, 403, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'cloture')

    def test_directeur_avec_motif_200_note_et_verrou_leve(self):
        r = self._patch(self.dir, {'statut': 'en_cours',
                                   'motif_reouverture': 'Réserve client'},
                        HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'en_cours')
        self.assertFalse(self.inst.cloture_verrouillee)
        self.assertIn('Chantier CLÔTURÉ rouvert par un Directeur — motif : '
                      'Réserve client', _notes(self.inst))

    def test_reouverture_vers_n_importe_quel_rang(self):
        r = self._patch(self.dir, {'statut': 'signe',
                                   'motif_reouverture': 'Erreur de saisie'},
                        HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'signe')


# ─────────────────────────────────────────────────────────────────────────
# 3. Gardes : acompte, matériel commandé, passe-outre
# ─────────────────────────────────────────────────────────────────────────
class _ChantierDevis(TestCase):
    def _monter(self, statut=S.MATERIEL_COMMANDE):
        self.company = _company()
        self.resp = _responsable(self.company)
        self.dir = _directeur(self.company)
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau GEL', sku='PAN-GEL',
            prix_vente=Decimal('100'), quantite_stock=50)
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Site', prenom='Client',
            email=f'gel-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Site', prenom='Client',
            stage='SIGNED', type_installation='residentiel')
        self.devis = Devis.objects.create(
            company=self.company, reference=f'DEV-GEL-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=self.devis, produit=self.panneau, designation='Panneau',
            quantite=Decimal('10'), prix_unitaire=Decimal('100'))
        devis_accepted.send(sender=None, devis=self.devis, user=self.resp,
                            ancien_statut='envoye')
        self.inst = Installation.objects.get(devis=self.devis)
        Installation.objects.filter(pk=self.inst.pk).update(statut=statut)
        self.inst.refresh_from_db()
        self.api = _api(self.resp)

    def _exiger_acompte(self):
        p = CompanyProfile.get(self.company)
        p.exiger_acompte_avant_planification = True
        p.save(update_fields=['exiger_acompte_avant_planification'])


class GardeAcompteTests(_ChantierDevis):
    def setUp(self):
        self._monter()
        self._exiger_acompte()

    def test_patch_planifie_sans_acompte_409_texte_exact(self):
        r = self.api.patch(f'{BASE}/chantiers/{self.inst.id}/',
                           {'statut': 'planifie'}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(list(r.data['statut']), [TXT_ACOMPTE])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'materiel_commande')

    def test_motif_vide_refuse_motif_rempli_passe_avec_note(self):
        url = f'{BASE}/chantiers/{self.inst.id}/'
        r = self.api.patch(url, {'statut': 'planifie',
                                 'motif_override_acompte': '  '},
                           format='json')
        self.assertEqual(r.status_code, 409, r.data)
        r = self.api.patch(url, {'statut': 'planifie',
                                 'motif_override_acompte': 'Client VIP'},
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'planifie')
        self.assertIn('Planifié sans acompte — motif : Client VIP',
                      _notes(self.inst))

    def test_planifier_pose_409_corps_exact_et_aucun_motif_accepte(self):
        url = f'{BASE}/chantiers/{self.inst.id}/planifier-pose/'
        jour = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()
        r = self.api.post(url, {'date_pose_prevue': jour}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['field'], 'date_prevue')
        self.assertEqual(r.data['code'], 'acompte_non_encaisse')
        self.assertEqual(
            r.data['detail'],
            TXT_ACOMPTE + " Encaissez-le, ou un responsable passe outre "
            "depuis la fiche du chantier.")
        r = self.api.post(url, {'date_pose_prevue': jour,
                                'motif_override_acompte': 'VIP'},
                          format='json')
        # Corps réel (views/assistant.py::_corps_planifier -> _refus) :
        # ValidationError {detail, field, code} ; la clé `error` est ajoutée
        # par le gestionnaire d'erreurs commun. `motif_override_acompte`
        # n'est PAS une clé du corps : il est nommé dans `field`/`detail`.
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(r.data['field'], 'motif_override_acompte')
        self.assertEqual(r.data['code'], 'champ_refuse')
        self.assertEqual(
            r.data['detail'],
            'motif_override_acompte : champ non accepté (seulement '
            'date_pose_prevue, date_pose_fin_prevue, technicien, '
            'creer_intervention).')
        self.assertIn('error', r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, 'materiel_commande')

    def test_planifier_pose_date_passee_409(self):
        url = f'{BASE}/chantiers/{self.inst.id}/planifier-pose/'
        hier = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        r = self.api.post(url, {'date_pose_prevue': hier}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual((r.data['field'], r.data['code']),
                         ('date_pose_prevue', 'date_passee'))


class GardeMaterielCommandeTests(TestCase):
    """« Matériel commandé » exige des BCF ENVOYÉS qui couvrent le besoin :
    cas existants dans tests_revue_chantier_appro.py::CommanderBesoinTests
    (test_brouillon_ne_securise_pas_le_gate,
    test_etapes_amorcees_materiel_commande_a_l_envoi). Ici : la garde
    elle-même, sans BCF."""

    def test_sans_besoin_ni_bcf_avance_a_materiel_commande(self):
        """Comportement RÉEL figé (écart à la décision « Matériel commandé =
        BCF envoyés », voir GEL-K10.md) : un chantier SANS devis, donc sans
        nomenclature, a un besoin vide (stock/services.py::
        compute_besoin_materiel renvoie []), donc « zéro manque » : la
        couverture est vide-vraie et
        installations/services.py::avancer_materiel_commande_si_couvert
        passe Signé -> Matériel commandé SANS aucun BCF."""
        company = _company()
        user = _responsable(company)
        inst = Installation.objects.create(
            company=company, reference=f'GEL-MC-{next(_seq)}',
            statut=S.SIGNE)
        res = services.avancer_materiel_commande_si_couvert(inst, user)
        inst.refresh_from_db()
        self.assertEqual(res, (True, None))
        self.assertEqual(inst.statut, 'materiel_commande', res)


class PasseOutreConstantesTests(SimpleTestCase):
    def test_constantes(self):
        self.assertEqual(passe_outre.ENTETE, 'X-Taqinor-Passe-Outre')
        self.assertEqual(passe_outre.VALEUR, 'directeur')
        self.assertEqual(passe_outre.CLE, 'passe_outre')
        self.assertEqual(passe_outre.CLE_EFFET, 'passe_outre_effet')
        self.assertEqual(passe_outre.PREFIXE_JOURNAL,
                         'Passe-outre du directeur')


class PasseOutreChampsGelesTests(TestCase):
    """Forme du 409 marqué, en-tête et ligne de journal (champs gelés d'un
    chantier clôturé). Idem tests_aud326_cloture_gelee.py::
    ChampsGelesPasseOutreTests ; figé ici en bloc."""

    def setUp(self):
        self.company = _company()
        self.resp = _responsable(self.company)
        self.dir = _directeur(self.company)
        self.inst = Installation.objects.create(
            company=self.company, reference=f'GEL-PO-{next(_seq)}',
            statut=S.CLOTURE, cloture_verrouillee=True,
            puissance_installee_kwc=Decimal('6.50'))

    def _patch(self, user, **extra):
        return _api(user).patch(
            f'{BASE}/chantiers/{self.inst.id}/',
            {'puissance_installee_kwc': '7'}, format='json', **extra)

    def test_equipe_400_directeur_409_marque_puis_200_journalise(self):
        from apps.audit.models import AuditLog
        r = self._patch(self.resp)
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('Chantier clôturé', str(r.data))
        r = self._patch(self.dir)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('Chantier clôturé', r.data['detail'])
        self.assertIn('6.50', r.data['passe_outre_effet'])
        self.assertFalse(AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur').exists())
        r = self._patch(self.dir, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 200, r.data)
        ligne = AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur').first()
        self.assertIsNotNone(ligne)
        self.assertTrue(ligne.detail.startswith(
            'Passe-outre du directeur : Modification des champs gelés du '
            f'chantier clôturé {self.inst.reference}'), ligne.detail)


# ─────────────────────────────────────────────────────────────────────────
# 4. Effets des pas : stock, dates, parc/réception
# ─────────────────────────────────────────────────────────────────────────
class EffetsDesPasTests(_ChantierDevis):
    def setUp(self):
        self._monter(statut=S.SIGNE)
        # ACHT1531 (Reda, 24/12/2026) : le premier pas exige un bon envoyé.
        bon = _bon_envoye()
        bon.start()
        self.addCleanup(bon.stop)

    def _pas(self, statut):
        r = self.api.patch(f'{BASE}/chantiers/{self.inst.id}/',
                           {'statut': statut}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()

    def _sorties(self):
        return list(MouvementStock.objects.filter(
            reference=self.inst.reference, produit=self.panneau,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE
        ).values_list('quantite', flat=True))

    def test_reservation_a_la_creation_sortie_a_installe(self):
        resas = StockReservation.objects.filter(
            installation=self.inst, produit=self.panneau)
        self.assertEqual([(r.quantite, r.active, r.consomme) for r in resas],
                         [(10, True, False)])
        for statut in ('materiel_commande', 'planifie', 'en_cours'):
            self._pas(statut)
            self.assertEqual(self._sorties(), [])
        self._pas('installe')
        self.assertEqual(self._sorties(), [10])
        self.assertTrue(StockReservation.objects.get(
            installation=self.inst, produit=self.panneau).consomme)
        self.assertTrue(any(n.startswith('Stock consommé — ')
                            for n in _notes(self.inst)), _notes(self.inst))

    def test_installe_rejoue_ne_ressort_rien(self):
        for statut in ('materiel_commande', 'planifie', 'en_cours',
                       'installe', 'en_cours', 'installe'):
            self._pas(statut)
        self.assertEqual(self._sorties(), [10])

    def test_dates_estampillees_au_fil_des_pas(self):
        self._pas('materiel_commande')
        self.assertIsNotNone(self.inst.date_materiel_commande)
        for statut in ('planifie', 'en_cours', 'installe', 'receptionne',
                       'cloture'):
            self._pas(statut)
        for champ in ('date_pose_prevue', 'date_pose_reelle',
                      'date_reception', 'date_cloture'):
            self.assertIsNotNone(getattr(self.inst, champ), champ)
        self.assertTrue(self.inst.cloture_verrouillee)
        self.assertFalse(StockReservation.objects.filter(
            installation=self.inst, active=True, consomme=False).exists())


# ─────────────────────────────────────────────────────────────────────────
# 5. Contrats JSON : jeu de clés servi, et empreinte des cinq fichiers
# ─────────────────────────────────────────────────────────────────────────
EMPREINTES = {
    ECHANTILLONS / 'chantier_approvisionnement.json':
        'e92e4463c07812c85de617451e860d2ff424c018b2ef580610ee944195636940',
    ECHANTILLONS / 'calepinage_retenu.json':
        '7b787f5d6a19c448a162ff58a2f77247facb8dd27911c20269e65f6b39375ec6',
    # Recalé par l'orchestrateur le 26/12/2026 sur la décision D-CHL5-55 du
    # fondateur : dater une pose ne change plus le responsable du chantier.
    # Seul le texte « pourquoi » de l'échantillon a changé (commit ebf6702f84).
    ECHANTILLONS / 'chantier_planifier_pose.json':
        'cfe835d727a2cadea1e46a7b562e2d9ff485672aaea6e57c31efa20585a33fe3',
    ECHANTILLONS / 'etapes_chantier.json':
        '083ed3e418a9243f85efade11601a5208e19de51fd56f86d2b26eac9b36e8273',
    ACTE_PUBLIC:
        'd4ae8788cdf4a5e8387ec3a9c902a8840f75e9a11636ba562765378fa8a97bdb',
}


class EmpreintesContratsTests(SimpleTestCase):
    """Changer un de ces cinq fichiers est un acte nommé : il se déclare au
    journal de contrat-de-sortie.md §4 et ici, dans le même commit."""

    def test_sha256_des_cinq_contrats(self):
        for chemin, attendu in EMPREINTES.items():
            with self.subTest(fichier=chemin.name):
                self.assertTrue(chemin.is_file(), chemin)
                self.assertEqual(
                    hashlib.sha256(chemin.read_bytes()).hexdigest(), attendu)


class ContratEtapesChantierTests(TestCase):
    """Seul contrat sans test de jeu de clés avant ce gel : GET
    /etapes-chantier/ contre `etapes_chantier.json`. Les quatre autres :
    chantier_approvisionnement -> tests_revue_chantier_appro.py::
    ApprovisionnementEndpointTests::test_cles_exactes_du_contrat ;
    calepinage_retenu -> tests_cal245_bloc_calepinage.py ;
    chantier_planifier_pose -> tests_acht_replanifier.py::
    PlanifierPoseAssistantTests ; acte_public -> documents/tests/
    test_contrats_api.py."""

    def test_cles_servies_egales_a_l_echantillon(self):
        echantillon = json.loads(
            (ECHANTILLONS / 'etapes_chantier.json').read_text('utf-8'))
        company = _company()
        user = _directeur(company)
        StageModele.objects.create(
            company=company, cle='gel_appro', libelle='Approvisionnement',
            ordre=1, bloquant=True, statut_legacy='materiel_commande')
        r = _api(user).get(f'{BASE}/etapes-chantier/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.data), set(echantillon['exemple']))
        ligne = r.data['results'][0]
        attendu = set(echantillon['exemple']['results'][0])
        # Écart réel figé : le serveur sert `exige_hse`
        # (serializers_stage.py::StageModeleSerializer.Meta.fields, CIQ623),
        # absent de l'échantillon (dont le sha256 est figé plus haut).
        self.assertEqual(set(ligne) - attendu, {'exige_hse'})
        self.assertEqual(attendu - set(ligne), set())
        self.assertEqual(set(ligne), attendu | {'exige_hse'})
        vide = _api(_directeur(_company())).get(f'{BASE}/etapes-chantier/')
        self.assertEqual(set(vide.data), set(echantillon['exemple_vide']))
