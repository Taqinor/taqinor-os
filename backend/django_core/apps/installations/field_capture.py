"""F9–F19 — services de capture/réconciliation terrain d'une intervention.

  * F9  — n° de série par composant (+ OCR swappable no-op) → parc installé.
  * F10 — annotation d'une photo (dessin + légende).
  * F11 — réconciliation du matériel consommé (prévu vs utilisé), justification
          requise sur variance, consommation réelle → mouvements de stock.
  * F12 — surface de revue des dépassements (seuil % éditable en Paramètres).
  * F13 — mémos vocaux (stockage objet) + F14 transcription swappable no-op.
  * F15 — temps d'équipe (durée sur site + temps de trajet).
  * F16 — réserves (punch-list) → suivi intervention / ticket SAV.
  * F17 — réconciliation du retour d'outillage.
  * F18 — sign-off des consignes de sécurité (checklist configurable).

Tout est company-scopé ; la société est posée côté serveur. Additif. La machine
à états de l'intervention n'est JAMAIS touchée par ces services (séparée du
chantier et de STAGES.py).
"""
from decimal import Decimal

from django.utils import timezone

from . import swappable
from .models import (
    ConsommationLigne, Installation, MaterielConsommation, SafetyCheckItem,
    SafetyChecklistSlot, SafetySignoff,
)

import logging

logger = logging.getLogger(__name__)


# ── F9 — n° de série par composant → parc installé (sav.Equipement) ──────────
MESSAGE_SERIE_DOUBLON = (
    "Ce numéro de série est déjà relevé ou déjà au parc SAV.")
MESSAGE_SERIE_AU_PARC = (
    "Série déjà au parc SAV : corrigez-la depuis la fiche équipement.")


MESSAGE_SERIE_DEJA_RELEVE = "N° de série déjà relevé."
MESSAGE_SERIE_DEJA_AU_PARC = "N° de série déjà au parc SAV."


def raison_serie_en_double(company, numero, *, exclude_id=None):
    """ACHT47 — message lisible si ce n° de série (non vide) existe déjà :
    relevé terrain d'une AUTRE ligne de la société, ou équipement du parc SAV
    (contrainte `uniq_equipement_serie_par_societe`) ; ``None`` sinon. Évite
    l'`IntegrityError` (500) : le doublon est refusé dès la saisie."""
    from .models import ComponentSerial
    numero = (numero or '').strip()
    if not numero:
        return None
    qs = ComponentSerial.objects.filter(
        company=company, numero_serie__iexact=numero)
    if exclude_id is not None:
        qs = qs.exclude(pk=exclude_id)
    if qs.exists():
        return MESSAGE_SERIE_DEJA_RELEVE
    from apps.sav.selectors import equipement_scoped_by_serial
    if equipement_scoped_by_serial(company, numero) is not None:
        return MESSAGE_SERIE_DEJA_AU_PARC
    return None


#: Revue chantier 26/10/2026 — bornes des caractéristiques de plaque.
CARACTERISTIQUES_MAX_CLES = 10
CARACTERISTIQUES_MAX_VALEUR = 255
MESSAGE_SERIE_SANS_COMPOSANT = (
    "Choisissez le composant (produit) ou saisissez sa désignation.")
CAPTURE_SOURCES = ('scan', 'saisie', 'photo')


def _refuse_constante(nom):
    raise ValueError(f'constante JSON refusée : {nom}')


def cle_de_caracteristique(cle):
    """La clé telle qu'elle s'enregistre : sans NUL, rognée à 40."""
    return cle.replace('\x00', '').strip()[:40]


def valider_caracteristiques(valeur):
    """Revue chantier 26/10/2026 — ``(dict, None)`` ou ``(None, message)``.
    Dict PLAT d'au plus 10 clés texte, valeurs texte ou nombre (jamais une
    liste/un objet imbriqué) ; ``None``/vide → ``{}``. Une chaîne JSON
    (corps multipart) est décodée."""
    import json
    import math
    if valeur in (None, ''):
        return {}, None
    if isinstance(valeur, str):
        try:
            # NaN / Infinity / -Infinity refusés (jsonb ne les accepte pas).
            valeur = json.loads(valeur, parse_constant=_refuse_constante)
        except ValueError:
            return None, "Caractéristiques illisibles (objet attendu)."
    if not isinstance(valeur, dict):
        return None, "Caractéristiques : objet clé → valeur attendu."
    if len(valeur) > CARACTERISTIQUES_MAX_CLES:
        return None, (f"Caractéristiques : {CARACTERISTIQUES_MAX_CLES} "
                      "champs au plus.")
    propre = {}
    for cle, val in valeur.items():
        if not isinstance(cle, str):
            return None, "Caractéristiques : nom de champ invalide."
        if isinstance(val, bool) or not isinstance(val, (str, int, float)):
            return None, (f"Caractéristiques : « {cle} » doit être un texte "
                          "ou un nombre.")
        if isinstance(val, float) and not math.isfinite(val):
            return None, (f"Caractéristiques : « {cle} » doit être un nombre "
                          "fini.")
        if isinstance(val, str) and '\x00' in val:
            return None, (f"Caractéristiques : « {cle} » ne doit pas contenir "
                          "de caractère nul.")
        # api-fuzz-full 27/10 (ENF11) : la forme des CLÉS est inexprimable au
        # schéma OpenAPI 3.0 (pas de ``propertyNames``) — nettoyée comme les
        # valeurs (sans NUL, rognée à 40, vide ignorée), jamais refusée.
        cle = cle_de_caracteristique(cle)
        if isinstance(val, str):
            val = val.strip()[:CARACTERISTIQUES_MAX_VALEUR]
            if not val:
                continue
        if not cle:
            continue
        propre[cle] = val
    return propre, None


