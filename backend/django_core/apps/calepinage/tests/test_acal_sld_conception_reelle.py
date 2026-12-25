# -*- coding: utf-8 -*-
"""ACAL55 — le schéma unifilaire d'une conception RÉELLE, sans doublure.

LE CONSTAT (C-ACAL-059)
-----------------------
Dès qu'un calepinage devenait calculable (module + onduleur désignés sur des
fiches complètes), ``GET schema-unifilaire/``, le ``POST`` d'édition et
``GET schema-unifilaire.dxf/`` levaient ``AttributeError: 'ResultatChaines'
object has no attribute 'protections'`` (``core/electrique/schema.py``) : le
dessin recevait le ``ResultatChaines`` de la conception au lieu d'un
``ResultatElectrique`` complet. Les tests existants ne le voyaient pas parce
qu'ils remplaçaient ``conception_du_calepinage`` par une doublure.

Ici : AUCUNE doublure de ``conception_du_calepinage`` ni de
``resoudre_materiel`` — les Produit et leurs FicheTechnique sont créés en
base, l'entrée électrique est posée par ``enregistrer_entree``, et la source
réelle (``core.electrique.concevoir``, via l'adaptateur unique
``electrique.resultat_electrique_complet``) est exercée de bout en bout.
"""
from __future__ import annotations

from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.electrique import (
    conception_du_calepinage, enregistrer_entree,
    resultat_electrique_complet,
)
from apps.calepinage.services.sld import rendu_du_schema
from apps.stock.models import FicheTechnique, Produit

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [{
        'id': 'z1', 'label': 'Sud', 'neededPanels': 12,
        'result': {'count': 12},
        'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0,
    }],
}


def url_schema(pk):
    return f'{url_detail(pk)}schema-unifilaire/'


def url_dxf(pk):
    return f'{url_detail(pk)}schema-unifilaire.dxf/'


def contenu(reponse):
    if getattr(reponse, 'streaming', False):
        return b''.join(reponse.streaming_content)
    return reponse.content


class BaseConceptionReelle(BaseApiCalepinage):
    """Un calepinage réel : zone de 12 modules, épingle, matériel désigné."""

    def setUp(self):
        super().setUp()
        self.module = self._produit(
            nom='Module 710', type_fiche='module', vmp_v=41.4, voc_v=49.3,
            isc_a=18.59, imp_a=17.59, pmax_wc=710.0)
        self.onduleur = self._produit(
            nom='Onduleur 10 kW', type_fiche='onduleur', ond_n_mppt=2,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=26.0, ond_ac_kw=10.0,
            ond_phases=3)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT)
        enregistrer_entree(self.calepinage, {
            'module_produit': self.module.pk,
            'onduleur_produit': self.onduleur.pk,
            # Températures SAISIES : aucun appel réseau (TMY) pendant le test.
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
            'phases': 3,
        })

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL55-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit

    def _norme_francaise(self):
        ParametresCalepinage.objects.create(
            company=self.company,
            norme_electrique={'norme': 'nf_c_15_100'})


