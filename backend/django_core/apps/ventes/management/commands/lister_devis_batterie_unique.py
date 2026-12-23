"""ACAL2148 (D-ACAL-311) — DOUBLE CONTRÔLE du calcul unique de la batterie.

Pour chaque BROUILLON (le seul devis que le calcul unique change) dont l'étude
horaire porte une batterie : autoconsommation, couverture et économies « avec
batterie » du moteur du devis (avant) et du calcul unique, celui du calepinage
(après) ; l'écart en points d'autoconsommation et en MAD d'économies par an, le
motif quand le calcul unique ne s'applique pas ; à la fin, les plus grands écarts.
R1 (lot 69) — aussi le taux « avec » des cartes Éco / Max de la page client : celui
du moteur (avant) et celui au compteur que la carte affiche désormais (après).
D-ACAL-324 — aussi les brouillons SANS batterie dont le calepinage a une simulation :
autoconsommation, couverture et économies des douze journées moyennes (avant) et de
la simulation heure par heure (après), avec leur propre compte et leur plus grand écart.
Un devis envoyé, accepté ou signé ne change pas : il n'est pas listé.

LECTURE SEULE. Aucun mode d'écriture n'existe : rien n'est enregistré, rien n'est mis
en file (``selectors_calepinage.lecture_sans_relance``), aucun statut touché, aucun réglage créé (une société sans réglage tarifaire est listée
sans écart plutôt que de passer par ``TariffSettings.get``, qui en créerait un).

    python manage.py lister_devis_batterie_unique [--company <id>]
"""
import logging

from django.core.management.base import BaseCommand

from apps.ventes.horaire.batterie_servie import comparaison_du_devis
from apps.ventes.horaire.bilan_sans_batterie import comparaison_sans_du_devis

logger = logging.getLogger(__name__)


def _pct(valeur):
    return '—' if valeur is None else f'{valeur * 100:.1f} %'


def _mad(valeur):
    return '—' if valeur is None else f'{valeur:.0f} MAD/an'


def devis_a_lister(company_id=None):
    """Les brouillons à étude horaire, par société puis référence (QuerySet en lecture)."""
    from apps.ventes.models import Devis
    qs = (Devis.objects.select_related('company').filter(statut=Devis.Statut.BROUILLON)
          .filter(etude_params__has_key='etude_horaire'))
    if company_id:
        qs = qs.filter(company_id=company_id)
    return qs.order_by('company_id', 'reference')


def taux_des_cartes_comparees(devis):
    """R1 (lot 69) — ``[(titre, taux avant, taux après)]`` des cartes Éco / Max.

    Avant : le taux « avec batterie » du moteur pour la taille ; après : le même cumul
    lu au compteur (``offres_tailles._annuel_au_compteur``), celui que la carte affiche.
    LECTURE SEULE : une société sans réglage tarifaire n'est pas calculée (le moteur
    passerait par ``TariffSettings.get``, qui en créerait un) ; ne lève jamais."""
    from apps.ventes import offres_tailles as ot
    from apps.ventes.domain.composition_imposee import cles_tailles_servies
    from apps.ventes.horaire.batterie_servie import _tarifs
    try:
        if _tarifs(devis, lecture_seule=True) is None:
            return []
        contexte = ot._contexte(devis)
        if contexte is None:
            return []
        champs = ot._champs_des_tailles(contexte, ot._compter_panneaux_du_devis(devis))
        stockees = ot.lire_config_stockee(devis)
        servies = cles_tailles_servies(devis)
        cartes = []
        for cle in ('eco', 'max'):
            config = (stockees.get(cle) or {}).get('config') or {}
            nb = int(config['nb_panneaux']) if config.get('nb_panneaux') else champs.get(cle)
            if cle not in servies or not nb:
                continue
            sortie = {}
            ot._carte_moteur(contexte, nb, config or None, avec_servable=True, sortie_profonde=sortie)
            etude = sortie.get('etude') or {}
            avant = (etude.get('annuel') or {}).get('taux_autoconso_avec')
            if avant is None:
                continue
            apres = (ot._annuel_au_compteur(contexte, etude) or {}).get('taux_autoconso_avec')
            cartes.append((ot.TITRES[cle], avant, apres))
        return cartes
    except Exception:  # noqa: BLE001 — contrôle en lecture, jamais bloquant (D-ENF22-BLE001)
        logger.warning('lister_devis_batterie_unique : cartes Éco / Max illisibles (%s)',
                       getattr(devis, 'reference', None), exc_info=True)
        return []


def _texte_cartes(cartes):
    if not cartes:
        return ''
    return ' ; cartes ' + ', '.join(f'{titre} {_pct(avant)} → {_pct(apres)}' for titre, avant, apres in cartes)


def _societe(ligne):
    societe, nom = ligne.get('societe_id'), ligne.get('societe_nom')
    return f"société {'—' if societe is None else societe}{f' ({nom})' if nom else ''}"