def champs_releve_serie(produit, data, *, exiger_composant=True):
    """Revue chantier 26/10/2026 — champs communs d'un relevé de série (vue
    ``ajouter-serial`` ET synchro hors-ligne ``intervention.serial``) :
    ``(champs, None)`` ou ``(None, {champ: message})``. Refuse un relevé
    sans ``produit`` ni ``designation`` ; avec un produit, la désignation
    vaut par défaut son nom. ``capture_source`` inconnue → « saisie ».
    ``exiger_composant=False`` (synchro) : une op déjà en file sur un
    terminal d'avant la règle reste applicable — le relevé sans composant
    est alors signalé à la clôture (``push_serials_to_parc``)."""
    designation = (data.get('designation') or '').strip()
    if produit is not None and not designation:
        designation = (getattr(produit, 'nom', '') or '')[:255]
    if produit is None and not designation and exiger_composant:
        return None, {'designation': MESSAGE_SERIE_SANS_COMPOSANT}
    caracteristiques, erreur = valider_caracteristiques(
        data.get('caracteristiques'))
    if erreur:
        return None, {'caracteristiques': erreur}
    source = (data.get('capture_source') or '').strip().lower()
    if source not in CAPTURE_SOURCES:
        source = 'saisie'
    return {'designation': designation,
            'caracteristiques': caracteristiques,
            'capture_source': source}, None


def numero_serie_en_double(company, numero, *, exclude_id=None):
    """ACHT37 — vrai si ce n° de série (non vide) existe déjà (voir
    ``raison_serie_en_double``)."""
    return raison_serie_en_double(
        company, numero, exclude_id=exclude_id) is not None


class ResultatPoussee(int):
    """ACHT47 — nombre d'équipements créés (``int``, compatible avec les
    appelants historiques) + ``conflits`` : relevés laissés ``pousse_parc=False``
    parce que leur série est déjà au parc (donnée héritée)."""
    conflits = ()


def pousser_si_cloturee(intervention, user):
    """ACHT47 — un relevé ajouté sur une intervention DÉJÀ terminée/validée est
    poussé au parc tout de suite (la poussée de clôture est passée). Jamais
    bloquant pour la saisie."""
    from .models import Intervention
    if intervention.statut not in (
            Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE):
        return None
    try:
        from django.db import transaction
        with transaction.atomic():
            return push_serials_to_parc(intervention, user)
    except Exception:
        logger.warning("pousser si cloturee : échec ignoré, comportement dégradé", exc_info=True)
        import logging
        logging.getLogger(__name__).warning(
            'ACHT47: poussée immédiate au parc échouée (intervention %s)',
            intervention.pk, exc_info=True)
        return None


def _quantites_bom_par_produit(installation):
    from .services import lignes_bom_entieres
    out = {}
    for produit_id, _designation, qte in lignes_bom_entieres(
            installation.bom):
        out[produit_id] = out.get(produit_id, 0) + int(qte)
    return out