class ConceptionReelle(BaseConceptionReelle):

    def test_get_post_dxf_sans_doublure(self):
        self._norme_francaise()
        reponse = self.api.get(url_schema(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['manquantes'], [])
        self.assertTrue(reponse.data['svg'])
        clefs = [bloc['clef'] for bloc in reponse.data['blocs']]
        for attendu in ('champ', 'onduleur', 'disjoncteur_ac'):
            self.assertIn(attendu, clefs)

        poste = self.api.post(url_schema(self.calepinage.pk),
                              {'libelles': {'champ': 'X'}}, format='json')
        self.assertEqual(poste.status_code, 200, poste.data)
        champ = next(bloc for bloc in poste.data['blocs']
                     if bloc['clef'] == 'champ')
        self.assertEqual(champ['titre'], 'X')
        self.assertEqual(poste.data['edition']['libelles'], {'champ': 'X'})
        self.calepinage.refresh_from_db()
        self.assertEqual(
            self.calepinage.resultat['sld_edition']['libelles'],
            {'champ': 'X'})

        dxf = self.api.get(url_dxf(self.calepinage.pk))
        self.assertEqual(dxf.status_code, 200)
        self.assertTrue(contenu(dxf))

    def test_deux_get_successifs_rendent_le_meme_svg(self):
        self._norme_francaise()
        premier = self.api.get(url_schema(self.calepinage.pk))
        second = self.api.get(url_schema(self.calepinage.pk))
        self.assertEqual(premier.status_code, 200, premier.data)
        self.assertEqual(premier.data['svg'], second.data['svg'])

    def test_p102_12_relie_a_un_devis_signe_le_calepinage_garde_les_textes_entiers(self):
        """Seul le schéma du DEVIS garde le dessin signé : l'étape Électrique
        et le document du calepinage écrivent leurs textes en entier."""
        import datetime
        import re

        from apps.ventes.models import Devis

        self._norme_francaise()
        nom = 'Onduleur hybride triphasé de référence très longue 10 kW, version export'
        Produit.objects.filter(pk=self.onduleur.pk).update(nom=nom)
        self.calepinage.devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-P102-12',
            statut=Devis.Statut.ACCEPTE, date_acceptation=datetime.date(2026, 11, 12))
        self.calepinage.save()
        svg = self.api.get(url_schema(self.calepinage.pk)).data['svg']
        textes = re.findall(r'<text[^>]*>([^<]*)</text>', svg)
        self.assertEqual([texte for texte in textes if texte.endswith('…')], [])
        self.assertIn(nom, ' '.join(textes))

    def test_sans_norme_topologie_sans_calibre(self):
        reponse = self.api.get(url_schema(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['svg'])
        clefs = [bloc['clef'] for bloc in reponse.data['blocs']]
        self.assertIn('champ', clefs)
        self.assertIn('onduleur', clefs)
        # Aucun organe décidé sans norme : ni disjoncteur, ni sectionneur,
        # ni différentiel — et donc aucun calibre ni repère imprimé.
        for organe in ('disjoncteur_ac', 'sectionneur_dc', 'ddr',
                       'parafoudre_ac', 'fusibles'):
            self.assertNotIn(organe, clefs)
        for bloc in reponse.data['blocs']:
            self.assertFalse(bloc['repere'], bloc)

    def test_acal1713_sans_norme_la_nomenclature_servie_liste_ce_que_la_planche_dessine(self):
        """ACAL1713 — calepinage en base, AUCUNE norme : la planche servie par
        ``GET schema-unifilaire/`` dessine panneaux, coffret DC, onduleur et
        barrette de terre ; sa nomenclature les liste avec leur quantité RÉELLE
        (12 modules posés, 1 onduleur, 1 barrette), sans calibre ni section
        inventés."""
        import re

        reponse = self.api.get(url_schema(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        svg = reponse.data['svg']
        self.assertTrue(svg)
        # Les en-têtes d'une planche sans norme : ni « Calibre », ni section.
        self.assertIn('>Qté<', svg)
        self.assertNotIn('Calibre / section', svg)
        lignes = re.findall(r'<g data-equipement="\d+">(.*?)</g>', svg)
        textes = [re.findall(r'>([^<]+)</text>', ligne) for ligne in lignes]
        self.assertTrue(textes, 'nomenclature vide : en-têtes seuls')
        dessines = {bloc['clef']: bloc['titre'] for bloc in reponse.data['blocs']}
        for clef in ('champ', 'coffret_dc', 'onduleur'):
            self.assertIn(clef, dessines)
        par_titre = {ligne[0]: ligne[1:] for ligne in textes}
        conception, _m, _d, _doc = conception_du_calepinage(self.calepinage)
        self.assertEqual(par_titre[dessines['champ']],
                         ['%d u' % conception.entree.nb_modules])
        self.assertEqual(conception.entree.nb_modules, 12)
        self.assertEqual(par_titre[dessines['onduleur']], ['1 u'])
        # ACAL1713 c2 — les protections du NOYAU (même ``concevoir`` que la
        # planche), avec repère et quantité ; le coffret est ARM1, jamais une
        # ligne « Coffret DC » sans quantité ; une ligne dit ce qui reste à
        # calculer et pourquoi.
        from core.electrique.schema import NOTE_SANS_NORME
        noyau = resultat_electrique_complet(conception)
        self.assertTrue(noyau.protections)
        for protection in noyau.protections:
            self.assertEqual(par_titre[protection.repere][-1],
                             '%d u' % protection.quantite)
        self.assertIn('ARM1', par_titre)
        self.assertNotIn(dessines['coffret_dc'], par_titre)
        self.assertIn([NOTE_SANS_NORME], textes)
        # La planche dessine UNE barrette de terre : la nomenclature la liste.
        self.assertIn('Barrette de terre unique', svg)
        self.assertEqual(par_titre.get('Barrette de terre'), ['1 u'])
        for valeurs in textes:
            for valeur in valeurs:
                self.assertNotIn('mm²', valeur)
                self.assertNotRegex(valeur, r'\d+\s?A\b')

    def test_le_schema_colore_chaque_chaine_comme_la_carte(self):
        """ACAL1337 — les couleurs du SVG servi sont celles de l'affectation servie
        (``couleur_chaine``), une ligne de légende par chaîne."""
        from apps.calepinage.services.chaines import affectation

        self._norme_francaise()
        conception, _m, _d, _doc = conception_du_calepinage(self.calepinage)
        couleurs = {ligne['chaine']: ligne['couleur_chaine']
                    for ligne in affectation(conception) if ligne['chaine'] is not None}
        self.assertTrue(couleurs)
        svg = self.api.get(url_schema(self.calepinage.pk)).data['svg']
        for numero, couleur in couleurs.items():
            self.assertIn('stroke="%s"' % couleur, svg)
            self.assertIn('Chaîne %d' % numero, svg)

    def test_la_legende_suit_le_numero_de_chaine(self):
        """ACAL1337 — une affectation servie qui commence par la chaîne 2 : la légende
        dit « Chaîne 1 » avant « Chaîne 2 », chaque chaîne garde SA couleur."""
        from apps.calepinage.services import sld

        lignes = [{'chaine': 2, 'couleur_chaine': '#c2410c'},
                  {'chaine': None, 'couleur_chaine': None},
                  {'chaine': 1, 'couleur_chaine': '#1d4ed8'},
                  {'chaine': 2, 'couleur_chaine': '#c2410c'}]
        with mock.patch.object(sld, '_lignes_d_affectation', return_value=lignes):
            couleurs = sld._couleurs_des_chaines(None, {})
        self.assertEqual(couleurs, (('Chaîne 1', '#1d4ed8'), ('Chaîne 2', '#c2410c')))

    def test_les_sections_du_schema_sont_celles_de_la_nomenclature(self):
        """Une seule source : la liaison du schéma (écran et PDF) porte la section du
        câble imprimé à la nomenclature, sans cheminement tracé ; longueur non inventée."""
        self._norme_francaise()
        reponse = self.api.get(url_schema(self.calepinage.pk)).data
        liaisons = reponse['schema_electrique']['liaisons']
        for cote in ('dc', 'ac'):
            section = liaisons[cote]['section_mm2']
            self.assertIsNotNone(section, cote)
            self.assertIn(('%s mm²' % ('%g' % section).replace('.', ',')), reponse['svg'])
            self.assertIsNone(liaisons[cote]['longueur_m'], cote)

    def test_un_trace_partiel_garde_les_sections_des_deux_cotes(self):
        """Seul le continu tracé : le dessin dit aussi la section alternative de
        la nomenclature (même câble, même section des deux côtés du document)."""
        self._norme_francaise()
        sans_trace = self.api.get(url_schema(self.calepinage.pk)).data
        attendues = {cote: sans_trace['schema_electrique']['liaisons'][cote]['section_mm2']
                     for cote in ('dc', 'ac')}
        for troncon in ({'longueurSaisieM': 28}, {}):
            self.calepinage.roof_layout = dict(LAYOUT, electrical={'cheminements': [
                dict(troncon, id='liaison DC', cote='dc', points=[])]})
            self.calepinage.save(update_fields=['roof_layout'])
            liaisons = self.api.get(url_schema(self.calepinage.pk)).data['schema_electrique']['liaisons']
            self.assertEqual({cote: liaisons[cote]['section_mm2'] for cote in ('dc', 'ac')},
                             attendues, troncon)

    def test_schema_electrique_chaines_reelles_sans_ecriture(self):
        """SCHEL-B2 — la 7e clé : les chaînes de l'affectation SERVIE, colorées
        par la palette du noyau ; la lecture n'écrit rien (empreinte rangée et
        ``resultat`` intacts)."""
        from apps.calepinage.services.chaines import affectation
        from apps.calepinage.selectors import schema_electrique_du_calepinage
        from core.electrique.schema_electrique import CLES_DOCUMENT

        self._norme_francaise()
        self.calepinage.refresh_from_db()
        avant = (self.calepinage.resultat, self.calepinage.updated_at)
        doc = self.api.get(url_schema(self.calepinage.pk)).data['schema_electrique']
        self.assertEqual(tuple(doc), CLES_DOCUMENT)
        self.assertEqual(doc['source'], 'calepinage')
        self.assertEqual(doc['option'], 'sans_batterie')
        self.assertIsNone(doc['batterie'])
        conception, _m, _d, _doc = conception_du_calepinage(self.calepinage)
        servies = {ligne['chaine']: ligne['couleur_chaine']
                   for ligne in affectation(conception) if ligne['chaine'] is not None}
        self.assertEqual({c['numero']: c['couleur'] for c in doc['chaines']}, servies)
        self.assertEqual(sum(c['nb_panneaux'] for c in doc['chaines']), 12)
        self.assertEqual(doc['panneaux']['nombre'], 12)
        self.assertEqual(doc['onduleurs'][0]['nombre'], 1)
        self.assertEqual(doc['cote_reseau']['etat'], 'calcule')
        self.assertNotIn('prix', str(doc).lower())
        self.assertEqual(schema_electrique_du_calepinage(self.calepinage), doc)
        self.calepinage.refresh_from_db()
        self.assertEqual((self.calepinage.resultat, self.calepinage.updated_at), avant)

    def test_schema_electrique_batterie_declaree_capacite_nominale(self):
        """SCHEL-B2 — batterie déclarée : unités = packs, capacité = nominale
        de la fiche × packs (jamais l'utile) ; l'option dessinée est « avec »."""
        batterie = Produit.objects.create(
            company=self.company, nom='Pack 10 kWh', marque='Marque',
            sku='SCHEL-B2-B', prix_achat=Decimal('999'),
            prix_vente=Decimal('1500'), quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=batterie, type_fiche='batterie',
            bat_kwh_nominal=10.0, bat_kwh_usable=9.0, bat_dod_pct=90.0,
            bat_rendement_ar_pct=94.0)
        enregistrer_entree(self.calepinage, {
            'batterie': {'produit': batterie.pk, 'packs': 2,
                         'strategie': 'autoconso'}})
        self._norme_francaise()
        doc = self.api.get(url_schema(self.calepinage.pk)).data['schema_electrique']
        self.assertEqual(doc['option'], 'avec_batterie')
        self.assertEqual(doc['batterie']['unites'], 2)
        self.assertEqual(doc['batterie']['capacite_kwh'], 20)
        self.assertIn('Pack 10 kWh', doc['batterie']['designation'])
        self.assertIsNone(doc['batterie']['protection'])

    def test_annexe_devis_inchangee(self):
        """Le jumeau client (``apps.ventes.selectors.schema_unifilaire_svg``)
        dessine, sur le MÊME résultat complet, le MÊME SVG que le calepinage
        sans édition — la porte cross-app n'a pas bougé."""
        from apps.ventes.selectors import schema_unifilaire_svg
        from core.electrique import concevoir

        conception, _m, _d, _doc = conception_du_calepinage(self.calepinage)
        complet = resultat_electrique_complet(conception)
        self.assertEqual(complet, concevoir(conception.entree))
        cartouche = {'client': 'Atlas', 'reference': 'CAL-1',
                     'date': '21/09/2026'}
        self.assertEqual(
            rendu_du_schema(conception.entree, complet,
                            cartouche=cartouche)['svg'],
            schema_unifilaire_svg(entree=conception.entree, resultat=complet,
                                  cartouche=cartouche))


class TensionDuMaterielDcTest(BaseConceptionReelle):
    """Une chaîne au-dessus de la tension du matériel DC (sectionneur, parafoudre)
    mais sous le maximum de l'onduleur (1100 V) : l'étape Électrique, « Prêt à
    envoyer ? » et le schéma disent le même bloquant ; le catalogue de la société
    le lève quand il porte un matériel de tension suffisante."""

    CODE = 'CH_VOC_FROID_AU_DESSUS_ORGANES_DC'

    def setUp(self):
        super().setUp()
        self._norme_francaise()
        zone = dict(LAYOUT['zones'][0], neededPanels=20, result={'count': 20})
        self.calepinage.roof_layout = dict(LAYOUT, zones=[zone])
        self.calepinage.save(update_fields=['roof_layout'])
        enregistrer_entree(self.calepinage, {
            'module_produit': self.module.pk, 'onduleur_produit': self.onduleur.pk,
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0, 'phases': 3,
            'affectation_manuelle': [
                {'module': 'z1#%d' % n, 'chaine': 1, 'mppt': 1, 'onduleur': 1}
                for n in range(1, 21)]})

    def _organe(self, type_, tension, company=None):
        produit = Produit.objects.create(
            company=company or self.company, nom=f'{type_} {tension}', sku=f'DC-{type_}-{tension}',
            prix_achat=Decimal('99'), prix_vente=Decimal('150'), quantite_stock=1)
        FicheTechnique.objects.create(
            company=company or self.company, produit=produit, type_fiche='protection',
            prot_type=type_, prot_cote='dc', prot_tension_v=tension)

    def _evaluation(self):
        reponse = self.api.post(f'{url_detail(self.calepinage.pk)}evaluer-electrique/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _motif(self, evaluation):
        return next((m for m in evaluation['publication']['motifs'] if m['code'] == self.CODE), None)

    def test_le_meme_bloquant_a_l_etape_au_controle_et_au_schema(self):
        evaluation = self._evaluation()
        motif = self._motif(evaluation)
        self.assertIsNotNone(motif, evaluation['publication'])
        self.assertEqual(motif['statut'], 'bloquant')
        self.assertFalse(evaluation['publiable'])
        ligne = evaluation['chaines'][0]
        self.assertGreater(ligne['voc_froid_v'], 1000.0)
        self.assertLess(ligne['voc_froid_v'], 1100.0)
        self.assertEqual(ligne['voc_froid_limite_v'], 1000.0)
        self.assertIs(ligne['voc_froid_conforme'], False)
        from core.electrique.types import fr
        self.assertIn(fr(ligne['voc_froid_v'], 1), motif['libelle'])
        self.assertIn('panneaux par chaîne', motif['libelle'])

        controle = self.api.get(f'{url_detail(self.calepinage.pk)}pret-a-envoyer/',
                                {'etape': 'electrique'}).data
        dossier = next(c for c in controle['controles'] if c['code'] == 'verdict_electrique')
        self.assertEqual(dossier['etat'], 'bloquant')
        point = next(p for p in dossier['points'] if p['code'] == self.CODE)
        self.assertEqual(point['phrase'], motif['libelle'])
        self.assertEqual(point['geste'], 'Revoir les chaînes')

        schema = self.api.get(url_schema(self.calepinage.pk)).data
        self.assertFalse(schema['svg'])
        self.assertIn(motif['libelle'], schema['bloquants'])

    def test_le_materiel_du_catalogue_leve_le_bloquant_et_le_schema_le_designe(self):
        for type_ in ('sectionneur', 'parafoudre'):
            self._organe(type_, 1500.0)
        evaluation = self._evaluation()
        self.assertIsNone(self._motif(evaluation), evaluation['publication'])
        self.assertIs(evaluation['chaines'][0]['voc_froid_conforme'], True)
        svg = self.api.get(url_schema(self.calepinage.pk)).data['svg']
        self.assertIn('1500 V DC', svg)
        self.assertNotIn('1000 V DC', svg)

    def test_le_materiel_d_une_autre_societe_ne_compte_pas(self):
        for type_ in ('sectionneur', 'parafoudre'):
            self._organe(type_, 1500.0, company=self.autre)
        self.assertIsNotNone(self._motif(self._evaluation()))


class PanSansModuleDunDossierAUnModuleTest(BaseConceptionReelle):
    """Un pan sans ``moduleId``, dans un dossier qui ne déclare qu'UN module, prend sa fiche : 853 dit
    7 × 715 + 5 × 715 = 8,58 kWc à la lecture du devis, dans les documents et dans la conception."""

    def test_853_dit_8_58_partout(self):
        from apps.calepinage.services.electrique import (
            enregistrer_entree, resultat_calepinage)
        from apps.calepinage.services.mesures import mesures_du_document
        from apps.ventes.domain.geometrie import lire_layout
        from apps.ventes.selectors_calepinage import kwc_lu_du_layout

        produit = self._produit(
            nom='Module 715', type_fiche='module', vmp_v=41.6, voc_v=49.5,
            isc_a=18.6, imp_a=17.6, pmax_wc=715.0)
        module_id = 'produit-%d' % produit.pk

        def pan(cle, nombre, watt, avec_module):
            geo = {'count': nombre, 'kwc': nombre * watt / 1000,
                   'azimuthDeg': 180, 'tiltDeg': 15,
                   'panels': [{'cx': k, 'cy': 0} for k in range(nombre)]}
            if avec_module:
                geo['moduleId'] = module_id
            return {'id': cle, 'label': cle, 'neededPanels': nombre,
                    'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0,
                    'geometry': geo}

        document = {
            'version': 2, 'pin': {'lat': 33.57, 'lng': -7.58},
            'zones': [pan('a', 7, 715, True), pan('b', 5, 720, False)],
            'modules': [{
                'id': module_id, 'produitId': produit.pk,
                'libelle': 'Module 715', 'longueurMm': 2384,
                'largeurMm': 1303, 'pmaxWc': 715, 'source': 'fiche'}],
            'panelWatt': 715, 'result': {'panels': 12, 'kwc': 8.605}}

        self.assertEqual(kwc_lu_du_layout(document), 8.58)
        self.assertEqual(lire_layout(document).modeles, [
            {'produit_id': produit.pk, 'watt': 715, 'count': 12}])
        self.assertEqual(mesures_du_document(document)['kwc'], 8.58)
        # Sans entrée électrique au module 715 (celle d'un autre module,
        # ou aucune), les documents ne disent pas 8,555 non plus.
        self.calepinage.roof_layout = document
        self.calepinage.save()
        autre = self._produit(
            nom='Module 710 bis', type_fiche='module', vmp_v=41.0, voc_v=49.0,
            isc_a=18.4, imp_a=17.4, pmax_wc=710.0)
        for module_de_l_entree in (autre, produit):
            enregistrer_entree(self.calepinage, {
                'module_produit': module_de_l_entree.pk,
                'onduleur_produit': self.onduleur.pk,
                'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
                'phases': 3})
            self.calepinage.refresh_from_db()
            resultat = resultat_calepinage(self.calepinage)
            self.assertEqual(resultat['pose']['kwc'], 8.58)
            self.assertEqual(
                [p['kwc'] for p in resultat['pose']['pans']], [5.005, 3.575])
            self.assertEqual(
                mesures_du_document(document, resultat)['kwc'], 8.58)


class CoupureUrgenceDcDessineeTest(SimpleTestCase):
    """ACAL1551 — « arrêt rapide exigé : oui » ajoute SOC1 « Coupure
    d'urgence DC (arrêt rapide) » : il est DESSINÉ côté continu (bloc
    ``organe_dc``, après le sectionneur, relié), servi au document « schéma
    électrique », et la planche ne le dit plus « non dessiné »."""

    MODULE = {'vmp_v': 41.4, 'voc_v': 49.3, 'isc_a': 18.59, 'imp_a': 17.59,
              'pmax_wc': 710.0}
    ONDULEUR = {'n_mppt': 2, 'mppt_v_min': 160.0, 'mppt_v_max': 950.0,
                'v_max_abs': 1100.0, 'i_max_mppt_a': 26.0, 'ac_kw': 10.0,
                'phases': 3}

    def _planche(self, arret_rapide):
        from core.electrique.schema_electrique import document_schema_electrique

        from apps.calepinage.services import sld
        from apps.calepinage.services.chaines import concevoir_par_pan
        from apps.calepinage.services.electrique import temperatures_site
        from apps.calepinage.services.norme import norme_applicable

        conception = concevoir_par_pan(
            {'version': 2, 'zones': [{'id': 'z1', 'label': 'Sud', 'geometry': {
                'count': 12, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}}]},
            module_specs=self.MODULE, onduleur_specs=self.ONDULEUR,
            temperatures=temperatures_site(saisie={
                'temperature_min_c': -5.0, 'temperature_max_c': 70.0}),
            regime='TT')
        donnees = {'protections': {'exigences': {'arret_rapide': arret_rapide}}}
        norme = norme_applicable({'norme_electrique': {'norme': 'nf_c_15_100'}})
        resultat, gabarit = sld.resultat_et_gabarit_decides(
            conception, donnees, norme, reglages={})
        dessin = rendu_du_schema(conception.entree, resultat, gabarit=gabarit)
        document = document_schema_electrique(conception.entree, resultat)
        return dessin, gabarit, document

    def test_oui_pose_le_bloc_soc1_cote_continu_relie(self):
        from apps.calepinage.services.protections import (
            DESIGNATION_ARRET_RAPIDE, MENTION_SOCIETE)

        dessin, gabarit, document = self._planche('oui')
        clefs = [bloc['clef'] for bloc in dessin['blocs']]
        organe = next(bloc for bloc in dessin['blocs']
                      if bloc['clef'] == 'organe_dc')
        self.assertEqual((organe['repere'], organe['titre'],
                          organe['sous_titre']),
                         ('SOC1', DESIGNATION_ARRET_RAPIDE, MENTION_SOCIETE))
        self.assertEqual(clefs.index('organe_dc'),
                         clefs.index('sectionneur_dc') + 1)
        self.assertIn('data-repere="SOC1"', dessin['svg'])
        sans, _gabarit, _document = self._planche('non')
        self.assertEqual(len(dessin['liaisons']), len(sans['liaisons']) + 1)
        self.assertNotIn('SOC1', gabarit.get('bandeau') or '')
        self.assertIn('organe_dc', [o['clef'] for o in
                                    document['coffret_dc']['organes']])

    def test_non_rien_de_plus_que_la_planche_d_avant(self):
        dessin, gabarit, document = self._planche('non')
        self.assertNotIn('organe_dc', [b['clef'] for b in dessin['blocs']])
        self.assertNotIn('organe_dc', [o['clef'] for o in
                                       document['coffret_dc']['organes']])


class ReglagesSocieteDeLaPlancheTest(SimpleTestCase):
    """REP-676b — la planche lit la check-list décidée AVEC les réglages
    société (réglage foudre…), comme le résultat électrique."""

    def test_les_reglages_vont_a_la_checklist_decidee(self):
        from apps.calepinage.services import sld

        reglages = {'foudre': {'valeur': 'oui', 'source': 'societe'}}
        with mock.patch('apps.calepinage.services.electrique.'
                        'checklist_decidee',
                        return_value=([], [])) as decidee, \
                mock.patch('apps.calepinage.services.electrique.'
                           'resultat_electrique_complet',
                           return_value='resultat'):
            resultat, _gabarit = sld.resultat_et_gabarit_decides(
                'conception', {}, None, gabarit={}, reglages=reglages)
        self.assertEqual(resultat, 'resultat')
        self.assertIs(decidee.call_args.kwargs['reglages'], reglages)
