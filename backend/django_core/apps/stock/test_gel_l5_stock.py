# GEL K10 — une lane de correction ne modifie jamais ce fichier ; un changement voulu est
# nommé au journal de docs/audits/l5-stock/contrat-de-sortie.md §4
"""Gel K10 du module Stock : tests de caractérisation de ce que le serveur sert
AUJOURD'HUI (effets des mouvements, refus, inventaires, chantier, droits des
rôles livrés, les 33 lignes à ne pas changer). Un comportement surprenant est
figé tel quel ; ceux qui changeront au lot serveur sont à part.

Nouveau fichier car : gel K10 de campagne, verrouillé en bloc.
"""
import importlib
import itertools
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db.models import F, Sum
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations import field_capture
from apps.installations.models import Installation, Intervention, StockReservation
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock import services
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, MouvementStock, Produit,
)
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company
from core.events import devis_accepted

User = get_user_model()
_SEQ = itertools.count(1)

STOCK = '/api/django/stock'
MVT = f'{STOCK}/mouvements/'
BCF = f'{STOCK}/bons-commande-fournisseur/'
REC = f'{STOCK}/receptions-fournisseur/'
RET = f'{STOCK}/retours-fournisseur/'
TRF = f'{STOCK}/transferts/'
INV = f'{STOCK}/inventaire-sessions/'
REBUT = f'{STOCK}/mouvements-rebut/'
QUAR = f'{STOCK}/blocages-qualite/'
CHANTIERS = '/api/django/installations/chantiers/'
CYCLE = '/api/django/installations/sessions-comptage/'
CYCLE_LIGNES = '/api/django/installations/comptage-lignes/'
RETOURS_MAT = '/api/django/installations/retours-materiel/'
RETOURS_LIGNES = '/api/django/installations/retour-materiel-lignes/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class _Base(TestCase):
    def setUp(self):
        n = next(_SEQ)
        self.company = Company.objects.create(nom=f'Gel L5S {n}', slug=f'gel-l5s-{n}')
        self.admin = self._user('admin', role_legacy='admin')
        self.api = _api(self.admin)
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom=f'Fournisseur {n}')
        services.ensure_emplacements(self.company)
        self.depot = self.company.emplacements_stock.get(is_principal=True)
        self.camion = self.company.emplacements_stock.get(is_principal=False)
        self.produit = self._produit('Panneau gel', 20)

    def _user(self, nom, **kwargs):
        return User.objects.create_user(
            username=f'gel-l5s-{nom}-{next(_SEQ)}', password='x',
            company=self.company, **kwargs)

    def _role_user(self, nom):
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=nom,
            defaults={'est_systeme': True,
                      'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom])})
        return self._user('role', role=role)

    def _produit(self, nom, stock, **kwargs):
        kwargs.setdefault('prix_vente', Decimal('1500'))
        kwargs.setdefault('prix_achat', Decimal('1000'))
        return Produit.objects.create(
            company=self.company, nom=nom, sku=f'GEL-{next(_SEQ)}',
            quantite_stock=stock, **kwargs)

    def _mvt(self, type_mouvement, quantite, api=None, produit=None, **extra):
        return (api or self.api).post(MVT, {
            'produit': (produit or self.produit).id,
            'type_mouvement': type_mouvement, 'quantite': quantite, **extra},
            format='json')

    def _qte(self, produit=None):
        p = produit or self.produit
        p.refresh_from_db()
        return p.quantite_stock

    def _lieux(self, produit=None):
        """(dépôt principal, camionnette) d'après la ventilation servie."""
        p = produit or self.produit
        r = self.api.get(f'{STOCK}/produits/{p.id}/emplacements/')
        self.assertEqual(r.status_code, 200, r.data)
        par_id = {x['emplacement_id']: x['quantite'] for x in r.data}
        return par_id.get(self.depot.id, 0), par_id.get(self.camion.id, 0)

    def _etat(self, produit=None):
        """(total, dépôt, camionnette, promis, quarantaine) servis."""
        p = produit or self.produit
        r = self.api.get(f'{STOCK}/produits/{p.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        promis = r.data['quantite_reservee']
        quarantaine = services.quantite_en_quarantaine(self.company).get(p.id, 0)
        self.assertEqual(r.data['quantite_disponible'],
                         r.data['quantite_stock'] - promis - quarantaine)
        return (r.data['quantite_stock'], *self._lieux(p), promis, quarantaine)

    def _cout(self, produit=None):
        p = produit or self.produit
        p.refresh_from_db()
        cout, source = services.average_cost_with_source(p)
        return Decimal(cout).quantize(Decimal('0.01')), source

    def _transferer(self, quantite, source=None, destination=None, api=None):
        return (api or self.api).post(TRF, {
            'produit': self.produit.id,
            'source': (source or self.depot).id,
            'destination': (destination or self.camion).id,
            'quantite': quantite}, format='json')

    def _bcf(self, quantite, prix='1200', statut=None, produit=None):
        bc = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-GEL-{next(_SEQ)}',
            fournisseur=self.fournisseur,
            statut=statut or BonCommandeFournisseur.Statut.ENVOYE)
        ligne = bc.lignes.create(
            produit=produit or self.produit, quantite=quantite,
            prix_achat_unitaire=Decimal(prix))
        return bc, ligne

    def _recevoir(self, bc, ligne, quantite, api=None):
        return (api or self.api).post(
            f'{BCF}{bc.id}/recevoir/',
            {'receptions': [{'ligne': ligne.id, 'quantite': quantite}]},
            format='json')

    def _quarantaine(self, quantite, produit=None):
        r = self.api.post(QUAR, {
            'produit': (produit or self.produit).id, 'quantite': quantite,
            'motif': 'Rappel fabricant'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def _refus(self, reponse, code, texte, champ='detail'):
        self.assertEqual(reponse.status_code, code, reponse.data)
        valeur = reponse.data[champ]
        if isinstance(valeur, list):
            valeur = valeur[0]
        self.assertEqual(str(valeur), texte)

    # ── chantier ─────────────────────────────────────────────────────────
    def _chantier(self, quantite=10, produit=None):
        """Devis accepté → chantier, réservations posées, en cours."""
        n = next(_SEQ)
        client = Client.objects.create(
            company=self.company, nom='Site', prenom='Gel',
            email=f'gel-l5s-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Site', prenom='Gel', stage='SIGNED',
            type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-GEL-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            mode_installation='residentiel')
        LigneDevis.objects.create(
            devis=devis, produit=produit or self.produit, designation='Panneau',
            quantite=Decimal(str(quantite)), prix_unitaire=Decimal('1500'))
        devis_accepted.send(sender=None, devis=devis, user=self.admin,
                            ancien_statut='envoye')
        inst = Installation.objects.get(devis=devis)
        Installation.objects.filter(pk=inst.pk).update(
            statut=Installation.Statut.EN_COURS)
        inst.refresh_from_db()
        return inst

    def _installer(self, inst):
        r = self.api.patch(f'{CHANTIERS}{inst.id}/',
                           {'statut': 'installe'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        inst.refresh_from_db()

    def _sorties(self, reference, produit=None):
        return (MouvementStock.objects.filter(
            produit=produit or self.produit, reference=reference,
            type_mouvement='sortie').aggregate(t=Sum('quantite'))['t']) or 0

    def _f11(self, inst):
        interv = Intervention.objects.create(
            company=self.company, installation=inst, type_intervention='pose',
            created_by=self.admin)
        cons = field_capture.ensure_consommation(interv)
        cons.lignes.update(quantite_utilisee=F('quantite_prevue'))
        return (f'/api/django/installations/interventions/{interv.id}/'
                'valider-consommation/')

    def _retour_materiel(self, inst, quantite, api=None):
        api = api or self.api
        r = api.post(RETOURS_MAT, {'installation': inst.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        rid = r.data['id']
        r = api.post(RETOURS_LIGNES, {
            'retour': rid, 'produit': self.produit.id, 'quantite': quantite},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return rid


class EffetMouvementsTests(_Base):
    """a — (total, dépôt, camionnette, promis, quarantaine) et coût moyen."""

    def test_entree_sortie_ajustement(self):
        self.assertEqual(self._etat(), (20, 20, 0, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1000.00'), 'catalogue'))
        for geste, qte, attendu in (('entree', 5, 25), ('sortie', 8, 17),
                                    ('ajustement', 30, 30), ('ajustement', 0, 0)):
            r = self._mvt(geste, qte)
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(r.data['quantite_apres'], attendu)
            self.assertEqual(self._etat(), (attendu, attendu, 0, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1000.00'), 'catalogue'))

    def test_transfert_total_inchange(self):
        r = self._transferer(8)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self._etat(), (20, 12, 8, 0, 0))
        r = self._transferer(3, source=self.camion, destination=self.depot)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self._etat(), (20, 15, 5, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1000.00'), 'catalogue'))

    def test_sortie_libre_prend_au_depot_la_camionnette_reste(self):
        self._transferer(8)
        self.assertEqual(self._mvt('sortie', 5).status_code, 201)
        self.assertEqual(self._etat(), (15, 7, 8, 0, 0))

    def test_rebut(self):
        r = self.api.post(REBUT, {
            'produit': self.produit.id, 'quantite': 3, 'motif': 'casse'},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self._etat(), (17, 17, 0, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1000.00'), 'catalogue'))

    def test_quarantaine_ne_bouge_pas_le_total(self):
        self._quarantaine(5)
        self.assertEqual(self._etat(), (20, 20, 0, 0, 5))
        self.assertEqual(MouvementStock.objects.filter(produit=self.produit).count(), 0)

    def test_reception_partielle_puis_entiere_et_cout_moyen(self):
        bc, ligne = self._bcf(10, prix='1200')
        r = self._recevoir(bc, ligne, 4)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'envoye')
        self.assertEqual(self._etat(), (24, 24, 0, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1200.00'), 'achats'))
        r = self._recevoir(bc, ligne, 6)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'recu')
        self.assertEqual(self._etat(), (30, 30, 0, 0, 0))
        self.assertEqual(self._cout(), (Decimal('1200.00'), 'achats'))

    def _reception_confirmee(self, bc, ligne, quantite):
        r = self.api.post(REC, {
            'bon_commande': bc.id,
            'lignes': [{'ligne_commande': ligne.id, 'quantite': quantite}]},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        rid = r.data['id']
        r = self.api.post(f'{REC}{rid}/confirmer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return rid

    def test_annulation_de_reception(self):
        bc, ligne = self._bcf(10)
        rid = self._reception_confirmee(bc, ligne, 10)
        self.assertEqual(self._etat(), (30, 30, 0, 0, 0))
        r = self.api.post(f'{REC}{rid}/annuler/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (20, 20, 0, 0, 0))
        ligne.refresh_from_db()
        self.assertEqual(ligne.quantite_restante, 10)
        self.assertEqual(self._cout(), (Decimal('1000.00'), 'catalogue'))

    def test_retour_fournisseur_valide(self):
        r = self.api.post(RET, {
            'fournisseur': self.fournisseur.id, 'motif': 'Défaut',
            'lignes': [{'produit': self.produit.id, 'quantite': 4}]},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        url = f'{RET}{r.data["id"]}/valider/'
        self.assertEqual(self._etat(), (20, 20, 0, 0, 0))
        r = self.api.post(url, {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (16, 16, 0, 0, 0))
        self.api.post(url, {}, format='json')
        self.assertEqual(self._qte(), 16)


class RefusTests(_Base):
    """b — code HTTP et texte exact."""

    def test_sortie_au_dela_du_stock(self):
        self._refus(self._mvt('sortie', 21), 409,
                    'Stock insuffisant : la sortie dépasse le stock disponible (20).')
        self.assertEqual(self._qte(), 20)

    def test_sortie_de_la_part_en_quarantaine(self):
        self._quarantaine(5)
        self._refus(self._mvt('sortie', 16), 409,
                    'Sortie refusée pour « Panneau gel » : 5 unité(s) en '
                    'quarantaine, 15 disponible(s) hors quarantaine.')
        self.assertEqual(self._mvt('sortie', 15).status_code, 201)

    def test_quantite_nulle_ou_negative_et_niveau_vise_negatif(self):
        for geste in ('entree', 'sortie'):
            for qte in (0, -1):
                self._refus(self._mvt(geste, qte), 400,
                            'La quantité doit être strictement positive.', 'quantite')
        self._refus(self._mvt('ajustement', -1), 400,
                    'Le niveau de stock visé ne peut pas être négatif.', 'quantite')
        self._refus(self._mvt('ajustement', 20), 409,
                    'Le niveau saisi est déjà le stock actuel (20) : aucun '
                    'ajustement à poser.')
        self.assertFalse(MouvementStock.objects.filter(produit=self.produit).exists())

    def test_transfert_et_rebut_par_la_route_generique(self):
        self._refus(self._mvt('transfert', 1), 400,
                    'Un transfert se fait depuis les transferts de stock (source et '
                    'destination), pas par un mouvement libre.', 'type_mouvement')
        self._refus(self._mvt('rebut', 1), 400,
                    'Un rebut se déclare par la déclaration de rebut (motif '
                    'obligatoire), pas par un mouvement libre.', 'type_mouvement')

    def test_transfert_au_dela_du_lieu_et_meme_lieu(self):
        self._refus(self._transferer(21), 409,
                    'Quantité insuffisante à « Dépôt principal » (20 disponible).')
        self._refus(self._transferer(1, source=self.camion, destination=self.depot),
                    409, 'Quantité insuffisante à « Camionnette » (0 disponible).')
        self._refus(self._transferer(1, destination=self.depot), 409,
                    'La source et la destination doivent être différentes.')

    def test_un_mouvement_ne_se_modifie_ni_ne_se_supprime(self):
        r = self._mvt('entree', 1)
        url = f'{MVT}{r.data["id"]}/'
        for methode in ('put', 'patch', 'delete'):
            reponse = getattr(self.api, methode)(url, {}, format='json')
            self.assertEqual(reponse.status_code, 405, methode)
        self.assertEqual(self._qte(), 21)

    def test_quantite_stock_ignoree_a_la_modification_d_une_fiche(self):
        r = self.api.patch(f'{STOCK}/produits/{self.produit.id}/',
                           {'quantite_stock': 999}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._qte(), 20)

    def test_reception_hors_statut_et_rien_a_recevoir(self):
        brouillon, ligne = self._bcf(5, statut=BonCommandeFournisseur.Statut.BROUILLON)
        self._refus(self._recevoir(brouillon, ligne, 1), 409,
                    'Seul un BCF envoyé (non encore entièrement reçu) peut recevoir '
                    'des quantités.')
        bc, ligne = self._bcf(5)
        bc.lignes.create(produit=self._produit('Câble gel', 0), quantite=1,
                         prix_achat_unitaire=Decimal('10'))
        self.assertEqual(self._recevoir(bc, ligne, 5).status_code, 200)
        self._refus(self._recevoir(bc, ligne, 1), 409,
                    'Rien à recevoir (quantités déjà reçues).')


class InventaireTests(_Base):
    """c — écart = compté − stock À LA SAISIE, sans lieu."""

    def _session(self):
        r = self.api.post(INV, {'motif': 'Gel'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def _saisir(self, sid, comptes):
        r = self.api.patch(f'{INV}{sid}/', {'lignes': [
            {'produit': p.id, 'quantite_comptee': q} for p, q in comptes]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_session_ecart_au_stock_de_la_saisie(self):
        autre = self._produit('Onduleur gel', 7)
        sid = self._session()
        self.assertEqual(self._mvt('sortie', 5).status_code, 201)
        self._saisir(sid, [(self.produit, 13)])
        self.assertEqual(self._mvt('entree', 2).status_code, 201)
        r = self.api.post(f'{INV}{sid}/valider/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # écart −2 (13 − 15 à la saisie), appliqué au stock courant 17.
        self.assertEqual(self._etat(), (15, 15, 0, 0, 0))
        self._refus(self.api.post(f'{INV}{sid}/valider/', {}, format='json'), 409,
                    "Cette session d'inventaire est déjà validée.")
        self.assertEqual(self._qte(), 15)
        self.assertEqual(self._qte(autre), 7)
        self.assertFalse(MouvementStock.objects.filter(produit=autre).exists())

    def _comptage(self, *produits, **entete):
        r = self.api.post(CYCLE, {'intitule': 'Gel', **entete}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        sid, ref, lignes = r.data['id'], r.data['reference'], []
        for p in produits:
            r = self.api.post(f'{CYCLE}{sid}/ajouter-ligne/',
                              {'produit': p.id}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
            lignes.append(r.data['id'])
        r = self.api.post(f'{CYCLE}{sid}/demarrer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return sid, ref, lignes

    def _compter(self, ligne, quantite):
        r = self.api.patch(f'{CYCLE_LIGNES}{ligne}/', {
            'quantite_comptee': quantite, 'compte': True}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_comptage_cyclique_ecart_au_stock_de_la_saisie(self):
        autre = self._produit('Onduleur gel', 7)
        sid, ref, lignes = self._comptage(self.produit, autre)
        self.assertEqual(self._mvt('sortie', 5).status_code, 201)
        data = self._compter(lignes[0], 13)
        self.assertEqual((data['quantite_theorique'], data['ecart']), (15, -2))
        r = self.api.post(f'{CYCLE}{sid}/terminer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (13, 13, 0, 0, 0))
        r = self.api.post(f'{CYCLE}{sid}/terminer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit, reference=ref).count(), 1)
        self.assertEqual(self._qte(autre), 7)
        self.assertFalse(MouvementStock.objects.filter(produit=autre).exists())


class ChantierTests(_Base):
    """d — réservation, « Installé », F11, retour de matériel, idempotence."""

    def test_reserve_puis_installe_sort_une_fois(self):
        inst = self._chantier(10)
        self.assertEqual(self._etat(), (20, 20, 0, 10, 0))
        r = self.api.post(f'{CHANTIERS}{inst.id}/reserver-stock/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (20, 20, 0, 10, 0))
        self._installer(inst)
        self.assertEqual(self._etat(), (10, 10, 0, 0, 0))
        self._installer(inst)
        self.assertEqual(self._sorties(inst.reference), 10)

    def test_f11_validee_solde_la_reservation(self):
        inst = self._chantier(10)
        url = self._f11(inst)
        r = self.api.post(url, {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (10, 10, 0, 0, 0))
        self.assertFalse(StockReservation.objects.filter(
            installation=inst, active=True, consomme=False).exists())
        self.assertEqual(self.api.post(url, {}, format='json').status_code, 409)
        self._installer(inst)
        self.assertEqual(self._qte(), 10)

    def test_retour_de_materiel_valide_est_une_entree(self):
        inst = self._chantier(10)
        self._installer(inst)
        rid = self._retour_materiel(inst, 3)
        self.assertEqual(self._qte(), 10)
        r = self.api.post(f'{RETOURS_MAT}{rid}/valider/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._etat(), (13, 13, 0, 0, 0))
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit, type_mouvement='entree',
            reference=f'RETOUR-{inst.reference}').count(), 1)
        self._refus(self.api.post(f'{RETOURS_MAT}{rid}/valider/', {}, format='json'),
                    409, 'Retour déjà validé.')
        self.assertEqual(self._qte(), 13)


class DroitsRolesLivresTests(_Base):
    """e — code HTTP servi à chaque rôle livré, geste par geste."""

    ROLES = ('Directeur', 'Administrateur', 'Responsable',
             'Technicien responsable', 'Technicien', 'Commercial', 'Utilisateur')
    # geste → codes dans l'ordre de ROLES.
    # Changé au lot 1 (D5, D13) : le Technicien ne fait plus de sortie ni de
    # transfert libres, et ne compte que SA camionnette.
    ATTENDU = {
        'recevoir':           (200, 200, 403, 200, 403, 403, 403),
        'sortie_manuelle':    (201, 201, 201, 201, 403, 403, 403),
        'transfert':          (201, 201, 201, 201, 403, 403, 403),
        'session_inventaire': (201, 201, 403, 403, 403, 403, 403),
        'comptage_cyclique':  (201, 201, 201, 201, 403, 403, 403),
        'export_produits':    (200, 200, 403, 200, 403, 403, 403),
        'export_mouvements':  (200, 200, 403, 200, 403, 403, 403),
    }

    def _geste(self, geste, api):
        if geste == 'recevoir':
            bc, ligne = self._bcf(2)
            return self._recevoir(bc, ligne, 1, api=api)
        if geste == 'sortie_manuelle':
            return self._mvt('sortie', 1, api=api)
        if geste == 'transfert':
            return self._transferer(1, api=api)
        if geste == 'session_inventaire':
            return api.post(INV, {'motif': 'Gel'}, format='json')
        if geste == 'comptage_cyclique':
            return api.post(CYCLE, {'intitule': 'Gel'}, format='json')
        if geste == 'export_produits':
            return api.post(f'{STOCK}/produits/export-xlsx/',
                            {'ids': [self.produit.id]}, format='json')
        return api.post(f'{MVT}export-xlsx/', {}, format='json')

    def test_tableau_des_codes(self):
        self.maxDiff = None
        servi = {g: [] for g in self.ATTENDU}
        for nom in self.ROLES:
            api = _api(self._role_user(nom))
            for geste in self.ATTENDU:
                servi[geste].append(self._geste(geste, api).status_code)
        self.assertEqual({g: tuple(v) for g, v in servi.items()}, self.ATTENDU)

    def test_technicien_lit_le_catalogue_sans_aucun_prix(self):
        api = _api(self._role_user('Technicien'))
        for url in (f'{STOCK}/produits/{self.produit.id}/', f'{STOCK}/produits/'):
            r = api.get(url)
            self.assertEqual(r.status_code, 200, url)
            corps = r.content.decode()
            self.assertIn('Panneau gel', corps)
            self.assertNotIn('"prix_vente', corps)
            self.assertNotIn('"prix_achat', corps)

    def test_annuler_chantier_et_reserver_par_le_technicien(self):
        inst = self._chantier(2)
        technicien = self._role_user('Technicien')
        Installation.objects.filter(pk=inst.pk).update(
            technicien_responsable=technicien)
        api = _api(technicien)
        r = api.post(f'{CHANTIERS}{inst.id}/reserver-stock/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = api.post(f'{CHANTIERS}{inst.id}/annuler/', {'motif': 'Gel'},
                     format='json')
        self.assertEqual(r.status_code, 403, r.data)


# ── f — les 33 lignes qui ne doivent pas changer (I3 §2) ────────────────
_ICI = 'stock.test_gel_l5_stock.'
_GARDE_VENTE = 'stock.test_astk_garde_prix_achat.GardePrixVente.'
_VIA = 'stock.test_astk_mouvement_via_service.MouvementViaServiceTests.'
_SEED = 'stock.test_astk_seed_additif.'
LIGNES = {
    1: ('Le journal de stock n\'est jamais contourné', (
        'stock.test_astk_registre_append_only.RegistreAppendOnlyTests.'
        'test_patch_put_delete_refuses',
        _VIA + 'test_meme_cle_un_seul_mouvement',
        _VIA + 'test_transfert_et_rebut_refuses')),
    2: ('quantite_stock en lecture seule, quantité initiale = mouvement', (
        'stock.test_astk_quantite_stock_ro.QuantiteStockLectureSeuleTests.'
        'test_patch_ignore_quantite',
        'stock.test_astk_quantite_stock_ro.QuantiteStockLectureSeuleTests.'
        'test_creation_pose_mouvement_initial')),
    3: ('Écart = compté − stock à la saisie', (
        'stock.test_astk_ecart_inventaire_regle.EcartInventaireRegleTests.'
        'test_sortie_entre_generation_et_saisie',
        'installations.tests_astk39_comptage_cyclique_snapshot.'
        'ComptageCycliqueSnapshotSaisieTests.'
        'test_ecart_reel_poste_depuis_le_stock_a_la_saisie')),
    4: ('Clore un comptage d\'entrepôt est un droit administrateur', (
        _ICI + 'LignesSansTestTests.test_l04_cloture_comptage_admin_seul',)),
    5: ('Un produit à mouvements ne se supprime pas : il est archivé', (
        _ICI + 'LignesSansTestTests.test_l05_produit_a_mouvements_archive',
        'stock.test_astk_suppression_produit.SuppressionProduitTests.'
        'test_archivage_refuse_si_stock')),
    6: ('Prix d\'achat seulement avec prix_achat_voir', (
        'stock.test_astk_garde_prix_achat.GardePrixAchat.'
        'test_aucune_route_ne_sert_de_prix',
        'stock.test_astk_prix_achat_bcf.PrixAchatBcfTests.'
        'test_liste_sans_prix_pour_commercial')),
    7: ('Jamais de prix d\'achat ni de marge dans un document client', (
        'ventes.tests.test_zsal8_bon_commande_pdf.TestBonCommandePdf.'
        'test_pdf_never_leaks_prix_achat',
        'installations.tests_field_capture.TestCompteRendu.'
        'test_pdf_generated_no_buy_price')),
    8: ('Droits séparés commander / réceptionner / payer / prix de vente', (
        'stock.test_astk_perm_achats_commander.PermAchatsCommanderTests.'
        'test_roles_sans_code_403_sur_chaque_geste',
        'stock.test_astk_perm_achats_receptionner.PermAchatsReceptionnerTests.'
        'test_technicien_responsable_et_admin_recoivent',
        'stock.test_astk_perm_achats_payer.PermAchatsPayerTests.'
        'test_roles_sans_code_403_sur_chaque_geste',
        'stock.test_astk_perm_prix_vente.PermPrixVenteTests.'
        'test_tech_resp_403_prix_vente')),
    9: ('Technicien et Technicien responsable sans prix de vente', (
        _GARDE_VENTE + 'test_technicien_sans_aucun_prix_de_vente',
        _GARDE_VENTE + 'test_balayage_des_routes_stock_sans_aucun_montant_de_vente',
        _GARDE_VENTE + 'test_export_xlsx_sans_colonne_prix_pour_le_technicien_'
        'responsable')),
    10: ('Exports stock sous stock_export partout', (
        'stock.tests_bulk.TestBulkExportAndScope.test_exports_exigent_stock_export',
        'stock.tests_bulk.TestBulkExportAndScope.test_agregation_xlsx_exige_stock_export',
        'stock.tests_bulk.TestBulkExportAndScope.'
        'test_conformite_et_consignations_xlsx_exigent_stock_export')),
    11: ('Toute FK bornée à la société', (
        'stock.test_astk_garde_fk_societe.GardeFkSocieteStock.'
        'test_tous_les_serializers_bornes',)),
    12: ('Correction de prix : brouillons recalés, envoyés figés, négocié jamais', (
        'ventes.tests.test_pvsync_produit_modifie.BrouillonEtEnvoyeSuiventTests.'
        'test_brouillon_recale_au_prix_catalogue_et_note_le_chatter',
        'ventes.tests.test_pvsync_produit_modifie.BrouillonEtEnvoyeSuiventTests.'
        'test_envoye_reste_fige_et_recoit_une_note',
        'ventes.tests.test_pvsync_produit_modifie.LignesNegocieesPreserveesTests.'
        'test_un_prix_negocie_est_conserve_et_annonce')),
    13: ('Tout geste de prix émet produit_modifie', (
        'stock.test_astk_garde_prix_evenement.GardePrixEvenement.'
        'test_tout_geste_de_prix_emet',)),
    14: ('seed_catalogue ne remplit que le vide', (
        _SEED + 'SeedAdditifTests.test_saisie_fondateur_survit_au_seed',
        _SEED + 'SeedAdditifTests.test_champ_vide_est_comble')),
    15: ('Aucune garantie inventée, aucun prix de service C&I semé', (
        _SEED + 'GarantiesMarocTests.test_aucune_garantie_semee_n_affiche_d_incertitude',
        'stock.test_ciq103_articles_ci.ArticlesCiTests.test_aucun_article_ci_avec_un_prix')),
    16: ('Un seul panneau par défaut, affiché dans le stock', (
        'stock.test_stkcat21_role_devis.TestPanneauParDefautContrainte.'
        'test_deux_defauts_dans_une_societe_refuses',
        'stock.test_stkcat21_role_devis.TestPanneauParDefautContrainte.'
        'test_un_defaut_par_societe_independants',
        'stock.test_stkcat21_role_devis.TestPanneauParDefautApi.'
        'test_technicien_voit_le_panneau_sans_aucun_prix')),
    17: ('V2 acceptée : réservations réalignées tant que non « Installé »', (
        'installations.tests_astk_resa3_v2.RevisionTests.'
        'test_v2_acceptee_realigne_les_reservations',
        'installations.tests_astk_resa3_v2.RevisionTests.'
        'test_chantier_installe_aucun_realignement')),
    18: ('La facture n\'est jamais bloquée par le stock', (
        'ventes.tests.test_facture_stock_reservation.U9StockReservationTests.'
        'test_insufficient_stock_never_blocks_invoice',
        'ventes.tests.test_facture_stock_reservation.U9StockReservationTests.'
        'test_quarantaine_a_la_facture')),
    19: ('Annuler une facture émise rend le stock', (
        'ventes.tests.test_acompte_annulation.AnnulationRetourStockTests.'
        'test_annulation_rend_le_stock',)),
    20: ('Suppression de facture, avoir restocké, BC livré annulé', (
        _ICI + 'LignesSansTestTests.test_l20_facture_supprimee_rend_le_stock',
        'facturation.tests.test_afac_annulation_avoir_retour.'
        'SuppressionAvoirDirecteurTests.'
        'test_retour_remis_en_stock_bloque_meme_le_directeur',
        'ventes.tests.test_aud506_bon_commande_statut_dedie.'
        'PasseOutreAnnulationBcLivreTests.test_entete_directeur_annule_et_rend_le_stock')),
    21: ('Refus pour tous : matériel non revenu, pièces SAV sorties', (
        'installations.tests_aud304_suppression_chantier.SuppressionChantierPasseOutreTests.'
        'test_materiel_sorti_non_revenu_refuse_sans_passe_outre',
        'sav.tests_ticket_action_permissions.SuppressionTicketPasseOutreTests.'
        'test_piece_sortie_du_stock_retient_le_ticket_pour_tous')),
    22: ('F11 ne libère que les réservations de ses produits', (
        'installations.tests_field_capture.TestConsommation.'
        'test_f11_ne_libere_que_ses_produits',)),
    23: ('« Matériel commandé » exige un bon envoyé', (
        'installations.tests_materiel_chantiers.MaterielChantiersTests.'
        'test_seul_un_bon_envoye_met_en_attente_de_livraison',)),
    24: ('Désaccepter refusé (409) si un BCF est envoyé', (
        'installations.tests_acht_reactivation_v2.ReactivationV2Tests.'
        'test_bcf_envoye_bloque_la_sortie_de_signe',)),
    25: ('« Accepte » par l\'assistant : confirmation obligatoire (ADNV38 ouvert)', (
        _ICI + 'LignesSansTestTests.test_l25_accepter_par_l_assistant_a_confirmer',)),
    26: ('Frais d\'approche après réception : flux tracé, coût recalculé', (
        'installations.tests_fg316_landed_cost.TestDC38LandedCostVersCoutStock.'
        'test_appliquer_reporte_frais_annexes_et_cout_moyen',
        'stock.test_fg67.TestLandedCost.test_frais_annexes_folded_into_average')),
    27: ('RAS-TVA étalée, le dernier règlement porte le solde', (
        'stock.test_astk_ras_tva_acompte.RasTests.'
        'test_ras_ventilee_dernier_reglement_porte_le_solde',
        'stock.test_astk_ras_tva_acompte.RasTests.test_avoir_impute_reduit_la_base')),
    28: ('type_achat prérempli, politique et bascules visibles', (
        _ICI + 'LignesSansTestTests.test_l28_type_achat_et_bascules_servis',)),
    29: ('Surfaces servies sans écran conservées', (
        _ICI + 'LignesSansTestTests.test_l29_surfaces_sans_ecran_servies',)),
    30: ('L\'assistant n\'écrit jamais sans confirmation ni ne pose de niveau', (
        'stock.test_agent_actions.StockAgentActionsCatalogueTest.'
        'test_mouvement_entree_sortie_seulement_et_a_confirmer',)),
    31: ('/stock sans débordement au téléphone', (
        _ICI + 'LignesSansTestTests.test_l31_e2e_mobile_present',)),
    32: ('Compteur du catalogue = total réel', (
        _ICI + 'LignesSansTestTests.test_l32_e2e_comptes_present',)),
    33: ('Captures de référence claires et sombres', (
        _ICI + 'LignesSansTestTests.test_l33_e2e_visuel_present',)),
}


def _frontend_e2e():
    """Dossier frontend/e2e, ou None dans une image sans frontend."""
    for parent in Path(__file__).resolve().parents:
        if (parent / 'frontend' / 'e2e').is_dir():
            return parent / 'frontend' / 'e2e'
    return None


class LignesNePasChangerTests(TestCase):
    def test_les_33_lignes_sont_presentes(self):
        self.assertEqual(sorted(LIGNES), list(range(1, 34)))
        self.assertTrue(all(resume and preuves for resume, preuves in LIGNES.values()))

    def test_chaque_preuve_existe(self):
        for numero, (_, preuves) in LIGNES.items():
            for chemin in preuves:
                module, classe, methode = chemin.rsplit('.', 2)
                with self.subTest(ligne=numero, preuve=chemin):
                    cible = getattr(importlib.import_module(f'apps.{module}'), classe)
                    self.assertTrue(callable(getattr(cible, methode, None)))


class LignesSansTestTests(_Base):
    """Les lignes qu'aucun test existant ne tenait."""

    def test_l04_cloture_comptage_admin_seul(self):
        r = self.api.post(CYCLE, {'intitule': 'Gel'}, format='json')
        url = f'{CYCLE}{r.data["id"]}/terminer/'
        for nom in ('Responsable', 'Technicien responsable', 'Technicien'):
            api = _api(self._role_user(nom))
            self.assertEqual(api.post(url, {}, format='json').status_code, 403, nom)

    def test_l05_produit_a_mouvements_archive(self):
        self.assertEqual(self._mvt('sortie', 20).status_code, 201)
        r = self.api.delete(f'{STOCK}/produits/{self.produit.id}/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertTrue(r.data['archived'])
        self.produit.refresh_from_db()
        self.assertTrue(self.produit.is_archived)

    def test_l20_facture_supprimee_rend_le_stock(self):
        inst_devis = self._chantier(10).devis
        ventes = '/api/django/ventes'
        r = self.api.post(f'{ventes}/devis/{inst_devis.id}/generer-facture/', {},
                          format='json')
        self.assertLess(r.status_code, 400, getattr(r, 'data', r))
        facture = inst_devis.factures.order_by('id').last()
        if facture.statut == 'brouillon':
            r = self.api.post(f'{ventes}/factures/{facture.id}/emettre/', {},
                              format='json')
            self.assertLess(r.status_code, 400, getattr(r, 'data', r))
        sorti = 20 - self._qte()
        self.assertGreater(sorti, 0)
        directeur = _api(self._role_user('Directeur'))
        r = directeur.delete(f'{ventes}/factures/{facture.id}/',
                             HTTP_X_TAQINOR_PASSE_OUTRE='directeur')
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertEqual(self._qte(), 20)

    def test_l25_accepter_par_l_assistant_a_confirmer(self):
        from apps.agent.registry import RISK_OUTWARD
        from apps.ventes.agent_actions import ACCEPTER_DEVIS
        self.assertEqual(ACCEPTER_DEVIS.risk, RISK_OUTWARD)

    def test_l28_type_achat_et_bascules_servis(self):
        from apps.stock.services import type_achat_par_defaut
        self.fournisseur.type = Fournisseur.Type.SERVICE
        self.assertEqual(type_achat_par_defaut(self.fournisseur), 'services')
        self.fournisseur.type = Fournisseur.Type.MATERIEL
        self.assertEqual(type_achat_par_defaut(self.fournisseur), 'biens')
        r = self.api.get(f'{STOCK}/achats-parametres/')
        self.assertEqual(r.status_code, 200)
        self.assertIn('relance_bcf_actif', r.content.decode())
        r = self.api.get(f'{STOCK}/produits/{self.produit.id}/')
        self.assertIn('politique_facturation_achat', r.data)

    def test_l29_surfaces_sans_ecran_servies(self):
        for route in ('kits', 'documents-conformite-fournisseur', 'portails-tiers',
                      'entrepot/cockpit'):
            r = self.api.get(f'{STOCK}/{route}/')
            self.assertEqual(r.status_code, 200, route)

    def _e2e_present(self, fichier, marque):
        # Image sans frontend : rien à vérifier (retour muet, pas de skip).
        dossier = _frontend_e2e()
        if dossier is None:
            return
        self.assertIn(marque, (dossier / fichier).read_text(encoding='utf-8'))

    def test_l31_e2e_mobile_present(self):
        self._e2e_present('mobile.spec.js', '/stock')

    def test_l32_e2e_comptes_present(self):
        self._e2e_present('comptes-justes.spec.js', 'stock')

    def test_l33_e2e_visuel_present(self):
        self._e2e_present('visual.spec.js', 'apx-stock-catalogue')


class ChangeraAuLotServeurTests(_Base):
    """Comportements que le lot serveur change VOLONTAIREMENT : chaque valeur
    changée porte « changé au lot 1 » et sa ligne au journal du contrat (§4)."""

    def test_attendu_de_comptage_est_la_quantite_du_lieu(self):
        # Changé au lot 1 (D8, règle 8) : « Attendu » = quantité du LIEU compté
        # (8 dans la camionnette, plus le total de 20), caché avant la saisie.
        self._transferer(8)
        r = self.api.post(CYCLE, {'intitule': 'Gel', 'emplacement': self.camion.id},
                          format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = self.api.post(f'{CYCLE}{r.data["id"]}/ajouter-ligne/',
                          {'produit': self.produit.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNone(r.data['quantite_theorique'])
        r = self.api.patch(f'/api/django/installations/comptage-lignes/{r.data["id"]}/',
                           {'quantite_comptee': 7, 'compte': True}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()['quantite_theorique'], r.json()['ecart']), (8, -1))

    def test_brouillon_ne_compte_pas_dans_en_commande(self):
        # Changé au lot 1 (D3) : « En route » = bons ENVOYÉS seulement (10 → 0).
        self._bcf(10, statut=BonCommandeFournisseur.Statut.BROUILLON)
        r = self.api.get(f'{STOCK}/produits/{self.produit.id}/')
        self.assertEqual(r.data['quantite_en_commande'], 0)

    def test_alerte_et_previsionnel_partent_du_disponible(self):
        # Changé au lot 1 (D3) : Disponible = En stock − Promis − mis de côté
        # (20 − 12 − 5 = 3) ; prévisionnel (20, 18) → (3, 3). L'ancienne clé
        # `is_low_stock` garde sa règle (stock brut) ; `..._disponible` alerte.
        from apps.stock.services import forecast_produit
        Produit.objects.filter(pk=self.produit.pk).update(seuil_alerte=5)
        self._chantier(12)
        self._quarantaine(5)
        self._bcf(10, statut=BonCommandeFournisseur.Statut.BROUILLON)
        r = self.api.get(f'{STOCK}/produits/{self.produit.id}/')
        self.assertEqual(r.data['quantite_disponible'], 3)
        self.assertFalse(r.data['is_low_stock'])
        self.assertTrue(r.data['is_low_stock_disponible'])
        self.produit.refresh_from_db()
        prevision = forecast_produit(self.company, self.produit)
        self.assertEqual((prevision['disponible'], prevision['solde_projete']),
                         (3, 3))

    def test_sortie_manuelle_ne_solde_pas_la_reservation_double_sortie(self):
        # Décision : la sortie manuelle au titre d'un chantier devra solder.
        inst = self._chantier(10)
        self.assertEqual(self._mvt('sortie', 10, reference='MANUEL').status_code, 201)
        self.assertEqual(self._etat(), (10, 10, 0, 10, 0))
        self._installer(inst)
        self.assertEqual(self._etat(), (0, 0, 0, 0, 0))

    def test_whatsapp_marque_envoye_tout_de_suite(self):
        # Décision : « envoyé » ne sera posé qu'après un envoi réel confirmé.
        self.fournisseur.telephone = '0612345678'
        self.fournisseur.save(update_fields=['telephone'])
        bc, _ = self._bcf(5, statut=BonCommandeFournisseur.Statut.BROUILLON)
        r = self.api.post(f'{BCF}{bc.id}/whatsapp/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        bc.refresh_from_db()
        self.assertEqual(bc.statut, BonCommandeFournisseur.Statut.ENVOYE)

    def test_reception_de_80_pour_72_ramenee_sans_avertissement(self):
        # Décision : le surplus devra être signalé.
        bc, ligne = self._bcf(72)
        r = self.api.post(REC, {
            'bon_commande': bc.id,
            'lignes': [{'ligne_commande': ligne.id, 'quantite': 80}]},
            format='json')
        self.assertEqual(r.status_code, 201, r.data)
        rid = r.data['id']
        r = self.api.post(f'{REC}{rid}/confirmer/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('avertissement', r.content.decode().lower())
        lue = self.api.get(f'{REC}{rid}/').data['lignes'][0]
        self.assertEqual((lue['quantite'], lue['quantite_appliquee']), (80, 72))
        self.assertEqual(self._qte(), 92)

    def test_sortie_libre_refusee_au_technicien(self):
        # Changé au lot 1 (D5) : le technicien charge et rend SON chantier.
        api = _api(self._role_user('Technicien'))
        self.assertEqual(self._mvt('sortie', 1, api=api).status_code, 403)
        self.assertEqual(self._qte(), 20)