def push_serials_to_parc(intervention, user):
    """F9 — pousse les n° de série relevés (avec un produit catalogue) vers le
    parc installé par l'ÉCRIVAIN UNIQUE ``sav.services.assurer_equipement_
    chantier`` (ACHT46/ACHT47) : date de pose = date de réception du chantier
    si posée. Idempotent via `pousse_parc`. Un n° VIDE n'empêche PAS la
    création. Un n° déjà au parc (donnée héritée) n'est JAMAIS une exception :
    le relevé reste ``pousse_parc=False`` et est signalé dans ``.conflits``.
    ACHT37 — appelé UNE fois à la clôture (jamais depuis un GET).
    Revue chantier 26/10/2026 — un relevé SANS produit dont la désignation
    désigne exactement UN produit porteur de série de la nomenclature (casse
    ignorée) reçoit ce produit puis est poussé ; les autres restent en place,
    comptés dans ``.non_rattaches`` et signalés au chatter (jamais perdus
    en silence).
    Renvoie le nombre d'équipements créés (``ResultatPoussee``)."""
    from apps.sav.services import assurer_equipement_chantier
    from .selectors import produit_par_designation, produits_porteurs_de_serie
    inst = intervention.installation
    quantites = _quantites_bom_par_produit(inst)
    date_pose = (getattr(inst, 'date_reception', None)
                 or inst.date_pose_reelle or intervention.date_realisee
                 or timezone.localdate())
    created = 0
    conflits = []
    non_rattaches = 0
    sans_produit = list(intervention.serials.filter(
        pousse_parc=False, produit__isnull=True))
    if sans_produit:
        porteurs = produits_porteurs_de_serie(inst)
        for serial in sans_produit:
            produit = produit_par_designation(porteurs, serial.designation)
            if produit is None:
                non_rattaches += 1
                continue
            serial.produit = produit
            serial.save(update_fields=['produit'])
    if non_rattaches:
        from . import intervention_activity
        from .models import InterventionActivity
        note = (
            f"{non_rattaches} n° de série sans composant catalogue : non "
            "poussé(s) au parc SAV — choisissez le produit sur le relevé.")
        # Pas de répétition : la poussée tourne à chaque ajout sur une
        # intervention close ; une note identique déjà au chatter suffit.
        if not InterventionActivity.objects.filter(
                intervention=intervention,
                kind=InterventionActivity.Kind.NOTE, body=note).exists():
            intervention_activity.log_note(intervention, user, note)
    for serial in intervention.serials.filter(
            pousse_parc=False, produit__isnull=False):
        numero = (serial.numero_serie or '').strip() or None
        statut, _equip = assurer_equipement_chantier(
            company=intervention.company, installation=inst,
            produit=serial.produit, numero_serie=numero,
            quantite_ligne=quantites.get(serial.produit_id, 1),
            date_pose=date_pose, created_by=user)
        if statut == 'doublon':
            conflits.append({'serial': serial.pk, 'numero_serie': numero})
            continue
        serial.pousse_parc = True
        serial.save(update_fields=['pousse_parc'])
        if statut == 'cree':
            created += 1
    resultat = ResultatPoussee(created)
    resultat.conflits = conflits
    resultat.non_rattaches = non_rattaches
    return resultat


# ── F11 — construction / synchronisation de la réconciliation matériel ────────
def _bom_quantities(installation):
    """{(produit_id, designation): quantite_prevue Decimal} depuis la
    nomenclature gelée du chantier. Cumule les lignes identiques.

    ASTK127 — plus de copie du lecteur de nomenclature : les lignes viennent
    de ``services.lignes_bom_entieres`` (le survivant unique, arrondi HALF_UP
    de la sortie de la vente) — le terrain lit 13 pour 12,5 m comme la
    réservation N14 et la facture."""
    from .services import lignes_bom_entieres
    out = {}
    for produit_id, designation, qte in lignes_bom_entieres(
            installation.bom):
        key = (produit_id, designation)
        out[key] = out.get(key, Decimal('0')) + Decimal(qte)
    return out


#: ACHT30 — messages des gardes communes (synchro terrain + vues).
MESSAGE_CONSOMMATION_VALIDEE = 'Réconciliation déjà validée.'
MESSAGE_INTERVENTION_VALIDEE = 'Intervention validée.'
# AAPV52 — saisie F11 (vues + synchro terrain) : le stock se compte en unités.
MESSAGE_QTE_ENTIERE_F11 = 'Quantité entière exigée (le stock se compte en unités).'
MOTIF_PAR_SERIES = 'comptee_par_series'
MESSAGE_QTE_PAR_SERIES = 'Cette quantité vient des numéros de série relevés : elle ne se saisit pas.'


def comptee_par_series(ligne):
    """La quantité de ``ligne`` vient des numéros relevés, pas d'une saisie."""
    return ligne.origine_quantite == ligne.OrigineQuantite.SERIES


def refus_quantite_f11(ligne, qte):
    """Pourquoi ``qte`` ne peut pas être saisie sur ``ligne`` ; None sinon."""
    if ligne is not None and comptee_par_series(ligne):
        return MESSAGE_QTE_PAR_SERIES
    return MESSAGE_QTE_ENTIERE_F11 if qte != qte.to_integral_value() else None


def consommation_modifiable(cons):
    """ACHT30 (C-ACHT-028) — LA garde : une réconciliation validée (stock
    déjà sorti) n'est plus modifiable, ni en ligne ni par la synchro."""
    return cons is None or not cons.valide


def intervention_modifiable(intervention):
    """ACHT30 — une intervention validée ne reçoit plus de relevé terrain
    (série, réserve) par la synchro."""
    from .models import Intervention
    return (intervention is None
            or intervention.statut != Intervention.Statut.VALIDEE)


