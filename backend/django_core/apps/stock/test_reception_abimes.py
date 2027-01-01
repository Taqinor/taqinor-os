"""ASTK291 — seul le bon état d'une livraison entre en stock ; l'abîmé est
noté, attendu ou non selon ce qu'on demande au fournisseur, avec ses photos.

Run :
    python manage.py test apps.stock.test_reception_abimes -v 2
"""
import io
import itertools
import json
import threading
from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection, transaction
from django.test import TestCase, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.selectors import series_en_stock
from apps.roles.models import Role
from apps.stock import abimes_reception, services, trop_recu
from apps.stock.erreurs_achats import ConflitEtat
from apps.stock.models import (
    AbimeReception, BonCommandeFournisseur, DetailReception, FactureFournisseur,
    Fournisseur, LigneReceptionFournisseur, MouvementStock, PointAVerifier, Produit,
    ReceptionFournisseur, ResteAbandonne,
)
from apps.stock.selectors import bcf_sources_en_commande_map
from apps.stock.trop_recu import trancher
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/stock'
FORME = json.loads(
    (Path(__file__).parent / 'contract_samples' / 'reception_abimes.json').read_text(
        encoding='utf-8'))
PNG = b'\x89PNG\r\n\x1a\n' + b'0' * 32


def cles(valeur):
    """La forme d'une réponse : ses clés, récursivement."""
    if isinstance(valeur, dict):
        return {k: cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list):
        return [cles(valeur[0])] if valeur and isinstance(valeur[0], dict) else []
    return None


class _Depot:
    """Le stockage de fichiers, en mémoire."""

    def __init__(self):
        self.objets = {}

    def upload_fileobj(self, fichier, bucket, cle, ExtraArgs=None):
        self.objets[cle] = fichier.read()

    def get_object(self, Bucket, Key):
        return {'Body': io.BytesIO(self.objets[Key])}

    def delete_object(self, Bucket, Key):
        self.objets.pop(Key, None)


class _Gestes:
    """Une société, ses droits et les gestes de la réception par l'API."""

    def setUp(self):
        self.depot = _Depot()
        for cible, valeur in (('get_minio_client', lambda: self.depot),
                              ('ensure_uploads_bucket', lambda: None)):
            patch = mock.patch(f'apps.records.storage.{cible}', valeur)
            patch.start()
            self.addCleanup(patch.stop)
        self.company, self.user, self.api = self._societe(
            ['stock_modifier', 'stock_voir', 'achats_commander',
             'achats_receptionner', 'achats_payer'])
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Atlas Solaire')

    def _societe(self, permissions):
        n = next(_seq)
        company = Company.objects.create(slug=f'abimes-co-{n}', nom=f'Abîmés {n}')
        user, api = self._compte(company, permissions)
        return company, user, api

    def _compte(self, company, permissions):
        n = next(_seq)
        role = Role.objects.create(company=company, nom=f'r-abimes-{n}',
                                   permissions=permissions)
        user = User.objects.create_user(
            username=f'abimes-{n}', password='x', company=company, role=role,
            role_legacy='responsable')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return user, api

    def _bcf(self, quantite=72):
        produit = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 710 Wc', sku=f'AB-{next(_seq)}',
            prix_vente=Decimal('200'), prix_achat=Decimal('100'), quantite_stock=0)
        bc = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-AB-{next(_seq)}',
            fournisseur=self.fournisseur, statut=BonCommandeFournisseur.Statut.ENVOYE)
        ligne = bc.lignes.create(
            produit=produit, quantite=quantite, prix_achat_unitaire=Decimal('100'))
        return bc, ligne, produit

    def _abimes(self, quantite=2, attente='remplacement', **autres):
        return {'quantite': quantite, 'suite': 'garde', 'attente': attente, **autres}

    def _recevoir(self, bc, ligne, bons, abimes=None, cle=None, **autres):
        rec = {'ligne': ligne.id, 'quantite': bons}
        if abimes is not None:
            rec['abimes'] = abimes
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return self.api.post(
            f'{BASE}/bons-commande-fournisseur/{bc.id}/recevoir/',
            {'receptions': [rec], **autres}, format='json', **entetes)

    def _brouillon(self, bc, ligne, quantite, **autres):
        saisie = {'ligne_commande': ligne.id, 'quantite': quantite, **autres}
        return self.api.post(f'{BASE}/receptions-fournisseur/', {
            'bon_commande': bc.id, 'lignes': [saisie]}, format='json')

    def _saisir(self, bc, lignes, cle=None, **autres):
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return self.api.post(
            f'{BASE}/receptions-fournisseur/',
            {'bon_commande': bc.id, 'lignes': lignes, **autres}, format='json', **entetes)

    def _recevoir_series(self, bc, ligne, numeros):
        return self.api.post(
            f'{BASE}/bons-commande-fournisseur/{bc.id}/recevoir/',
            {'receptions': [{'ligne': ligne.id, 'quantite': len(numeros),
                             'numeros_serie': numeros}]}, format='json')

    def _photo(self, reception_id, genre='bon', contenu=PNG, cle=None, **autres):
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return self.api.post(
            f'{BASE}/receptions-fournisseur/{reception_id}/photos/',
            {'photo': SimpleUploadedFile('a.png', contenu), 'genre': genre, **autres},
            format='multipart', **entetes)

    def _lire(self, reception_id):
        return self.api.get(f'{BASE}/receptions-fournisseur/{reception_id}/').data

    def _en_route(self, produit):
        sources = bcf_sources_en_commande_map(self.company).get(produit.id, [])
        return sum(s['quantite_restante'] for s in sources)

    def _stock(self, produit):
        produit.refresh_from_db()
        return produit.quantite_stock

    def _regler(self, abime_id, corps, api=None):
        return (api or self.api).post(
            f'{BASE}/abimes-reception/{abime_id}/regler/', corps, format='json')

    def _corriger(self, reception_id, corps, cle=None, api=None):
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return (api or self.api).patch(
            f'{BASE}/receptions-fournisseur/{reception_id}/', corps,
            format='json', **entetes)

    def _article(self, company, nom='Disjoncteur AC 32 A'):
        return Produit.objects.create(
            company=company, nom=nom, sku=f'AB-{next(_seq)}', prix_vente=Decimal('90'),
            prix_achat=Decimal('45'), quantite_stock=0)