def _texte_sans(ligne):
    """D-ACAL-324 — la ligne d'un brouillon sans batterie : douze journées moyennes → simulation."""
    ecart = ligne['ecart_points']
    return (f"{_societe(ligne)} · {ligne['reference']} sans batterie : autoconso {_pct(ligne['autoconso_avant'])} → "
            f"{_pct(ligne['autoconso_apres'])} ; couverture {_pct(ligne['couverture_avant'])} → "
            f"{_pct(ligne['couverture_apres'])} ; économies {_mad(ligne['economie_avant_mad'])} → "
            f"{_mad(ligne['economie_apres_mad'])} ; écart "
            + ('—' if ecart is None else f"{ecart:.2f} pt, {ligne['ecart_mad']:+.0f} MAD/an")
            + (f" ; {ligne['motif']}" if ligne['motif'] else ''))


def _bilan_des_sans(lignes):
    chiffrees = [ligne for ligne in lignes if ligne['ecart_points'] is not None]
    texte = f'{len(lignes)} brouillons sans batterie avec une simulation listés'
    if not chiffrees:
        return texte + '.'
    points = max(chiffrees, key=lambda ligne: ligne['ecart_points'])
    argent = max(chiffrees, key=lambda ligne: abs(ligne['ecart_mad']))
    return (f"{texte} ; plus grand écart sans batterie : {points['ecart_points']:.2f} pt ({points['reference']}) ; "
            f"{argent['ecart_mad']:+.0f} MAD/an ({argent['reference']}).")


class Command(BaseCommand):
    help = ('LECTURE SEULE — brouillons : autoconsommation, couverture et économies avant/après le calcul '
            'unique du calepinage, avec batterie (ACAL2148) et sans batterie (D-ACAL-324).')

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None)

    def handle(self, *args, **options):
        from apps.ventes.selectors_calepinage import lecture_sans_relance
        with lecture_sans_relance():
            self._lister(options)

    def _lister(self, options):
        pire_pt = pire_mad = pire_carte = None
        sans_batterie = []
        compte = 0
        for devis in devis_a_lister(options.get('company')):
            ligne = comparaison_du_devis(devis)
            if ligne is None:
                sans = comparaison_sans_du_devis(devis)
                if sans is not None:
                    sans_batterie.append(sans)
                    self.stdout.write(_texte_sans(sans))
                continue
            compte += 1
            cartes = taux_des_cartes_comparees(devis)
            ecart, ecart_mad = ligne['ecart_points'], ligne['ecart_mad']
            # Lot 69 (C6) — la société d'abord, puis chaque chiffre du devis : autoconsommation
            # avec batterie (avant → après), sans batterie (inchangée), couverture, économies.
            self.stdout.write(
                f"{_societe(ligne)} · "
                f"{ligne['reference']} autoconso avec batterie {_pct(ligne['autoconso_avant'])} → "
                f"{_pct(ligne['autoconso_apres'])} ; autoconso sans batterie {_pct(ligne.get('autoconso_sans'))} "
                f"(inchangée) ; couverture {_pct(ligne['couverture_avant'])} → "
                f"{_pct(ligne['couverture_apres'])} ; économies {_mad(ligne['economie_avant_mad'])} → "
                f"{_mad(ligne['economie_apres_mad'])} (sans batterie {_mad(ligne.get('economie_sans_mad'))}) ; écart "
                + ('—' if ecart is None else f'{ecart:.2f} pt, {ecart_mad:+.0f} MAD/an')
                + _texte_cartes(cartes)
                + (f" ; {ligne['motif']}" if ligne['motif'] else ''))
            for titre, avant, apres in cartes:
                if apres is None:
                    continue
                points = abs(apres - avant) * 100
                if pire_carte is None or points > pire_carte[0]:
                    pire_carte = (points, ligne['reference'], titre)
            if ecart is not None and (pire_pt is None or ecart > pire_pt[0]):
                pire_pt = (ecart, ligne['reference'])
            if ecart_mad is not None and (pire_mad is None or abs(ecart_mad) > abs(pire_mad[0])):
                pire_mad = (ecart_mad, ligne['reference'])
        self.stdout.write(_bilan_des_sans(sans_batterie))
        self.stdout.write(f'{compte} brouillons avec batterie listés.')
        dernier = ('Plus grand écart : aucun' if pire_pt is None else
                   f'Plus grand écart : {pire_pt[0]:.2f} pt ({pire_pt[1]}) ; '
                   f'{pire_mad[0]:+.0f} MAD/an ({pire_mad[1]})')
        if pire_carte is not None:
            dernier += f' ; cartes Éco / Max {pire_carte[0]:.2f} pt ({pire_carte[1]}, {pire_carte[2]})'
        self.stdout.write(dernier + '.')