def ensure_consommation(intervention):
    """F11 — garantit la réconciliation matériel de l'intervention et amorce ses
    lignes depuis la nomenclature gelée (prévu). Idempotent : ne touche pas une
    réconciliation validée, conserve les quantités utilisées et lignes hors
    nomenclature déjà saisies. Panneaux et onduleurs partent de ZÉRO (décision
    du fondateur, 25/12/2026) : le posé se compte sur les numéros de série
    (``compter_par_series``), il ne se recopie pas du total du chantier.
    Renvoie l'objet."""
    company = intervention.company
    cons, _ = MaterielConsommation.objects.get_or_create(
        intervention=intervention, defaults={'company': company})
    if cons.company_id is None and company is not None:
        cons.company = company
        cons.save(update_fields=['company'])
    if cons.valide:
        return cons
    besoins = _bom_quantities(intervention.installation)
    deja_pose = _deja_pose_f11(intervention.installation)
    existing = {(li.produit_id, li.designation): li
                for li in cons.lignes.filter(hors_nomenclature=False)}
    comptes = _panneaux_et_onduleurs(
        company, {cle[0] for cle in besoins if cle not in existing})
    seen = set()
    for i, ((produit_id, designation), qte) in enumerate(besoins.items()):
        key = (produit_id, designation)
        seen.add(key)
        li = existing.get(key)
        if li is None:
            ligne = ConsommationLigne(
                company=company, consommation=cons, produit_id=produit_id,
                designation=designation, quantite_prevue=qte,
                quantite_utilisee=(0 if produit_id in comptes else
                                   max(qte - deja_pose.get(produit_id, 0), 0)),
                ordre=i)
            ligne.save()
        elif li.quantite_prevue != qte or li.ordre != i:
            li.quantite_prevue = qte
            li.ordre = i
            li.save(update_fields=['quantite_prevue', 'ordre'])
    # Retire les lignes nomenclature disparues (jamais les hors-nomenclature).
    for key, li in existing.items():
        if key not in seen:
            li.delete()
    compter_par_series(cons)
    return cons


def compter_par_series(cons):
    """ACHT1984 — pose la quantité des panneaux et des onduleurs de ``cons`` :
    les numéros relevés sur CETTE visite (``selectors_lot.poses_de_la_visite``),
    moins ce qu'une ligne hors devis du même article porte. Un genre sans aucun
    numéro sur le chantier se saisit."""
    from .selectors_lot import poses_de_la_visite
    saisie, series = ConsommationLigne.OrigineQuantite
    lignes = list(cons.lignes.filter(produit__isnull=False, stock_applique=False)
                  .select_related('produit__categorie'))
    reste = poses_de_la_visite(
        cons.intervention, {li.produit_id: li.produit for li in lignes}.values(), _deja_pose_f11)
    for pid in reste:
        reste[pid] = max(reste[pid] - sum(
            li.quantite_utilisee for li in lignes
            if li.hors_nomenclature and li.produit_id == pid), 0)
    du_devis = [li for li in lignes if not li.hors_nomenclature]
    derniere = {li.produit_id: li for li in du_devis}
    for li in du_devis:
        pid, avant = li.produit_id, (li.quantite_utilisee, li.origine_quantite)
        if pid in reste:
            # Deux lignes d'un article : chacune son prévu, la dernière le reste.
            qte = reste[pid] if li is derniere[pid] else min(reste[pid], li.quantite_prevue)
            reste[pid] -= qte
            li.quantite_utilisee, li.origine_quantite = qte, series
        elif li.origine_quantite == series:  # ses numéros ont été retirés
            li.quantite_utilisee, li.origine_quantite = 0, saisie
        if (li.quantite_utilisee, li.origine_quantite) != avant:
            li.save(update_fields=['quantite_utilisee', 'origine_quantite'])


def _panneaux_et_onduleurs(company, produit_ids):
    """Parmi ``produit_ids``, les panneaux et les onduleurs (rôle du produit)."""
    from apps.stock.selectors import produits_qs
    from .entete_chantier import _genre
    ids = {pid for pid in produit_ids if pid}
    return {p.pk for p in produits_qs(company).filter(id__in=ids)
            .select_related('categorie') if _genre(p)} if ids else set()


def _deja_pose_f11(installation):
    """AAPV31 — ``{produit_id: Σ posé}`` des F11 déjà appliquées du chantier :
    la F11 suivante n'est pré-remplie que du reliquat non posé."""
    from django.db.models import Sum
    return {r['produit_id']: r['t'] for r in ConsommationLigne.objects.filter(
        consommation__intervention__installation=installation,
        stock_applique=True, produit__isnull=False).order_by()
        .values('produit_id').annotate(t=Sum('quantite_utilisee'))}


def ligne_needs_justification(ligne):
    """F11 — une ligne exige une justification quand utilisé ≠ prévu et qu'aucune
    justification (texte OU mémo vocal) n'est fournie. Moins que le prévu,
    compté sur les numéros de série : le compte se justifie seul."""
    if ligne.variance == 0 or (ligne.variance < 0 and comptee_par_series(ligne)):
        return False
    return not (ligne.justification.strip() or ligne.justification_memo_id)


def consommation_missing_justifications(cons):
    """Lignes en variance sans justification (bloquent la validation)."""
    return [li for li in cons.lignes.all() if ligne_needs_justification(li)]


def _deja_sorti_vente(installation):
    """ASTK258 — ``{'sorti': T, 'cumul': posé F11 déjà appliqué}`` par
    produit (T = ``sorties_de_la_vente``, F11 antérieures comprises) ; pour un
    chantier sans devis, les sorties du magasin, None s'il n'y en a pas."""
    from apps.ventes.selectors import sorties_de_la_vente
    from .sorties_de_stock import deja_sorti_sans_devis
    if not installation.devis_id:
        return deja_sorti_sans_devis(installation, _deja_pose_f11(installation))
    return {'sorti': sorties_de_la_vente(
        installation.devis_id, installation.company),
        'cumul': _deja_pose_f11(installation)}