class ReceptionAbimesTests(_Gestes, TestCase):
    def test_abime_n_entre_pas(self):
        bc, ligne, produit = self._bcf()
        corps = dict(numero_bon='BL-88213', abimes=self._abimes(
            numeros_serie=['JK710-2612-0031']), cle='k1')
        reponse = self._recevoir(bc, ligne, 70, **corps)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self._stock(produit), 70)
        self.assertEqual(self._en_route(produit), 2)
        self.assertEqual(reponse.data['statut'], 'envoye')
        self.assertEqual(reponse.data['trop_recu'], [])
        self.assertIs(reponse.data['brouillon_annule'], False)
        rejeu = self._recevoir(bc, ligne, 70, **corps)
        self.assertEqual(rejeu.status_code, 200, rejeu.content)
        self.assertEqual(ReceptionFournisseur.objects.filter(bon_commande=bc).count(), 1)
        self.assertEqual(AbimeReception.objects.filter(company=self.company).count(), 1)
        self.assertEqual(self._stock(produit), 70)

        reception = reponse.data['reception']['id']
        photo = self._photo(reception, 'abime', abime=reponse.data['abimes'][0]['id'])
        self.assertEqual(photo.status_code, 201, photo.content)
        self.assertEqual(cles(photo.data), cles(FORME['photos']['reponse_201']))
        self.assertEqual(self._photo(reception).status_code, 201)

        relue = self._lire(reception)
        neuves = dict(FORME['reception']['cles_neuves'], autres=[])  # rien d'autre ici
        self.assertEqual(cles({k: relue[k] for k in neuves}), cles(neuves))
        self.assertEqual(relue['numero_bon'], 'BL-88213')
        self.assertEqual(relue['abimes'][0]['quantite'], 2)
        self.assertEqual(relue['abimes'][0]['suite'], 'garde')

        # Les photos n'existent pas encore à la réponse de « recevoir ».
        exemple = FORME['exemple']
        sortie = {k: reponse.data[k] for k in exemple}
        sortie['abimes'] = [dict(sortie['abimes'][0], photos=exemple['abimes'][0]['photos'])]
        self.assertEqual(cles(sortie), cles(exemple))

        liste = self.api.get(f'{BASE}/abimes-reception/?ouvert=true')
        self.assertEqual(liste.status_code, 200, liste.content)
        self.assertEqual(cles(liste.data), cles(FORME['reclamations']['reponse_200']))
        self.assertEqual(liste.data['results'][0]['fournisseur'], 'Atlas Solaire')
        self.assertNotIn('prix', json.dumps(liste.data))

    def test_avoir_retire_de_l_attendu_et_regler_le_rouvre(self):
        bc, ligne, produit = self._bcf()
        reponse = self._recevoir(bc, ligne, 70, abimes=self._abimes(attente='avoir'))
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['statut'], 'recu')
        self.assertEqual(self._en_route(produit), 0)
        abime = reponse.data['abimes'][0]['id']

        rouvert = self._regler(abime, {'attente': 'remplacement'})
        self.assertEqual(rouvert.status_code, 200, rouvert.content)
        self.assertEqual(self._en_route(produit), 2)
        bc.refresh_from_db()
        self.assertEqual(bc.statut, 'envoye')

        clos = self._regler(abime, {'attente': 'remboursement', 'note': 'ok', 'clore': True})
        self.assertEqual(clos.status_code, 200, clos.content)
        self.assertFalse(clos.data['ouvert'])
        self.assertEqual(self._en_route(produit), 0)
        self.assertEqual(self._regler(abime, {'clore': True}).status_code, 409)
        ouvertes = self.api.get(f'{BASE}/abimes-reception/?ouvert=true').data
        self.assertEqual(ouvertes['count'], 0)

    def test_tout_abime_puis_annulation(self):
        bc, ligne, produit = self._bcf(quantite=3)
        reponse = self._recevoir(bc, ligne, 0, abimes=self._abimes(3, 'avoir'))
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(MouvementStock.objects.filter(company=self.company).count(), 0)
        self.assertEqual(reponse.data['statut'], 'recu')
        url = f'{BASE}/receptions-fournisseur/{reponse.data["reception"]["id"]}'
        facture = self.api.post(f'{url}/facturer/', {}, format='json')
        self.assertEqual(facture.status_code, 409, facture.content)
        self.assertEqual(FactureFournisseur.objects.filter(company=self.company).count(), 0)

        annulee = self.api.post(f'{url}/annuler/', {}, format='json')
        self.assertEqual(annulee.status_code, 200, annulee.content)
        self.assertFalse(annulee.data['abimes'][0]['ouvert'])
        self.assertEqual(ResteAbandonne.objects.filter(company=self.company).count(), 0)
        bc.refresh_from_db()
        self.assertEqual(bc.statut, 'envoye')
        self.assertEqual(self._en_route(produit), 3)
        self.assertEqual(self._stock(produit), 0)

    def test_avoir_accorde_puis_annulation_du_remplacement(self):
        """70 bons + 2 abîmés, les 2 remplaçants arrivent, puis le fournisseur
        fait un avoir : si la livraison de remplacement est annulée, l'avoir
        solde toujours les 2."""
        for clore in (False, True):
            bc, ligne, produit = self._bcf()
            abime = self._recevoir(bc, ligne, 70, abimes=self._abimes()).data['abimes'][0]['id']
            deux = self._recevoir(bc, ligne, 2)
            self.assertEqual(deux.data['statut'], 'recu')
            regle = self._regler(abime, {'attente': 'avoir', 'clore': clore})
            self.assertEqual(regle.status_code, 200, regle.content)
            annulee = self.api.post(
                f"{BASE}/receptions-fournisseur/{deux.data['reception']['id']}/annuler/",
                {}, format='json')
            self.assertEqual(annulee.status_code, 200, annulee.content)
            self.assertEqual((self._stock(produit), self._en_route(produit)), (70, 0))
            bc.refresh_from_db()
            self.assertEqual(bc.statut, 'recu')

    def test_annuler_un_brouillon_ne_rouvre_pas_une_commande_soldee(self):
        """Ancienne commande « reçue » sans quantité reçue saisie : annuler un
        vieux brouillon ne la repasse pas « envoyée »."""
        bc, ligne, produit = self._bcf(10)
        brouillon = self._brouillon(bc, ligne, 3).data['id']
        bc.statut = BonCommandeFournisseur.Statut.RECU
        bc.save(update_fields=['statut'])
        reponse = self.api.post(
            f'{BASE}/receptions-fournisseur/{brouillon}/annuler/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        bc.refresh_from_db()
        self.assertEqual(bc.statut, 'recu')
        self.assertEqual(self._en_route(produit), 0)

    def test_annuler_la_commande_clot_l_abime_de_son_brouillon(self):
        bc, ligne, _produit = self._bcf()
        abime = self._brouillon(bc, ligne, 3, abimes=self._abimes()).data['abimes'][0]['id']
        reponse = self.api.post(
            f'{BASE}/bons-commande-fournisseur/{bc.pk}/annuler/',
            {'motif_annulation': 'Fournisseur en rupture'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        clos = AbimeReception.objects.get(pk=abime)
        self.assertIsNotNone(clos.regle_le)
        self.assertEqual(clos.regle_par, self.user)

    def test_une_photo_ne_change_pas_modifiee_le(self):
        """Ancien brouillon sans détail, puis brouillon normal : la photo
        jointe n'empêche pas de corriger ce qu'on avait lu avant."""
        bc, ligne, _produit = self._bcf()
        for ancien in (True, False):
            rid = self._brouillon(bc, ligne, 3).data['id']
            if ancien:
                DetailReception.objects.filter(reception_id=rid).delete()
            lu = self._lire(rid)['modifiee_le']
            self.assertEqual(self._photo(rid).status_code, 201)
            self.assertEqual(self._lire(rid)['modifiee_le'], lu)
            corrige = self._corriger(rid, {
                'modifiee_le_lu': lu,
                'lignes': [{'ligne_commande': ligne.pk, 'quantite': 4}]})
            self.assertEqual(corrige.status_code, 200, corrige.content)

    def test_article_hors_commande_supprime(self):
        """Cité par un brouillon, un article s'archive au lieu de se supprimer ;
        s'il manque déjà, confirmer dit pourquoi au lieu d'échouer."""
        bc, ligne, _produit = self._bcf()
        _chef, chef = self._compte(self.company, ['stock_voir', 'stock_supprimer'])
        autre = self._article(self.company, 'Coffret')
        brouillon = self._saisir(bc, [{'ligne_commande': ligne.pk, 'quantite': 3}],
                                 autres=[{'produit': autre.pk, 'quantite': 1}])
        self.assertEqual(brouillon.status_code, 201, brouillon.content)
        rid = brouillon.data['id']
        for geste in ('', 'force-delete/'):
            chef.delete(f'{BASE}/produits/{autre.pk}/{geste}')
            autre.refresh_from_db()
            self.assertTrue(autre.is_archived)
        Produit.objects.filter(pk=autre.pk).delete()
        reponse = self.api.post(
            f'{BASE}/receptions-fournisseur/{rid}/confirmer/', {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertIn('n’existe plus', str(reponse.data))

    def test_numero_saisi_deux_fois(self):
        """Un numéro ne se saisit qu'une fois par article, en bon état, abîmé
        ou hors commande : 400 sur le champ fautif, rien n'est enregistré."""
        bc, ligne, produit = self._bcf()
        seconde = bc.lignes.create(
            produit=produit, quantite=10, prix_achat_unitaire=Decimal('100'))
        autre = self._article(self.company, 'Coffret')
        en_double = {'numeros_serie': ['S1', ' S1 ']}
        bons = {'quantite': 2, 'numeros_serie': ['S1', 'S2']}
        cas = (
            ('bons', [{'quantite': 2, **en_double}], []),
            ('bons', [bons, {'quantite': 1, 'numeros_serie': ['S1']}], []),
            ('abimes', [{'quantite': 1, 'abimes': self._abimes(**en_double)}], []),
            ('abimes', [bons, {'quantite': 0, 'abimes': self._abimes(
                1, numeros_serie=['S1'])}], []),
            ('autres', [bons], [{'produit': autre.pk, 'quantite': 2, **en_double}]),
        )
        for champ, lignes, autres in cas:
            with self.subTest(champ=champ, lignes=lignes):
                brouillon = self._saisir(bc, [
                    {'ligne_commande': cible.pk, **saisie}
                    for cible, saisie in zip((ligne, seconde), lignes)], autres=autres)
                self.assertEqual(brouillon.status_code, 400, brouillon.content)
                self.assertIn('lignes' if champ == 'bons' else champ, brouillon.data)
                recue = self.api.post(
                    f'{BASE}/bons-commande-fournisseur/{bc.pk}/recevoir/',
                    {'autres': autres, 'receptions': [
                        {'ligne': cible.pk, **saisie}
                        for cible, saisie in zip((ligne, seconde), lignes)]}, format='json')
                self.assertEqual(recue.status_code, 400, recue.content)
                self.assertIn('receptions' if champ == 'bons' else champ, recue.data)
        self.assertFalse(bc.receptions.exists())

        rid = self._saisir(bc, [{'ligne_commande': ligne.pk, **bons}]).data['id']
        corrige = self._corriger(rid, {'lignes': [{'ligne_commande': ligne.pk, 'quantite': 2,
                                                   **en_double}]})
        self.assertEqual(corrige.status_code, 400, corrige.content)
        # Brouillon d'avant ce refus : dit à la confirmation, rien n'entre.
        LigneReceptionFournisseur.objects.filter(reception_id=rid).update(
            numeros_serie=['S1', 'S1'])
        confirmee = self.api.post(
            f'{BASE}/receptions-fournisseur/{rid}/confirmer/', {}, format='json')
        self.assertEqual(confirmee.status_code, 409, confirmee.content)
        self.assertEqual(self._stock(produit), 0)

    def test_numero_deja_en_stock_refuse_partout(self):
        bc, ligne, produit = self._bcf()
        self.assertEqual(self._recevoir_series(bc, ligne, ['S1']).status_code, 200)
        autre_bc, autre_ligne, _autre = self._bcf()
        cas = (
            self._recevoir_series(bc, ligne, ['S1']),
            self._recevoir(bc, ligne, 1, abimes=self._abimes(1, numeros_serie=['S1'])),
            self._recevoir(autre_bc, autre_ligne, 1, autres=[
                {'produit': produit.pk, 'quantite': 1, 'numeros_serie': ['S1']}]),
        )
        for reponse in cas:
            self.assertEqual(reponse.status_code, 409, reponse.content)
            self.assertIn('S1 déjà en stock', reponse.data['detail'])
        self.assertEqual(self._stock(produit), 1)

    def test_article_hors_commande_garde_entre_avec_son_numero(self):
        bc, ligne, _produit = self._bcf()
        autre = self._article(self.company, 'Coffret')
        for bons, numero in ((1, 'C1'), (2, 'C1')):
            recue = self._recevoir(bc, ligne, bons, autres=[
                {'produit': autre.pk, 'quantite': 1, 'numeros_serie': [numero]}])
            self.assertEqual(recue.status_code, 200, recue.content)
        premier, second = PointAVerifier.objects.filter(produit=autre).order_by('pk')
        self.assertEqual(series_en_stock(self.company, autre.pk, ['C1']), {})
        trancher(premier, 'garder', self.user)
        self.assertEqual(series_en_stock(self.company, autre.pk, ['C1']),
                         {'C1': premier.reception.reference})
        with self.assertRaisesMessage(ConflitEtat, 'C1 déjà en stock') as refus:
            trancher(second, 'garder', self.user)
        self.assertEqual((refus.exception.detail['produit'], refus.exception.detail['numero']), (autre.pk, 'C1'))
        self.assertEqual(self._stock(autre), 1)

    def _en_trop(self, *numeros, reste=2):
        """Reçoit ``numeros`` sur une ligne dont il reste ``reste`` : (réponse, point)."""
        bc, ligne, produit = self._bcf(reste)
        if getattr(self, 'panneau', None):
            ligne.produit = produit = self.panneau
            ligne.save(update_fields=['produit'])
        self.panneau = produit
        recue = self._recevoir_series(bc, ligne, list(numeros))
        return recue, PointAVerifier.objects.filter(
            reception__bon_commande=bc, produit=produit).first()

    def test_trop_recu_garde_entre_avec_ses_numeros(self):
        def registre():
            return set(series_en_stock(
                self.company, self.panneau.pk, ['T1', 'T2', 'T3', 'T4', 'U1', 'U2', 'U3']))
        recue, point = self._en_trop('T1', 'T2', 'T3', 'T4')
        self.assertEqual(recue.status_code, 200, recue.content)
        _recue, a_rendre = self._en_trop('U1', 'U2', 'U3')
        _recue, en_double = self._en_trop('U4', 'T3', reste=1)
        self.assertEqual(registre(), {'T1', 'T2', 'U1', 'U2'})
        trancher(a_rendre, 'rendre', self.user)
        self.assertEqual(registre(), {'T1', 'T2', 'U1', 'U2'})
        trancher(point, 'garder', self.user)
        self.assertEqual(registre(), {'T1', 'T2', 'T3', 'T4', 'U1', 'U2'})
        with self.assertRaisesMessage(ConflitEtat, 'T3 déjà en stock'):
            trancher(en_double, 'garder', self.user)
        self.assertEqual(self._stock(self.panneau), 7)
        # Un numéro déjà en stock est refusé dès la réception, même en trop.
        refus, point = self._en_trop('V1', 'T4', reste=1)
        self.assertEqual((refus.status_code, point), (409, None), refus.content)
        self.assertIn('T4 déjà en stock', refus.data['detail'])

    def _surplus_numerote(self, porte, decision, puis_annuler=True):
        """12 numéros comptés pour 10 attendus, par « Recevoir » ou par un
        brouillon confirmé, puis la décision et l'annulation : les états lus."""
        numeros = [f'{porte}-{decision}-{puis_annuler}-{i:02d}' for i in range(12)]
        bc, ligne, produit = self._bcf(10)

        def etat(rid):
            lue = self._lire(rid)
            return (
                lue['statut'], [li['quantite_appliquee'] for li in lue['lignes']],
                [len(li['numeros_serie'] or []) for li in lue['lignes']],
                [t['en_trop'] for t in lue['trop_recu']], self._stock(produit),
                sorted(n[-2:] for n in series_en_stock(self.company, produit.pk, numeros)))

        if porte == 'recevoir':
            recue = self._recevoir_series(bc, ligne, numeros)
            self.assertEqual(recue.status_code, 200, recue.content)
            rid = recue.data['reception']['id']
        else:
            rid = self._brouillon(bc, ligne, 12, numeros_serie=numeros).data['id']
            confirmee = self.api.post(f'{BASE}/receptions-fournisseur/{rid}/confirmer/', {}, format='json')
            self.assertEqual(confirmee.status_code, 200, confirmee.content)
        reception = ReceptionFournisseur.objects.get(pk=rid)
        point = PointAVerifier.objects.get(reception=reception)
        self.assertEqual(trop_recu._numeros_du_surplus(point, reception), numeros[10:])
        self.assertIn(f'non enregistrés : {numeros[10]}, {numeros[11]}', reception.note)
        etats = [etat(rid)]
        trancher(point, decision, self.user)
        etats.append(etat(rid))
        if puis_annuler:
            annulee = self.api.post(f'{BASE}/receptions-fournisseur/{rid}/annuler/', {}, format='json')
            # Gardé en stock : l'annulation est refusée, par les deux portes.
            self.assertEqual(annulee.status_code, 409 if decision == 'garder' else 200, annulee.content)
            etats.append(etat(rid))
        return etats

    def test_un_brouillon_au_surplus_numerote_se_confirme(self):
        for decision in ('garder', 'rendre'):
            brouillon = self._surplus_numerote('brouillon', decision)
            self.assertEqual(brouillon, self._surplus_numerote('recevoir', decision), decision)
            self.assertEqual(brouillon[0][1:5], ([10], [10], [2], 10))
            self.assertEqual(len(brouillon[1][5]), 12 if decision == 'garder' else 10)

    def test_annuler_un_brouillon_confirme_au_surplus_en_attente(self):
        etats = []
        for porte in ('brouillon', 'recevoir'):
            numeros = [f'{porte}-{i:02d}' for i in range(12)]
            bc, ligne, produit = self._bcf(10)
            if porte == 'recevoir':
                rid = self._recevoir_series(bc, ligne, numeros).data['reception']['id']
            else:
                rid = self._brouillon(bc, ligne, 12, numeros_serie=numeros).data['id']
                self.api.post(f'{BASE}/receptions-fournisseur/{rid}/confirmer/', {}, format='json')
            annulee = self.api.post(f'{BASE}/receptions-fournisseur/{rid}/annuler/', {}, format='json')
            self.assertEqual(annulee.status_code, 200, annulee.content)
            point = PointAVerifier.objects.get(reception_id=rid)
            if point.regle_le is None:
                with self.assertRaises(ConflitEtat):
                    trancher(point, 'garder', self.user)
            etats.append((self._stock(produit), self._en_route(produit), point.decision,
                          point.regle_le is None,
                          sorted(n[-2:] for n in series_en_stock(self.company, produit.pk, numeros))))
        self.assertEqual(etats[0], etats[1])
        self.assertEqual(etats[0][:2], (0, 10))

    def test_brouillon_aux_numeros_au_dela_du_compte_refuse(self):
        bc, ligne, produit = self._bcf(10)
        forme = FORME['refus_de_numero']['trop_de_numeros_400']

        def refuse(reponse):
            self.assertEqual(reponse.status_code, 400, reponse.content)
            self.assertEqual((reponse.data['produit'], reponse.data['numero']), (produit.pk, 'N3'))
            self.assertEqual(reponse.data['detail'], reponse.data['lignes'][0])
            self.assertIn(produit.nom, reponse.data['detail'])
            self.assertIn('N3', reponse.data['detail'])
            self.assertEqual(set(reponse.data) - {'error', 'lignes'}, set(forme))

        refuse(self._brouillon(bc, ligne, 2, numeros_serie=['N1', 'N2', 'N3']))
        self.assertEqual(ReceptionFournisseur.objects.filter(bon_commande=bc).count(), 0)
        rid = self._brouillon(bc, ligne, 2, numeros_serie=['N1', 'N2']).data['id']
        avant = self._lire(rid)
        refuse(self._corriger(rid, {'numero_bon': 'BL-9', 'lignes': [
            {'ligne_commande': ligne.pk, 'quantite': 2, 'numeros_serie': ['N1', 'N2', 'N3']}]}))
        self.assertEqual(self._lire(rid), avant)

    def test_le_refus_de_numero_dit_l_article_et_le_numero(self):
        forme = json.loads((Path(__file__).parent / 'contract_samples' / 'reception_abimes.json').read_text(
            encoding='utf-8'))['refus_de_numero']

        def dit(reponse, statut, produit, numero):
            self.assertEqual(reponse.status_code, statut, reponse.content)
            self.assertEqual((reponse.data['produit'], reponse.data['numero']), (produit.pk, numero))
            self.assertTrue(reponse.data['detail'])

        bc, ligne, produit = self._bcf()
        trop = self.api.post(f'{BASE}/bons-commande-fournisseur/{bc.id}/recevoir/', {'receptions': [
            {'ligne': ligne.id, 'quantite': 1, 'numeros_serie': ['N1', 'N2']}]}, format='json')
        dit(trop, 400, produit, 'N2')
        self.assertEqual(set(trop.data), set(forme['trop_de_numeros_400']))
        double = self._recevoir_series(bc, ligne, ['N3', 'N3'])
        dit(double, 400, produit, 'N3')
        self.assertEqual(set(double.data) - {'error'}, {'receptions', 'detail', 'produit', 'numero'})
        dit(self._recevoir(bc, ligne, 1, abimes=self._abimes(1, numeros_serie=['N4', 'N5'])), 400, produit, 'N5')
        autre = self._article(self.company, 'Coffret')
        dit(self._recevoir(bc, ligne, 1, autres=[
            {'produit': autre.pk, 'quantite': 1, 'numeros_serie': ['C1', 'C2']}]), 400, autre, 'C2')
        brouillon = self._brouillon(bc, ligne, 1, numeros_serie=['N6'])
        self.assertEqual(brouillon.status_code, 201, brouillon.content)
        self.assertEqual(self._recevoir_series(bc, ligne, ['N6']).status_code, 200)
        deja = self._recevoir_series(bc, ligne, ['N6'])
        dit(deja, 409, produit, 'N6')
        self.assertEqual(set(deja.data), set(forme['deja_en_stock_409']))
        dit(self.api.post(f"{BASE}/receptions-fournisseur/{brouillon.data['id']}/confirmer/"), 409, produit, 'N6')

    def test_livraison_qui_ne_contient_que_autre_chose(self):
        """Rien de commandé n'est arrivé : `receptions` ou `lignes` vides, si
        `autres` dit ce qui est là ; sinon 400 comme avant."""
        bc, ligne, produit = self._bcf()
        autre = self._article(self.company, 'Coffret')
        autres = [{'produit': autre.pk, 'quantite': 3}]
        recevoir = f'{BASE}/bons-commande-fournisseur/{bc.pk}/recevoir/'
        for vide in ({}, {'autres': []}):
            refus = self.api.post(recevoir, {'receptions': [], **vide}, format='json')
            self.assertEqual((refus.status_code, next(iter(refus.data))), (400, 'receptions'))
            refus = self._saisir(bc, [], **vide)
            self.assertEqual((refus.status_code, next(iter(refus.data))), (400, 'lignes'))

        recue = self.api.post(recevoir, {'receptions': [], 'autres': autres}, format='json')
        self.assertEqual(recue.status_code, 200, recue.content)
        self.assertEqual(recue.data['statut'], 'envoye')
        self.assertEqual([t['en_trop'] for t in recue.data['trop_recu']], [3])
        self.assertEqual((self._stock(autre), self._en_route(produit)), (0, 72))
        rid = recue.data['reception']['id']
        reception = f'{BASE}/receptions-fournisseur/{rid}/'
        facture = self.api.post(f'{reception}facturer/', {}, format='json')
        self.assertEqual(facture.status_code, 409, facture.content)
        annulee = self.api.post(f'{reception}annuler/', {}, format='json')
        self.assertEqual(annulee.status_code, 200, annulee.content)

        rid = self._saisir(bc, [], autres=autres).data['id']
        refus = self._corriger(rid, {'autres': []})
        self.assertEqual((refus.status_code, next(iter(refus.data))), (409, 'detail'))
        corrige = self._corriger(rid, {
            'lignes': [{'ligne_commande': ligne.pk, 'quantite': 1}]})
        self.assertEqual(corrige.status_code, 200, corrige.content)
        self.assertEqual(self._corriger(rid, {'lignes': []}).status_code, 200)
        confirmee = self.api.post(
            f'{BASE}/receptions-fournisseur/{rid}/confirmer/', {}, format='json')
        self.assertEqual(confirmee.status_code, 200, confirmee.content)

    def test_rejouer_avec_la_meme_cle(self):
        """Brouillon, réclamation close et photo : la même clé rend la même
        réponse ; une autre photo sous la même clé est refusée en clair."""
        bc, ligne, _produit = self._bcf()
        saisie = [{'ligne_commande': ligne.pk, 'quantite': 3}]
        un, deux = (self._saisir(bc, saisie, cle='creer-1') for _ in range(2))
        self.assertEqual((un.status_code, deux.status_code), (201, 201))
        self.assertEqual(json.loads(un.content), json.loads(deux.content))
        self.assertEqual(bc.receptions.count(), 1)
        autre = self._saisir(bc, [{**saisie[0], 'quantite': 4}], cle='creer-1')
        self.assertEqual(autre.status_code, 409, autre.content)

        recue = self._recevoir(bc, ligne, 1, abimes=self._abimes()).data
        url = f"{BASE}/abimes-reception/{recue['abimes'][0]['id']}/regler/"
        un, deux = (self.api.post(
            url, {'attente': 'avoir', 'clore': True}, format='json',
            HTTP_IDEMPOTENCY_KEY='clore-1') for _ in range(2))
        self.assertEqual((un.status_code, deux.status_code), (200, 200), deux.content)
        self.assertEqual(json.loads(un.content), json.loads(deux.content))

        rid = recue['reception']['id']
        un, deux = (self._photo(rid, cle='photo-1') for _ in range(2))
        self.assertEqual((un.status_code, deux.status_code), (201, 201))
        self.assertEqual(json.loads(un.content), json.loads(deux.content))
        self.assertEqual(self.depot.objets.popitem()[1], PNG)
        autre = self._photo(rid, contenu=PNG + b'1', cle='photo-1')
        self.assertEqual(autre.status_code, 409, autre.content)
        self.assertIn('autre photo', autre.data['detail'])
        self.assertEqual(len(self._lire(rid)['photos_bon']), 1)

    def test_brouillon_memes_cles_puis_confirmation(self):
        bc, ligne, produit = self._bcf(quantite=10)
        saisie = {'ligne_commande': ligne.id, 'quantite': 0,
                  'abimes': self._abimes(1)}
        cree = self.api.post(f'{BASE}/receptions-fournisseur/', {
            'bon_commande': bc.id, 'numero_bon': 'BL-1', 'lignes': [saisie]}, format='json')
        self.assertEqual(cree.status_code, 201, cree.content)
        url = f'{BASE}/receptions-fournisseur/{cree.data["id"]}'
        self.assertEqual(cree.data['numero_bon'], 'BL-1')
        abime = cree.data['abimes'][0]['id']

        modifie = self.api.patch(f'{url}/', {'numero_bon': 'BL-2', 'lignes': [
            {**saisie, 'abimes': self._abimes(4, 'avoir')}]}, format='json')
        self.assertEqual(modifie.status_code, 200, modifie.content)
        self.assertEqual(modifie.data['numero_bon'], 'BL-2')
        self.assertEqual(
            [(a['id'], a['quantite']) for a in modifie.data['abimes']], [(abime, 4)])
        self.assertEqual(self._en_route(produit), 10)  # rien tant que brouillon

        self.assertEqual(self._brouillon(bc, ligne, 0).status_code, 400)

        confirme = self.api.post(f'{url}/confirmer/', {}, format='json')
        self.assertEqual(confirme.status_code, 200, confirme.content)
        self.assertEqual(self._stock(produit), 0)
        self.assertEqual(self._en_route(produit), 6)
        fige = self.api.patch(f'{url}/', {'lignes': [saisie]}, format='json')
        self.assertEqual(fige.status_code, 409, fige.content)

    def test_reste_abandonne_n_est_plus_attendu_par_aucun_lecteur(self):
        from apps.achats.selectors import quantites_en_route_des_chantiers
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.stock.selectors_negoce import atp_produit
        from apps.stock.selectors_promis import _en_retard

        bc, ligne, produit = self._bcf()
        _bc, _ligne, autre = self._bcf()
        bc.lignes.create(produit=autre, quantite=5, prix_achat_unitaire=Decimal('100'))
        _bc.delete()
        chantier = Installation.objects.create(
            company=self.company, reference=f'CH-AB-{next(_seq)}',
            client=Client.objects.create(company=self.company, nom='Alaoui'))
        BonCommandeFournisseur.objects.filter(pk=bc.pk).update(
            chantier_origine=chantier,
            date_confirmee_fournisseur=timezone.localdate() - timedelta(days=1))
        reponse = self._recevoir(bc, ligne, 70, abimes=self._abimes(2, 'avoir'))
        self.assertEqual(reponse.data['statut'], 'envoye', reponse.data)

        self.assertEqual(quantites_en_route_des_chantiers(
            [self.company.id], [chantier.id], [produit.id, autre.id]),
            ({(chantier.id, produit.id): 0, (chantier.id, autre.id): 5}, {}))
        self.assertEqual(_en_retard(self.company, [produit.id, autre.id]), {autre.id})
        self.assertEqual(
            atp_produit(self.company, produit)['quantite_a_cette_date'], 0)

    def test_listes_a_requetes_constantes(self):
        def ajouter():
            bc, ligne, _produit = self._bcf(10)
            autre = self._bcf()[2]
            recu = self._recevoir(
                bc, ligne, 4, abimes=self._abimes(1, 'avoir'),
                autres=[{'produit': autre.id, 'quantite': 1}]).data
            rid = recu['reception']['id']
            self._photo(rid)
            self._photo(rid, 'abime', abime=recu['abimes'][0]['id'])
            BonCommandeFournisseur.objects.filter(pk=bc.pk).update(
                date_confirmee_fournisseur=timezone.localdate() - timedelta(days=1))

        def mesure(url):
            self.api.get(url)  # amorce les caches de types
            with CaptureQueriesContext(connection) as requetes:
                reponse = self.api.get(url)
            donnees = reponse.data
            lignes = donnees['results'] if 'results' in donnees else donnees
            return len(requetes), lignes

        urls = (f'{BASE}/receptions-fournisseur/',
                f'{BASE}/bons-commande-fournisseur/en-retard/')
        ajouter()
        ajouter()
        avant = [mesure(url)[0] for url in urls]
        for _ in range(4):
            ajouter()
        apres = [mesure(url) for url in urls]
        self.assertEqual([n for n, _ in apres], avant)
        self.assertEqual([len(lignes) for _, lignes in apres], [6, 6])
        for reception in apres[0][1]:
            self.assertEqual(len(reception['photos_bon']), 1)
            self.assertEqual(len(reception['abimes'][0]['photos']), 1)
            self.assertEqual(reception['autres'][0]['nom'], 'Panneau Jinko 710 Wc')

    def test_corriger_un_brouillon_puis_recevoir(self):
        bc, ligne, produit = self._bcf(quantite=72)
        brouillon = self._brouillon(bc, ligne, 70, abimes=self._abimes(2)).data
        rid = brouillon['id']
        self._photo(rid)
        self._photo(rid, 'abime', abime=brouillon['abimes'][0]['id'])
        # L'ancien contenu n'est pas déduit du reste ; l'abîmé retiré laisse sa photo.
        corps = {'numero_bon': 'BL-71', 'note': 'recompté', 'modifiee_le_lu': brouillon['modifiee_le'],
                 'lignes': [{'ligne_commande': ligne.id, 'quantite': 71}]}
        coupure = mock.patch('apps.stock.brouillon_reception.poser_abime',
                             side_effect=RuntimeError('coupure'))
        with coupure:
            self.assertEqual(self._corriger(rid, corps, cle='c1').status_code, 500)
        relue = self._lire(rid)
        self.assertEqual((relue['lignes'][0]['quantite'], relue['numero_bon']), (70, ''))
        self.assertEqual(len(relue['abimes']), 1)

        corrige = self._corriger(rid, corps, cle='c1')
        self.assertEqual(corrige.status_code, 200, corrige.content)
        self.assertEqual((corrige.data['id'], corrige.data['lignes'][0]['quantite']), (rid, 71))
        self.assertEqual(corrige.data['abimes'], [])
        self.assertEqual(len(corrige.data['photos_bon']), 2)
        self.assertNotEqual(corrige.data['modifiee_le'], brouillon['modifiee_le'])
        self.assertNotIn('prix', json.dumps(corrige.data))
        self.assertEqual(self._corriger(rid, corps, cle='c1').data, corrige.data)

        perime = self._corriger(rid, corps)
        self.assertEqual(perime.status_code, 409, perime.content)
        self.assertIn(self.user.username, perime.data['detail'])
        trop = self._corriger(rid, {'lignes': [{'ligne_commande': ligne.id}]})
        self.assertEqual(trop.status_code, 400, trop.content)
        self.assertIn('lignes', trop.data)
        _co, _user, etranger = self._societe(['stock_voir', 'achats_receptionner'])
        self.assertEqual(self._corriger(rid, {'note': 'x'}, api=etranger).status_code, 404)

        reponse = self._recevoir(bc, ligne, 71, brouillon=rid, numero_bon='BL-71', cle='r1')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self._stock(produit), 71)
        annule = self._corriger(rid, {'note': 'x'})
        self.assertEqual(annule.status_code, 409, annule.content)

    def test_autre_chose_est_arrive(self):
        bc, ligne, produit = self._bcf(quantite=10)
        disjoncteur, cable = self._article(self.company), self._article(self.company, 'Câble')
        autre_co, _user, _api = self._societe(['stock_voir'])
        for code, autres in ((409, [{'produit': produit.id, 'quantite': 1}]),
                             (400, [{'produit': self._article(autre_co).id, 'quantite': 1}]),
                             (409, [{'produit': disjoncteur.id, 'quantite': 1}] * 2)):
            refus = self._recevoir(bc, ligne, 4, autres=autres)
            self.assertEqual(refus.status_code, code, refus.content)
        self.assertEqual(ReceptionFournisseur.objects.filter(bon_commande=bc).count(), 0)

        autres = [{'produit': disjoncteur.id, 'quantite': 3}]
        brouillon = self._brouillon(bc, ligne, 4).data
        corrige = self._corriger(brouillon['id'], {'autres': autres})
        self.assertEqual(corrige.status_code, 200, corrige.content)
        self.assertEqual(cles(corrige.data['autres']),
                         cles(FORME['reception']['cles_neuves']['autres']))
        self.assertEqual(corrige.data['lignes'][0]['quantite'], 4)

        reponse = self._recevoir(bc, ligne, 4, brouillon=brouillon['id'], autres=autres + [
            {'produit': cable.id, 'quantite': 1}])
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self._stock(disjoncteur), 0)
        trop = reponse.data['trop_recu']
        self.assertEqual(cles(trop), cles(FORME['autre_arrive']['trop_recu']))
        self.assertEqual([(t['attendu'], t['compte'], t['entre']) for t in trop],
                         [(0, 3, 0), (0, 1, 0)])
        self.assertNotIn('prix', json.dumps(trop))
        points = PointAVerifier.objects.filter(company=self.company).order_by('pk')
        self.assertTrue(points[0].message.startswith(
            '3 Disjoncteur AC 32 A arrivés sans être commandés'))
        trancher(points[0], 'garder', self.user)
        trancher(points[1], 'rendre', self.user)
        self.assertEqual((self._stock(disjoncteur), self._stock(cable)), (3, 0))

    def test_recevoir_remplace_le_brouillon_sans_double_entree(self):
        bc, ligne, produit = self._bcf(quantite=74)
        brouillon = self._brouillon(bc, ligne, 3, abimes=self._abimes(1)).data
        self._photo(brouillon['id'])
        self._photo(brouillon['id'], 'abime', abime=brouillon['abimes'][0]['id'])
        corps = dict(brouillon=brouillon['id'], abimes=self._abimes(1),
                     numero_bon='BL-9', cle='b1')

        reponse = self._recevoir(bc, ligne, 71, **corps)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertIs(reponse.data['brouillon_annule'], True)
        rejeu = self._recevoir(bc, ligne, 71, **corps)
        self.assertEqual(rejeu.status_code, 200, rejeu.content)
        self.assertEqual(rejeu.data['reception'], reponse.data['reception'])
        confirme = self.api.post(
            f'{BASE}/receptions-fournisseur/{brouillon["id"]}/confirmer/', {}, format='json')
        self.assertEqual(confirme.status_code, 409, confirme.content)
        self.assertEqual(self._stock(produit), 71)
        self.assertEqual(ReceptionFournisseur.objects.filter(
            bon_commande=bc, statut='confirme').count(), 1)

        nouvelle = self._lire(reponse.data['reception']['id'])
        self.assertEqual(len(nouvelle['photos_bon']), 1)
        self.assertEqual(len(nouvelle['abimes'][0]['photos']), 1)
        self.assertEqual(self.api.get(nouvelle['photos_bon'][0]['url']).status_code, 200)
        self.assertEqual(self._lire(brouillon['id'])['photos_bon'], [])

    def test_recevoir_un_brouillon_corrige_entre_temps_est_refuse(self):
        bc, ligne, produit = self._bcf(quantite=10)
        brouillon = self._brouillon(bc, ligne, 3).data
        lu = brouillon['modifiee_le']
        corrige = self.api.patch(
            f'{BASE}/receptions-fournisseur/{brouillon["id"]}/',
            {'lignes': [{'ligne_commande': ligne.pk, 'quantite': 4}]}, format='json')
        self.assertEqual(corrige.status_code, 200, corrige.content)
        corps = dict(brouillon=brouillon['id'])

        refus = self._recevoir(bc, ligne, 3, modifiee_le_lu=lu, cle='m1', **corps)
        self.assertEqual(refus.status_code, 409, refus.content)
        self.assertIn('modifiée entre-temps par', refus.data['detail'])
        self.assertEqual(self._stock(produit), 0)
        self.assertEqual(self._lire(brouillon['id'])['statut'], 'brouillon')
        self.assertEqual(ReceptionFournisseur.objects.filter(bon_commande=bc).count(), 1)

        accepte = self._recevoir(
            bc, ligne, 4, modifiee_le_lu=corrige.data['modifiee_le'], cle='m2', **corps)
        self.assertEqual(accepte.status_code, 200, accepte.content)
        self.assertEqual(self._stock(produit), 4)

    def test_brouillon_refuse_rien_n_est_recu(self):
        bc, ligne, produit = self._bcf(quantite=10)
        autre_bc, autre_ligne, _p = self._bcf(quantite=5)
        ailleurs = self._brouillon(autre_bc, autre_ligne, 1).data['id']
        annule = self._brouillon(bc, ligne, 1).data['id']
        self.api.post(f'{BASE}/receptions-fournisseur/{annule}/annuler/', {}, format='json')
        for brouillon, attendu in ((ailleurs, 409), (annule, 409), (999999999, 404)):
            reponse = self._recevoir(bc, ligne, 4, brouillon=brouillon)
            self.assertEqual(reponse.status_code, attendu, reponse.content)
        self.assertEqual(self._stock(produit), 0)
        self.assertEqual(ReceptionFournisseur.objects.filter(
            bon_commande=bc).exclude(pk=annule).count(), 0)

    def test_numeros_et_corps_refuses(self):
        bc, ligne, produit = self._bcf()
        trop = self._recevoir(bc, ligne, 1, abimes=self._abimes(
            1, numeros_serie=['A', 'B']))
        self.assertEqual(trop.status_code, 400, trop.content)
        incomplet = self._recevoir(bc, ligne, 1, abimes={'quantite': 1})
        self.assertEqual(incomplet.status_code, 400, incomplet.content)
        rien = self._recevoir(bc, ligne, 0)
        self.assertEqual(rien.status_code, 400, rien.content)
        self.assertEqual(ReceptionFournisseur.objects.filter(bon_commande=bc).count(), 0)
        self.assertEqual(self._stock(produit), 0)

    def test_societe_droits_et_photos(self):
        bc, ligne, _produit = self._bcf()
        reponse = self._recevoir(bc, ligne, 70, abimes=self._abimes())
        reception = reponse.data['reception']['id']
        abime = reponse.data['abimes'][0]['id']

        for contenu in (b'%PDF-1.4 contenu', b'du texte'):
            refus = self._photo(reception, 'abime', contenu, abime=abime)
            self.assertEqual(refus.status_code, 400, refus.content)
        self.assertEqual(self.depot.objets, {})  # le PDF refusé ne reste pas
        premiere = self._photo(reception, 'abime', cle='p1', abime=abime)
        rejouee = self._photo(reception, 'abime', cle='p1', abime=abime)
        self.assertEqual(premiere.data, rejouee.data)
        self.assertEqual(len(self.depot.objets), 1)
        fichier = self.api.get(premiere.data['url'])
        self.assertEqual(fichier.status_code, 200)
        self.assertEqual(fichier.content, PNG)

        _co, _user, etranger = self._societe(
            ['stock_voir', 'achats_receptionner', 'achats_commander'])
        self.assertEqual(etranger.get(premiere.data['url']).status_code, 404)
        self.assertEqual(self._regler(abime, {'clore': True}, etranger).status_code, 404)
        self.assertEqual(etranger.get(f'{BASE}/abimes-reception/').data['count'], 0)

        _lecteur, lecteur = self._compte(self.company, ['stock_voir'])
        self.assertEqual(self._regler(abime, {'clore': True}, lecteur).status_code, 403)
        _acheteur, acheteur = self._compte(self.company, ['stock_voir', 'achats_commander'])
        self.assertEqual(self._regler(abime, {'clore': True}, acheteur).status_code, 200)

    def test_filtre_statut_des_commandes(self):
        self._bcf()
        url = f'{BASE}/bons-commande-fournisseur/'
        for filtre, attendu in (('envoye', 1), ('brouillon,envoye', 1), ('recu', 0)):
            reponse = self.api.get(f'{url}?statut={filtre}')
            self.assertEqual(reponse.status_code, 200, reponse.content)
            donnees = reponse.data
            lignes = donnees['results'] if isinstance(donnees, dict) else donnees
            self.assertEqual(len(lignes), attendu, filtre)
        self.assertEqual(self.api.get(f'{url}?statut=envoye,perdu').status_code, 400)


class DeuxGestesSimultanesTests(_Gestes, TransactionTestCase):
    """Deux personnes sur la même commande, deux connexions : jamais un
    interblocage (500), et le stock ne compte que ce qui a été reçu."""

    def _neuf(self):
        api = APIClient(raise_request_exception=False)
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        return api

    def _croiser(self, premier, second):
        """``premier`` s'arrête avant de relire la commande, ``second`` avant de
        verrouiller sa ligne : l'instant où l'ordre des verrous compte."""
        rendez_vous, vus, statuts = threading.Barrier(2), set(), {}

        def arreter(qui, fonction):
            def suivie(*args, **kwargs):
                nom = threading.current_thread().name
                if nom == qui and nom not in vus:
                    vus.add(nom)
                    try:
                        rendez_vous.wait(1)
                    except threading.BrokenBarrierError:
                        pass  # l'autre attend déjà son tour : c'est voulu
                return fonction(*args, **kwargs)
            return suivie

        def jouer(geste):
            try:
                statuts[threading.current_thread().name] = geste().status_code
            finally:
                connection.close()

        fils = [threading.Thread(target=jouer, args=(geste,), name=nom)
                for nom, geste in (('premier', premier), ('second', second))]
        with mock.patch.object(abimes_reception, 'recaler_statut', arreter(
                'premier', abimes_reception.recaler_statut)), \
             mock.patch.object(trop_recu, 'enregistrer_confirmation', arreter(
                 'premier', trop_recu.enregistrer_confirmation)), \
             mock.patch.object(services, '_garde_annulation_reception_entiere', arreter(
                 'premier', services._garde_annulation_reception_entiere)), \
             mock.patch.object(services, '_verrouiller_ligne_bcf', arreter(
                 'second', services._verrouiller_ligne_bcf)):
            for fil in fils:
                fil.start()
            for fil in fils:
                fil.join(60)
        return [statuts.get('premier'), statuts.get('second')]

    def _recevoir_a_la_place(self, bc, ligne, bons, brouillon):
        api = self._neuf()
        return lambda: api.post(
            f'{BASE}/bons-commande-fournisseur/{bc.id}/recevoir/',
            {'receptions': [{'ligne': ligne.id, 'quantite': bons}], 'brouillon': brouillon},
            format='json')

    def _action(self, reception_id, action):
        api = self._neuf()
        return lambda: api.post(
            f'{BASE}/receptions-fournisseur/{reception_id}/{action}/', {}, format='json')

    def test_confirmer_un_brouillon_pendant_une_reception(self):
        bc, ligne, produit = self._bcf(10)
        un = self._brouillon(bc, ligne, 3).data['id']
        deux = self._brouillon(bc, ligne, 4).data['id']
        self.assertEqual(self._croiser(
            self._action(deux, 'confirmer'),
            self._recevoir_a_la_place(bc, ligne, 3, un)), [200, 200])
        self.assertEqual((self._stock(produit), self._en_route(produit)), (7, 3))

    def test_annuler_une_reception_pendant_une_autre(self):
        bc, ligne, produit = self._bcf(10)
        recue = self._recevoir(bc, ligne, 4).data['reception']['id']
        brouillon = self._brouillon(bc, ligne, 3).data['id']
        self.assertEqual(self._croiser(
            self._action(recue, 'annuler'),
            self._recevoir_a_la_place(bc, ligne, 3, brouillon)), [200, 200])
        self.assertEqual((self._stock(produit), self._en_route(produit)), (3, 7))

    def test_regler_un_abime_pendant_une_reception(self):
        bc, ligne, produit = self._bcf(10)
        abime = self._recevoir(bc, ligne, 3, abimes=self._abimes()).data['abimes'][0]['id']
        brouillon = self._brouillon(bc, ligne, 3).data['id']
        api = self._neuf()
        self.assertEqual(self._croiser(
            lambda: self._regler(abime, {'attente': 'avoir'}, api=api),
            self._recevoir_a_la_place(bc, ligne, 3, brouillon)), [200, 200])
        self.assertEqual((self._stock(produit), self._en_route(produit)), (6, 2))

    def _pendant(self, cible, geste, autre):
        """Joue ``autre`` (seconde connexion) au moment où ``geste`` appelle
        ``cible`` : après sa première lecture de la commande, avant ses verrous."""
        reel, statuts, lances = getattr(services, cible), [], []

        def jouer():
            try:
                statuts.append(autre().status_code)
            finally:
                connection.close()

        def suivie(*args, **kwargs):
            if not lances:  # une seule fois, même si ``autre`` repasse ici
                lances.append(True)
                fil = threading.Thread(target=jouer)
                fil.start()
                fil.join(60)
            return reel(*args, **kwargs)

        with mock.patch.object(services, cible, suivie):
            reponse = geste()
        return reponse, statuts

    def _annuler_commande(self, bc):
        api = self._neuf()
        return lambda: api.post(
            f'{BASE}/bons-commande-fournisseur/{bc.id}/annuler/',
            {'motif_annulation': 'Erreur'}, format='json')

    def test_annuler_la_commande_pendant_une_reception(self):
        for recu, statut in ((3, 'envoye'), (10, 'recu')):
            bc, ligne, produit = self._bcf(10)
            reponse, autre = self._pendant(
                'motif_bcf_engage', self._annuler_commande(bc),
                self._recevoir_a_la_place(bc, ligne, recu, None))
            self.assertEqual((reponse.status_code, autre), (409, [200]), reponse.content)
            self.assertIn('Une réception vient d’entrer', reponse.data['detail'])
            bc.refresh_from_db()
            self.assertEqual((bc.statut, self._stock(produit)), (statut, recu))

    def test_la_seconde_annulation_d_une_commande_est_refusee(self):
        bc, _, _ = self._bcf(10)
        reponse, autre = self._pendant(
            'motif_bcf_engage', self._annuler_commande(bc),
            self._annuler_commande(bc))
        self.assertEqual((reponse.status_code, autre), (409, [200]), reponse.content)
        self.assertIn('vient d’être annulée', reponse.data['detail'])

    def test_recevoir_une_commande_annulee_entre_temps(self):
        for cible, geste in (
                ('motif_series_en_trop', lambda bc, lg: self._recevoir(bc, lg, 3)),
                ('bcf_refuse_reception', lambda bc, lg: self._brouillon(bc, lg, 3))):
            bc, ligne, produit = self._bcf(10)
            reponse, autre = self._pendant(
                cible, lambda: geste(bc, ligne), self._annuler_commande(bc))
            self.assertEqual((reponse.status_code, autre), (409, [200]), reponse.content)
            self.assertIn('annulé', reponse.data['detail'])
            self.assertFalse(bc.receptions.exists())
            self.assertEqual(self._stock(produit), 0)

    def test_confirmer_pendant_qu_une_suite_cite_la_reception(self):
        """La provision écrite après une confirmation cite la réception PUIS la
        commande ; à son COMMIT, PostgreSQL les retient dans cet ordre. Un geste
        qui tient la commande ne doit pas l'attendre : l'un des deux tombait en
        500 (interblocage)."""
        bc, ligne, produit = self._bcf(10)
        recue = self._brouillon(bc, ligne, 3).data['id']
        statuts = []

        def confirmer():
            try:
                statuts.append(self._action(recue, 'confirmer')().status_code)
            finally:
                connection.close()

        fil = threading.Thread(target=confirmer)
        with transaction.atomic(), connection.cursor() as sql:
            sql.execute('SELECT 1 FROM stock_receptionfournisseur WHERE id = %s FOR KEY SHARE', [recue])
            fil.start()
            fil.join(3)
            sql.execute('SELECT 1 FROM stock_boncommandefournisseur WHERE id = %s FOR KEY SHARE', [bc.pk])
        fil.join(60)
        self.assertEqual((statuts, self._stock(produit)), ([200], 3))

    def test_trois_confirmations_simultanees_un_seul_effet(self):
        """Trois appuis au même instant : un 200, deux 409, jamais un 500, et la
        provision de la réception est écrite (elle se perdait en silence)."""
        from apps.installations.models_gr_ir import ReceptionNonFacturee
        for tour in range(8):
            bc, ligne, produit = self._bcf(10)
            recue = self._brouillon(bc, ligne, 3).data['id']
            depart, statuts = threading.Barrier(3), []

            def confirmer(geste):
                try:
                    depart.wait(30)
                    statuts.append(geste().status_code)
                finally:
                    connection.close()

            fils = [threading.Thread(target=confirmer, args=(self._action(recue, 'confirmer'),))
                    for _ in range(3)]
            for fil in fils:
                fil.start()
            for fil in fils:
                fil.join(60)
            self.assertEqual((sorted(statuts), self._stock(produit)), ([200, 409, 409], 3), tour)
            self.assertEqual(ReceptionNonFacturee.objects.filter(reception_id=recue).count(), 1, tour)
