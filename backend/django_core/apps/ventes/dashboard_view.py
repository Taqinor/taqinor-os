"""FG45 — Tableau de bord Quote-to-Cash (ventes).

Agrégation LECTURE SEULE, scopée société, sans aucune écriture. Renvoie :
  - Taux de conversion devis (envoyé → accepté → facturé → encaissé)
  - Cycle quote-to-cash moyen (jours entre création devis et paiement)
  - DSO (Days Sales Outstanding) — encours / CA facturé × 30
  - Encaissé vs facturé (mois en cours ou période paramétrée)
  - Pipeline par commercial (décompte + valeur totale des devis actifs)
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from . import openapi_shapes as SH
from .openapi_params import MOIS_OU_VIDE, qdate_ou_vide
from decimal import Decimal

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .gardes_lecture import LectureFactures


def _periode_invalide(params):
    """ENF11 — ``{champ: message}`` si ``start``/``end``/``month`` sont mal
    formés, sinon ``None``."""
    import re
    from datetime import date
    for champ in ('start', 'end'):
        brut = params.get(champ)
        if brut:
            try:
                if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', brut):
                    raise ValueError(brut)
                date.fromisoformat(brut)
            except ValueError:
                return {champ: 'Date invalide (attendu AAAA-MM-JJ).'}
    mois = params.get('month')
    if mois and not re.fullmatch(r'(?!0000)\d{4}-(0[1-9]|1[0-2])', mois):
        return {'month': 'Mois invalide (attendu AAAA-MM).'}
    return None


def _period_filter(request):
    """Renvoie un filtre Django (date__range) selon ?start=&end= ou ?month=."""
    params = request.query_params
    start = params.get('start')
    end = params.get('end')
    month = params.get('month')

    if start and end:
        return Q(date_creation__date__range=[start, end])
    if month:
        from datetime import date
        try:
            y, m = int(month[:4]), int(month[5:7])
            import calendar
            last_day = calendar.monthrange(y, m)[1]
            s = date(y, m, 1).isoformat()
            e = date(y, m, last_day).isoformat()
            return Q(date_creation__date__range=[s, e])
        except (ValueError, IndexError):
            pass
    # Défaut : 12 derniers mois.
    from datetime import timedelta
    end_d = timezone.now().date()
    start_d = end_d - timedelta(days=365)
    return Q(date_creation__date__range=[start_d.isoformat(), end_d.isoformat()])


def _period_bounds(request):
    """(début, fin) en dates de la MÊME période que ``_period_filter``."""
    import calendar
    from datetime import date, timedelta
    params = request.query_params
    start, end, month = params.get('start'), params.get('end'), params.get('month')
    try:
        if start and end:
            return date.fromisoformat(start), date.fromisoformat(end)
        if month:
            y, m = int(month[:4]), int(month[5:7])
            return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])
    except (ValueError, IndexError):
        pass
    end_d = timezone.now().date()
    return end_d - timedelta(days=365), end_d


def _ttc_affiche(devis):
    """QJR203 — LE TTC de ce devis, par la chaîne canonique. Rien d'autre.

    C'est la MÊME porte que `Devis.total_ttc` et que le `total_affiche` de la
    liste : `domain.argent.totaux(Vue.AFFICHAGE)` applique la remise globale,
    exclut les lignes qui ne comptent pas dans les totaux
    (`ligne_compte_dans_totaux`), suit l'option EFFECTIVE d'un devis à deux
    options (D9 — jamais la somme des deux paniers) et rend la TVA par taux
    réel, jamais 20 % en dur. Le tableau de bord ne recompose donc plus sa
    propre arithmétique : la couche reporting PORTE la chaîne monétaire.
    """
    from .domain.argent import Vue, totaux
    return totaux(devis, vue=Vue.AFFICHAGE).ttc_affiche


def _cle_commercial(devis):
    """(id, username, prénom, nom) du créateur — la clé de regroupement.

    Reprend MOT POUR MOT le repli de la version groupée qu'elle remplace : un
    devis sans créateur se regroupe sous « ? ». ALEC23 — l'id sert à nuller
    les lignes hors de la portée du demandeur.
    """
    auteur = devis.created_by
    if auteur is None:
        return (None, '?', '', '')
    return (auteur.pk, auteur.username or '?',
            (auteur.first_name or '').strip(),
            (auteur.last_name or '').strip())


def _portee_devis(user, company):
    """ALEC23 (D-ALEC-2 = portee_du_role) — (devis visibles, ids visibles) par
    la règle survivante de ``DevisViewSet.get_queryset`` : auteur dans la
    portée OU lead dont ``user`` est le responsable. ``None`` = portée « all »."""
    from core.scoping import visible_user_ids
    from .models import Devis
    devis = Devis.objects.filter(company=company)
    visibles = visible_user_ids(user)
    if visibles is not None:
        from apps.crm.selectors import lead_ids_du_responsable
        devis = devis.filter(Q(created_by__in=visibles)
                             | Q(lead_id__in=lead_ids_du_responsable(user)))
    return devis, visibles


@extend_schema(
    parameters=[
        qdate_ou_vide('start'), qdate_ou_vide('end'),
        OpenApiParameter('month', OpenApiTypes.STR, required=False,
                         description='YYYY-MM', pattern=MOIS_OU_VIDE),
        OpenApiParameter('mine', OpenApiTypes.STR, required=False,
                         description='1 = devis du demandeur (created_by)')],
    responses={200: SH.DashboardQuoteToCashResponse})
@api_view(['GET'])
@permission_classes([LectureFactures])  # AARG67
def dashboard_quote_to_cash(request):
    """GET /ventes/dashboard/

    Tableau de bord Quote-to-Cash scopé société. Tous les montants en MAD TTC.

    Paramètres optionnels :
      - ?month=YYYY-MM     : filtre sur un mois
      - ?start=&end=       : filtre sur une plage de dates (ISO AAAA-MM-JJ)
      (défaut : 12 derniers mois)

    Réponse :
    {
      "devis": {
        "total":    int,  # tous statuts
        "envoyes":  int,
        "acceptes": int,
        "refuses":  int,
        "expires":  int,
        "taux_acceptation_pct": float | null,  # + envoyes_periode / acceptes_periode (AANA59)
        "valeur_pipeline": str,   # TTC des devis envoyés encore ouverts
      },
      "factures": {
        "total":       int,
        "emises":      int,
        "payees":      int,
        "en_retard":   int,
        "annulees":    int,
        "montant_facture": str,   # TTC total des factures émises/payées
        "montant_encaisse": str,  # Total des paiements de la période
      },
      "conversion": {
        "devis_envoye_vers_accepte_pct": float | null,
        "devis_accepte_vers_facture_pct": float | null,
        "devis_envoye_vers_facture_pct":  float | null,
      },
      "dso_jours": float | null,   # Days Sales Outstanding
      "cycle_moyen_jours": float | null,   # création devis → dernier paiement
      "par_commercial": [
        {
          "commercial": str,
          "devis_actifs": int,
          "valeur_pipeline": str,
        }
      ]
    }
    """
    from .models import Devis, Facture
    from .selectors import (
        devis_en_jeu, devis_envoyes_periode, devis_signes_en_vigueur,
        taux_acceptation_periode)
    # ENF11 — une période mal formée répond 400 (elle finissait en 500 :
    # ``date_creation__date__range=['abc', …]``).
    invalide = _periode_invalide(request.query_params)
    if invalide:
        return Response(invalide, status=400)
    company = request.user.company
    periode = _period_filter(request)
    # ALEC23 — totaux bornés à la portée du rôle (``None`` = toute la société).
    devis_base, visibles = _portee_devis(request.user, company)

    # ── Devis ────────────────────────────────────────────────────────────────
    # ADEV9 — une installation révisée compte UNE fois (version courante).
    devis_qs = devis_en_jeu(devis_base).filter(periode)
    agg_devis = devis_qs.aggregate(
        total=Count('id'),
        envoyes=Count('id', filter=Q(statut='envoye')),
        refuses=Count('id', filter=Q(statut='refuse')),
        expires=Count('id', filter=Q(statut='expire')),
    )

    # ADEV116 — « Réviser » une vente acceptée ne la retire pas des acceptés.
    signes = devis_signes_en_vigueur(company).filter(
        periode, pk__in=devis_base.values('pk'))

    # ── Pipeline : UN SEUL LOT, LA CHAÎNE CANONIQUE (QJR203 / décision DV2) ──
    #
    # CE QUI ÉTAIT FAUX. Les deux montants « valeur pipeline » (global et par
    # commercial) étaient une somme SQL de lignes
    # (`quantite × prix_unitaire × (1 − remise/100)`) suivie d'une TVA 20 %
    # CODÉE EN DUR. Cette expression :
    #   * ignorait `Devis.remise_globale` (le devis remisé était sur-évalué) ;
    #   * ignorait `ligne_compte_dans_totaux` (lignes optionnelles non
    #     activées, sections et notes comptées quand même) ;
    #   * additionnait LES DEUX OPTIONS d'un devis à deux options — un montant
    #     qui n'existe dans aucun document et que le client ne paiera jamais ;
    #   * appliquait 20 % à un devis à 10 % (ou à taux mixtes).
    # Et `par_commercial` n'appliquait même pas `periode` : le sélecteur de
    # période changeait les compteurs, jamais les montants.
    #
    # CE QUI EST FAIT. Les devis du pipeline sont lus en UN LOT BORNÉ (une
    # requête + le prefetch de leurs lignes), et chaque TTC passe par
    # `domain.argent.totaux(Vue.AFFICHAGE)` — LA chaîne canonique, la même que
    # `Devis.total_ttc` et que le `total_affiche` de la liste : remise globale,
    # `ligne_compte_dans_totaux` et option effective (D9) honorés. Le tableau
    # de bord affiche donc, au centime, ce que la liste affiche.
    #
    # LE N+1 QUE SCA40 PROTÈGE RESTE FERMÉ : il n'y a plus UNE REQUÊTE PAR
    # COMMERCIAL (le défaut d'origine) ni une agrégation par devis — un lot,
    # puis de l'arithmétique Python. Un devis à DEUX options paie le même
    # prédicat partagé (`deux_options_declarees`) que la liste paie déjà pour
    # la même ligne ; un devis mono-option, l'écrasante majorité, ne paie rien
    # de plus (ses lignes viennent du prefetch).
    devis_pipeline = list(
        devis_en_jeu(Devis.objects.filter(company=company, statut='envoye'))
        .filter(periode)
        .select_related('created_by')
        # QJR302 — ``lignes__produit`` et non ``lignes`` : la chaîne canonique
        # a besoin du NOM DU PRODUIT dès qu'un devis a deux options (le
        # prédicat ``deux_options_declarees`` puis le filtre d'option le
        # lisent). Avec le seul ``lignes``, ces deux étapes rechaînaient un
        # ``select_related('produit')`` — un queryset NEUF, qui ignore le cache
        # du prefetch — donc jusqu'à 2 requêtes de plus PAR devis à deux
        # options : le N+1 que SCA40 croyait fermé. Une jointure de plus, une
        # seule fois, contre N requêtes.
        .prefetch_related('lignes__produit')
    )
    valeur_pipeline = Decimal('0')
    pipeline_par_commercial = {}
    vus = None if visibles is None else set(
        devis_base.filter(statut='envoye').values_list('pk', flat=True))
    for devis_ouvert in devis_pipeline:
        ttc = _ttc_affiche(devis_ouvert)
        valeur_pipeline += ttc if vus is None or devis_ouvert.pk in vus else 0
        cle = _cle_commercial(devis_ouvert)
        ligne_comm = pipeline_par_commercial.setdefault(
            cle, {'devis_actifs': 0, 'valeur': Decimal('0')})
        ligne_comm['devis_actifs'] += 1
        ligne_comm['valeur'] += ttc

    # ── Factures ─────────────────────────────────────────────────────────────
    # On filtre sur date_emission et date_creation (les deux peuvent exister).
    factures_qs = Facture.objects.filter(company=company)
    if visibles is not None:  # ALEC23 — factures du créateur dans la portée
        factures_qs = factures_qs.filter(created_by__in=visibles)
    agg_fac = factures_qs.aggregate(
        total=Count('id'),
        emises=Count('id', filter=Q(statut='emise')),
        payees=Count('id', filter=Q(statut='payee')),
        en_retard=Count('id', filter=Q(statut='en_retard')),
        annulees=Count('id', filter=Q(statut='annulee')),
    )

    # AFAC53 — Facturé / Encaissé / DSO sur les définitions du modèle et de la
    # période (sélecteur unique, parité avec l'écran Factures).
    from .selectors_facturation import kpis_q2c_periode
    debut_p, fin_p = _period_bounds(request)
    kpi_fac = kpis_q2c_periode(company, debut_p, fin_p, createurs=visibles)
    montant_facture = kpi_fac['facture']
    montant_encaisse = kpi_fac['encaisse']

    # ── Taux de conversion ───────────────────────────────────────────────────
    n_envoyes = agg_devis['envoyes']
    n_acceptes = signes.count()
    # Devis acceptés avec au moins une facture.
    devis_avec_facture = signes.filter(factures__isnull=False).distinct().count()

    def _pct(num, den):
        if den and den > 0:
            return round(num / den * 100, 1)
        return None

    # ADEV10 (C-ADEV-058) — LA BASE DES TAUX : les devis ENVOYÉS DANS LA
    # PÉRIODE (``date_envoi`` dans la période, versions en jeu), et parmi eux
    # ceux acceptés / facturés. Avant, le dénominateur était ``envoyes`` — le
    # STOCK d'envoyés encore ouverts (un accepté n'y est plus) : 4 acceptés
    # pour 1 envoyé ouvert donnaient 400 %. Numérateur ⊂ dénominateur ⇒ le
    # taux reste entre 0 et 100 %. ``envoyes`` (stock ouvert) reste servi.
    mine = request.query_params.get('mine') in ('1', 'true')  # AANA59 — devis du demandeur
    commercial_id = request.user.id if mine else visibles  # ALEC55 — sinon la portée du rôle
    taux = taux_acceptation_periode(company, debut_p, fin_p, commercial_id)
    n_envoyes_periode, n_acceptes_periode = taux['envoyes'], taux['acceptes']
    factures_periode = (
        devis_envoyes_periode(company, date_debut=debut_p, date_fin=fin_p,
                              commercial_id=commercial_id)
        .filter(statut='accepte', factures__isnull=False).distinct().count())

    # ── DSO ──────────────────────────────────────────────────────────────────
    # DSO = encours (Σ montant_du) / facturé × jours de la période (AFAC53).
    dso = kpi_fac['dso_jours']

    # ── Cycle moyen quote-to-cash ─────────────────────────────────────────────
    # Jours entre creation du devis et date du dernier paiement.
    # Calcul approximatif côté Python (pas de DeltaField SQL).
    cycle_list = []
    accepted_with_pmt = (
        signes.prefetch_related('factures__paiements')
        .select_related('created_by')
    )[:200]  # cap pour éviter un scan complet
    for d in accepted_with_pmt:
        pmt_dates = [
            p.date_paiement
            for f in d.factures.all()
            for p in f.paiements.all()
        ]
        if pmt_dates:
            delta = (max(pmt_dates) - d.date_creation.date()).days
            if delta >= 0:
                cycle_list.append(delta)
    cycle_moyen = round(sum(cycle_list) / len(cycle_list), 1) if cycle_list else None

    # ── Par commercial ────────────────────────────────────────────────────────
    # SCA40 — le défaut d'origine était un `aggregate()` LigneDevis PAR
    # COMMERCIAL dans une boucle Python (N+1 non borné, croissait avec
    # l'équipe). Il reste fermé : ce bloc ne fait plus AUCUNE requête — il
    # relit le lot déjà chargé plus haut. `devis_actifs` compte les DEVIS (un
    # devis sans ligne compte pour 1, valeur nulle), exactement comme le
    # `Count('id', distinct=True)` qu'il remplace.
    #
    # QJR203 / DV2 — deux corrections de FOND par rapport à la version
    # groupée : le montant est celui de la chaîne canonique (plus une somme de
    # lignes × 1,20), et `periode` s'applique enfin ici aussi — ce bloc lisait
    # `Devis.objects.filter(company=..., statut='envoye')` SANS période, si
    # bien que le sélecteur de période bougeait les compteurs mais pas les
    # montants.
    # ALEC23 — un collègue hors portée reste nommé, sans ses montants.
    par_commercial = []
    for (uid, uname, fname, lname), agg in pipeline_par_commercial.items():
        hors = visibles is not None and uid not in visibles
        par_commercial.append({
            'commercial': f'{fname} {lname}'.strip() or uname,
            'devis_actifs': None if hors else agg['devis_actifs'],
            'valeur_pipeline': None if hors else str(round(float(agg['valeur']), 2)),
        })
    par_commercial.sort(key=lambda ligne: ligne['commercial'])

    return Response({
        'devis': {
            'total': agg_devis['total'],
            'envoyes': n_envoyes,
            'acceptes': n_acceptes,
            'refuses': agg_devis['refuses'],
            'expires': agg_devis['expires'],
            'taux_acceptation_pct': taux['taux_pct'],
            'envoyes_periode': n_envoyes_periode,
            'acceptes_periode': n_acceptes_periode,
            'valeur_pipeline': str(round(float(valeur_pipeline), 2)),
        },
        'factures': {
            'total': agg_fac['total'],
            'emises': agg_fac['emises'],
            'payees': agg_fac['payees'],
            'en_retard': agg_fac['en_retard'],
            'annulees': agg_fac['annulees'],
            'montant_facture': str(round(montant_facture, 2)),
            'montant_encaisse': str(round(montant_encaisse, 2)),
        },
        'conversion': {
            'devis_envoye_vers_accepte_pct': taux['taux_pct'],
            'devis_accepte_vers_facture_pct': _pct(devis_avec_facture, n_acceptes),
            'devis_envoye_vers_facture_pct': _pct(
                factures_periode, n_envoyes_periode),
        },
        'dso_jours': dso,
        'cycle_moyen_jours': cycle_moyen,
        'par_commercial': par_commercial,
    })