def _quantite_a_sortir(produit_id, qte, en_stock, deja):
    """Ce qu'une ligne posée sort VRAIMENT du stock ; ``deja`` (muté) avance
    d'une ligne à l'autre."""
    due = qte if deja is None else max(
        Decimal('0'), deja['cumul'].get(produit_id, 0) + qte
        - deja['sorti'].get(produit_id, 0))
    # ERR80 — garde plancher : ne sors jamais plus que le stock en main
    # (on borne à zéro plutôt que de piloter `quantite_stock` négatif).
    sortie = min(due, en_stock) if en_stock > 0 else Decimal('0')
    if deja is not None:
        deja['cumul'][produit_id] = deja['cumul'].get(produit_id, 0) + qte
        deja['sorti'][produit_id] = deja['sorti'].get(produit_id, 0) + sortie
    return sortie


def produits_sortis(installation, sorties):
    """Les produits de ``sorties`` (``{produit_id: quantité sortie}``) qui
    quittent le stock : rien pour une quantité nulle, jamais une prestation
    (transport, pose), selon la règle de la fiche (``prestations_parmi``)."""
    from .carte_chantier import prestations_parmi
    sortis = {pid for pid, qte in sorties.items() if qte > 0}
    return sortis - prestations_parmi(installation, sortis) if sortis else sortis


def sorties_prevues(cons):
    """``[{ligne, quantite}]`` : ce que la validation sortira du stock, ligne à
    ligne (même calcul que ``validate_consommation``), pour que la confirmation
    n'annonce que cela ; vide une fois validée. Lecture seule."""
    installation = cons.intervention.installation
    if cons.valide or installation is None:
        return []
    deja, stock, lignes, totaux = _deja_sorti_vente(installation), {}, [], {}
    for li in cons.lignes.select_related('produit').all():
        qte, pid = li.quantite_utilisee or Decimal('0'), li.produit_id
        if li.stock_applique or pid is None or qte <= 0:
            continue
        en_stock = stock.setdefault(pid, li.produit.quantite_stock)
        sortie = _quantite_a_sortir(pid, qte, en_stock, deja)
        stock[pid] = en_stock - sortie
        totaux[pid] = totaux.get(pid, 0) + sortie
        lignes.append((li.id, pid, sortie))
    sortis = produits_sortis(installation, totaux)
    return [{'ligne': pk, 'quantite': Decimal(q)} for pk, pid, q in lignes if pid in sortis and q > 0]


def _note_de_consommation(intervention_id, reference):
    """La note des mouvements de stock écrits par une validation : elle les
    écrit et les relit."""
    from .sorties_de_stock import DEBUT_NOTE_POSE
    return f'{DEBUT_NOTE_POSE}{intervention_id} ({reference})'


def references_sorties(cons):
    """Combien d'articles la validation de ``cons`` a VRAIMENT sortis du stock,
    lu sur ses mouvements (un mouvement de quantité nulle n'a rien sorti) ;
    ``None`` tant qu'elle n'est pas validée."""
    installation = cons.intervention.installation
    if not cons.valide or installation is None:
        return None
    from apps.stock.selectors_wms import mouvements_par_references
    from apps.stock.services import mouvement_type_sortie
    return len(set(mouvements_par_references(cons.company, [installation.reference]).filter(
        type_mouvement=mouvement_type_sortie(), quantite__gt=0,
        note=_note_de_consommation(cons.intervention_id, installation.reference),
    ).values_list('produit_id', flat=True)))


def validate_consommation(cons, user):
    """F11 — valide la réconciliation : la consommation RÉELLE pilote le stock.

    Pour chaque ligne (sur SKU catalogue) non encore appliquée, crée UN
    MouvementStock SORTIE de la quantité réellement utilisée et décrémente le
    stock — idempotent via `stock_applique`. Lève ValueError si une variance
    n'est pas justifiée. Renvoie le nombre de références VRAIMENT sorties du
    stock (``produits_sortis`` : ni prestation, ni article déjà sorti).

    ACHT1 (D-ACHT-1) — la réservation N14 du chantier est SOLDÉE par la
    quantité posée (`solder_reservations_consommation_terrain` : décrémentée,
    `consomme=True` à 0, note « soldée par la consommation terrain »), puis le
    reliquat non posé est libéré : c'est la consommation terrain, pas
    l'estimation, qui meut le stock, et le « déjà sorti » reste lisible par
    tout écrivain de réservation (V2, réactivation, reserver-stock)."""
    from django.db import transaction
    from apps.stock.bilan_chantier import reste_charge
    from apps.stock.selectors import lock_produit
    from apps.stock.services_sortie import (
        sortir_pour_la_pose, verrouiller_les_articles_du_chantier, vider_la_camionnette,
    )

    sorties = {}
    poses = {}
    installation = cons.intervention.installation
    from .carte_chantier import prestations_parmi
    with transaction.atomic():
        # Deux validations du même chantier ne comptent pas les mêmes numéros.
        type(installation).objects.select_for_update().get(pk=installation.pk)
        compter_par_series(cons)
        missing = consommation_missing_justifications(cons)
        if missing:
            raise ValueError(
                "Justification requise sur les lignes en écart : "
                + ', '.join(li.designation for li in missing) + '.')
        verrouiller_les_articles_du_chantier(installation, {
            li.produit_id for li in cons.lignes.all() if li.produit_id and not li.stock_applique})
        # ASTK258 — la vente a déjà sorti T (facture, acompte, BC, F11
        # antérieures) : sortie = max(0, posé F11 cumulé − T) ; sans devis :
        # toute la pose (inchangé).
        deja = _deja_sorti_vente(installation)
        charges = reste_charge(cons.company, installation)
        lignes = (cons.lignes.select_for_update()
                  .filter(stock_applique=False, produit__isnull=False))
        prestations = prestations_parmi(installation, {li.produit_id for li in lignes})
        for li in lignes:
            qte = li.quantite_utilisee or Decimal('0')
            # Une prestation (pose, transport) n'est pas du stock : aucun
            # mouvement, comme la confirmation l'annonce (``sorties_prevues``).
            if qte <= 0 or li.produit_id in prestations:
                li.stock_applique = True
                li.save(update_fields=['stock_applique'])
                if qte > 0:  # sa réservation est soldée comme les autres
                    poses[li.produit_id] = poses.get(li.produit_id, Decimal('0')) + qte
                continue
            produit = lock_produit(li.produit_id)
            qte_avant = produit.quantite_stock
            qte_sortie = _quantite_a_sortir(li.produit_id, qte, qte_avant, deja)
            # AAPV52 — la saisie refuse toute quantité non entière (vues et
            # synchro terrain) ; record_stock_movement reste le filet (ASTK45).
            # L5 Stock (D8) — ce qui est chargé pour ce chantier sort d'abord de
            # sa camionnette.
            sortir_pour_la_pose(
                installation=installation, produit=produit, quantite=qte_sortie,
                note=_note_de_consommation(cons.intervention_id, installation.reference),
                user=user, charges=charges,
                # YSTCK3 — consommation DEPUIS la camionnette assignée à
                # l'intervention (si posée) : décrémente CE StockEmplacement
                # plutôt que de laisser le principal absorber la baisse à
                # tort. Sans camionnette assignée : comportement historique
                # inchangé (défaut None).
                emplacement=cons.intervention.camionnette)
            vider_la_camionnette(
                installation=installation, produit=produit, quantite=qte - qte_sortie, user=user, charges=charges)
            li.stock_applique = True
            li.save(update_fields=['stock_applique'])
            sorties[li.produit_id] = sorties.get(li.produit_id, 0) + qte_sortie
            poses[li.produit_id] = poses.get(li.produit_id, Decimal('0')) + qte
        # ACHT1 — la réservation devis est SOLDÉE par ce qui a été posé (jamais
        # re-réservée par une V2 / réactivation / reserver-stock), puis le
        # reliquat non posé est libéré : aucune double sortie à « Installé ».
        from .services import (
            release_reservations, solder_reservations_consommation_terrain,
        )
        solder_reservations_consommation_terrain(installation, poses)
        # AAPV31 (D-AAPV-3) — seuls les produits posés par CETTE F11.
        release_reservations(installation, produits=poses)
        cons.valide = True
        cons.valide_par = user
        cons.valide_le = timezone.now()
        cons.save(update_fields=['valide', 'valide_par', 'valide_le'])
    return len(produits_sortis(installation, sorties))


# ── F12 — surface de revue des dépassements ──────────────────────────────────
def overage_threshold_pct(company):
    """Seuil (%) de dépassement éditable en Paramètres (défaut 10)."""
    if company is None:
        return Decimal('10')
    try:
        from apps.parametres.models import CompanyProfile
        prof = CompanyProfile.lire(company)
        val = getattr(prof, 'overage_seuil_pct', None)
        return Decimal(str(val)) if val is not None else Decimal('10')
    except Exception:
        logger.warning("overage threshold pct : échec ignoré, comportement dégradé", exc_info=True)
        return Decimal('10')


def consommation_overage(cons, threshold_pct=None):
    """F12 — lignes dont le dépassement (utilisé/prévu − 1) excède le seuil %.

    Une ligne hors-nomenclature (prévu = 0) avec une quantité utilisée > 0
    compte comme dépassement total. Renvoie une liste de dicts décrivant chaque
    dépassement, avec sa justification — JAMAIS de prix d'achat ni de marge."""
    if threshold_pct is None:
        threshold_pct = overage_threshold_pct(cons.company)
    seuil = Decimal(str(threshold_pct))
    rows = []
    for li in cons.lignes.all():
        prevu = li.quantite_prevue or Decimal('0')
        utilise = li.quantite_utilisee or Decimal('0')
        if utilise <= prevu:
            continue
        if prevu == 0:
            pct = Decimal('100')
        else:
            pct = (utilise - prevu) / prevu * Decimal('100')
        if pct < seuil:
            continue
        rows.append({
            'ligne_id': li.id,
            'designation': li.designation,
            'quantite_prevue': prevu,
            'quantite_utilisee': utilise,
            'depassement_pct': round(pct, 1),
            'justification': li.justification,
            'justification_memo': li.justification_memo_id,
        })
    return rows


def interventions_en_revue(company, threshold_pct=None):
    """F12 — interventions de la société dont la consommation validée dépasse le
    seuil. Renvoie [(intervention, [overage_rows])]."""
    if threshold_pct is None:
        threshold_pct = overage_threshold_pct(company)
    out = []
    qs = (MaterielConsommation.objects
          .filter(company=company, valide=True)
          .select_related('intervention', 'intervention__installation')
          .prefetch_related('lignes'))
    for cons in qs:
        rows = consommation_overage(cons, threshold_pct)
        if rows:
            out.append((cons.intervention, rows))
    return out


# ── F15 — temps d'équipe (durée sur site + temps de trajet) ──────────────────
def _minutes_between(start, end):
    if not (start and end):
        return None
    delta = end - start
    if delta.total_seconds() < 0:  # ACHT131 — ordre inversé : durée inconnue
        return None
    return round(delta.total_seconds() / 60)


def crew_time(intervention):
    """F15 — durée sur site (arrivée → fin) et temps de trajet (départ-dépôt →
    arrivée, + arrivée→retour si renseigné), en minutes. La « fin » est l'heure
    de passage à « Terminée » si connue (date_realisee + check-in), sinon le
    retour-dépôt. Renvoie un dict de minutes (valeurs None si données absentes).

    Alimente le champ chantier des jours-homme réels via labour_days()."""
    # Heure de fin sur site : retour dépôt sinon non borné.
    on_site = _minutes_between(intervention.arrivee_site_le,
                               intervention.retour_depot_le)
    trajet_aller = _minutes_between(intervention.depart_depot_le,
                                    intervention.arrivee_site_le)
    return {
        'depart_depot_le': intervention.depart_depot_le,
        'arrivee_site_le': intervention.arrivee_site_le,
        'retour_depot_le': intervention.retour_depot_le,
        'duree_sur_site_min': on_site,
        'trajet_aller_min': trajet_aller,
    }


def labour_days_for_intervention(intervention, heures_jour=8):
    """F15 — jours-homme estimés de l'intervention : durée sur site × taille
    d'équipe / (heures_jour). None si la durée n'est pas connue."""
    t = crew_time(intervention)
    minutes = t['duree_sur_site_min']
    if minutes is None:
        return None
    equipe = max(intervention.equipe.count(), 1)
    jours = Decimal(minutes) / Decimal(60) / Decimal(heures_jour) * equipe
    return round(jours, 2)


def push_labour_to_chantier(intervention, heures_jour=8):
    """F15 — additionne les jours-homme réels de TOUTES les interventions du
    chantier dans `Installation.labour_jours_reels`. Idempotent (recalcul
    complet, jamais d'accumulation en double). Renvoie la valeur posée."""
    inst = intervention.installation
    total = Decimal('0')
    has_data = False
    for itv in inst.interventions.all():
        jd = labour_days_for_intervention(itv, heures_jour)
        if jd is not None:
            total += Decimal(str(jd))
            has_data = True
    if not has_data:
        return inst.labour_jours_reels
    inst.labour_jours_reels = round(total, 1)
    inst.save(update_fields=['labour_jours_reels'])
    return inst.labour_jours_reels


# ── F18 — consignes de sécurité (checklist configurable + sign-off) ──────────
DEFAULT_SAFETY_SLOTS = [
    ('epi_portes', 'EPI portés (casque, gants, chaussures, harnais si hauteur)'),
    ('consignation_electrique', 'Consignation électrique effectuée (VAT)'),
    ('zone_securisee', 'Zone de travail balisée et sécurisée'),
    ('echelle_stable', 'Échelle / échafaudage stable et vérifié'),
]


def seed_safety_slots(company):
    """Amorce les consignes de sécurité par défaut (idempotent, additif)."""
    if company is None or SafetyChecklistSlot.objects.filter(
            company=company).exists():
        return
    for i, (cle, libelle) in enumerate(DEFAULT_SAFETY_SLOTS):
        SafetyChecklistSlot.objects.get_or_create(
            company=company, cle=cle,
            defaults={'libelle': libelle, 'ordre': i, 'protege': True})


# CIQ624 — consignes C&I (site pro) : aucun chiffre, aucun article. Ajoutées
# UNE fois (clés manquantes) ; une consigne supprimée ou désactivée n'est
# jamais recréée tant qu'une autre consigne C&I existe.
CONSIGNES_CI = [
    ('ci_hauteur', 'Protections collectives ou harnais, et formation au '
                   'travail en hauteur', None),
    ('ci_levage', 'Levage (nacelle, grue) : périmètre balisé', None),
    ('ci_toiture_fragile', 'Toiture fragile (fibrociment, lanterneaux) : '
                           'cheminements protégés', None),
    ('ci_coactivite', "Plan de prévention et coactivité avec l'exploitant",
     None),
    ('ci_habilitation', 'Habilitation électrique du personnel (référentiel à '
                        'confirmer)', None),
    ('ci_consignation_exploitant', "Coupure et consignation coordonnées avec "
                                   "l'exploitant", None),
    ('ci_permis_feu', 'Permis de feu en cas de point chaud', None),
    ('ci_extincteur', 'Extincteur à portée', None),
    ('ci_consignation_poste_mt', 'Consignation au poste par une personne '
                                 'habilitée', 'mt'),
]


def ensure_consignes_ci(company):
    """CIQ624 — ajoute UNE fois les consignes C&I manquantes (idempotent,
    additif). Dès qu'une consigne C&I existe (active ou non), rien n'est
    recréé : une consigne supprimée ou désactivée par la société est
    respectée. Renvoie le nombre de consignes créées."""
    cles = [cle for cle, _l, _n in CONSIGNES_CI]
    if company is None or SafetyChecklistSlot.objects.filter(
            company=company, cle__in=cles).exists():
        return 0
    depart = SafetyChecklistSlot.objects.filter(company=company).count()
    for i, (cle, libelle, niveau) in enumerate(CONSIGNES_CI):
        SafetyChecklistSlot.objects.create(
            company=company, cle=cle, libelle=libelle, ordre=depart + i,
            niveau_tension=niveau, protege=False)
    return len(CONSIGNES_CI)


def ensure_safety_signoff(intervention):
    """F18 — garantit le sign-off de l'intervention et matérialise ses points
    depuis les consignes actives (création paresseuse, idempotente).

    CIQ624 — sur un chantier C&I, les consignes C&I sont ajoutées une fois ;
    une consigne ``mt`` n'est matérialisée que sur un chantier MT."""
    company = intervention.company
    seed_safety_slots(company)
    installation = getattr(intervention, 'installation', None)
    niveau = getattr(installation, 'niveau_tension', None)
    if (getattr(installation, 'type_installation', None)
            == Installation.TypeInstallation.INDUSTRIEL):
        ensure_consignes_ci(company)
    signoff, _ = SafetySignoff.objects.get_or_create(
        intervention=intervention, defaults={'company': company})
    if signoff.company_id is None and company is not None:
        signoff.company = company
        signoff.save(update_fields=['company'])
    existing = {it.cle for it in signoff.items.all()}
    slots = SafetyChecklistSlot.objects.filter(company=company, actif=True)
    for slot in slots:
        if slot.niveau_tension and slot.niveau_tension != niveau:
            continue
        if slot.cle not in existing:
            SafetyCheckItem.objects.create(
                company=company, signoff=signoff, cle=slot.cle,
                libelle=slot.libelle, ordre=slot.ordre)
    return signoff


# ── F14 — transcription d'un mémo vocal (interface swappable, no-op) ─────────
def transcribe_memo(memo):
    """F14 — pose la transcription du mémo via l'interface SWAPPABLE. No-op par
    défaut : étiquette « Non transcrit — service non configuré », `transcrit`
    reste False. L'audio reste la source de vérité. Renvoie le mémo."""
    audio_bytes = None  # le no-op n'a pas besoin de relire l'objet MinIO.
    texte, configure = swappable.transcribe(memo.company, audio_bytes)
    memo.transcript = texte
    memo.transcrit = bool(configure)
    memo.save(update_fields=['transcript', 'transcrit'])
    return memo


def preuve_checklist_retiree(meta):
    """ACSV18 — une photo d'étape de checklist retirée (``pieces_retirees``, ou
    pièce jointe détruite et sa méta en cascade) : l'étape à photo obligatoire
    restée cochée SANS photo est décochée (la garde ``raison_refus_cocher_etape``
    la redemandera) ; le retrait est noté au chatter. Rend vrai si décochée."""
    from . import activity
    from .models import ChantierChecklistItem
    item = (ChantierChecklistItem.objects.select_related('installation')
            .filter(pk=meta.checklist_item_id).first())
    if item is None:
        return False
    decoche = item.photo_obligatoire and item.fait and not item.photos.exists()
    if decoche:
        item.fait, item.fait_par, item.fait_le = False, None, None
        item.save(update_fields=['fait', 'fait_par', 'fait_le'])
    activity.log_note(item.installation, None, (
        f"Photo de l'étape « {item.libelle} » retirée"
        + (' — étape décochée (aucune photo restante).' if decoche else '.')))
    return decoche


#: ACSV16 — refus de décocher une consigne d'un sign-off signé (en ligne et hors-ligne).
MESSAGE_CONSIGNES_SIGNEES = 'Consignes signées : décochage refusé.'


def points_non_coches(signoff):
    """ACSV16 — libellés des points de consigne non cochés : invariant
    « consignes signées ⇒ tous les points cochés » (signature, démarrage)."""
    return [it.libelle for it in signoff.items.all() if not it.coche]
