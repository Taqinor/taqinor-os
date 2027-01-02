"""L5 Reporting (D7, D8, D9) — les chiffres du « regard du matin » et de « Mes
chiffres », et les LIGNES qui les composent.

UNE fonction par chiffre, qui rend un :class:`Chiffre` : ses lignes, leur nombre
et leur somme. La carte et la liste ouverte depuis la carte lisent le MÊME
objet : elles ne peuvent pas diverger.

Aucune définition n'est posée ici, chacune est lue chez son propriétaire :
encaissé (celle du tableau Quote-to-Cash), créances (balance âgée), CA facturé
(``metriques_ca.ca_facture_ht_periode``), signé (``devis_signes_de_la_fenetre``),
envoyé (``devis_envoyes_periode``), expiration (``ventes.utils.expiry``),
chantiers visibles (``installations.selectors.chantiers_visibles``).

Tout est borné à la société du compte et à la portée de son rôle
(``services.portee_du_role``). Aucun prix d'achat, aucune marge."""
import calendar
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from functools import cached_property

from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError

from core.dates import aujourd_hui_local

from .query_params import date_param, valeur_unique
from .services import (
    borner_portee, devis_signes_de_la_fenetre, portee_du_role, q_au_compte_de,
)

CENTIME = Decimal('0.01')
ZERO = Decimal('0')

# ── Périodes ────────────────────────────────────────────────────────────────

AVANT, AN, AUCUN = 'avant', 'an', 'aucun'
COMPARAISONS = (AVANT, AN, AUCUN)
#: Années lisibles : au-delà, reculer d'un an ou d'une durée sortirait du
#: calendrier (500).
ANNEE_MIN, ANNEE_MAX = 2000, 2100


class PeriodeInversee(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'La fin de la période est avant son début.'
    default_code = 'periode_inversee'


def _dernier_jour(annee, mois):
    return calendar.monthrange(annee, mois)[1]


def _mois_recule(jour, mois):
    """Le 1er du mois situé ``mois`` mois avant celui de ``jour``."""
    rang = jour.year * 12 + jour.month - 1 - mois
    return date(rang // 12, rang % 12 + 1, 1)


def _mois_entiers(du, au):
    return du.day == 1 and au.day == _dernier_jour(au.year, au.month)


def _an_dernier(du, au):
    """Mêmes dates un an plus tôt ; le 29 février devient le 28, et un mois
    entier reste entier (28/02/2025 → 29/02/2024)."""
    def recule(jour, fin_de_mois=False):
        dernier = _dernier_jour(jour.year - 1, jour.month)
        return date(jour.year - 1, jour.month,
                    dernier if fin_de_mois else min(jour.day, dernier))
    return recule(du), recule(au, _mois_entiers(du, au))


def periode_de_comparaison(du, au, mode, aujourdhui):
    """(début, fin) de la période comparée, ``None`` pour ``aucun``.

    Une période EN COURS (sa fin est après aujourd'hui) se compare sur ce qui
    est déjà écoulé : dix jours de janvier ne se mesurent pas à tout décembre.
    """
    if mode == AUCUN:
        return None
    if du <= aujourdhui < au:
        au = aujourdhui
    if mode == AN:
        return _an_dernier(du, au)
    if _mois_entiers(du, au):
        nb = (au.year - du.year) * 12 + au.month - du.month + 1
        return _mois_recule(du, nb), du - timedelta(days=1)
    if du.day == 1 and (du.year, du.month) == (au.year, au.month):
        debut = _mois_recule(du, 1)
        return debut, debut.replace(
            day=min(au.day, _dernier_jour(debut.year, debut.month)))
    return du - timedelta(days=(au - du).days + 1), du - timedelta(days=1)


def _jour_lu(request, nom):
    brut = date_param(request, nom)
    if brut is None:
        return None
    jour = date.fromisoformat(brut)
    if not ANNEE_MIN <= jour.year <= ANNEE_MAX:
        raise ValidationError(
            {nom: f'Année attendue entre {ANNEE_MIN} et {ANNEE_MAX}.'})
    return jour


def lire_periode(request, aujourdhui):
    """``du``/``au`` (défaut : du 1er du mois à aujourd'hui) et ``comparer`` →
    ``((du, au), comparaison ou None)``. Illisible → 400 nommé ; fin avant le
    début → 409."""
    du, au = _jour_lu(request, 'du'), _jour_lu(request, 'au')
    au = au or aujourdhui
    du = du or au.replace(day=1)
    mode = valeur_unique(request, 'comparer')
    if mode is None:
        mode = AVANT
    if mode not in COMPARAISONS:
        raise ValidationError(
            {'comparer': 'Valeur attendue : avant, an ou aucun.'})
    if au < du:
        raise PeriodeInversee()
    return (du, au), periode_de_comparaison(du, au, mode, aujourdhui)


# ── Lignes et chiffres ──────────────────────────────────────────────────────

@dataclass
class Ligne:
    id: int
    type: str
    reference: str
    client: str
    date: date
    montant: Decimal
    lien_id: int
    #: L'objet lu (jamais servi) : tranche, client, échéance.
    source: object = field(default=None, repr=False)


@dataclass
class Chiffre:
    cle: str
    base: str
    lignes: list
    montant: Decimal

    @property
    def nombre(self):
        return len(self.lignes)


def arrondis_repartis(montants):
    """Les montants au centime, dont la SOMME est exactement l'arrondi de la
    somme : chaque ligne porte la différence de deux cumuls arrondis. Un
    montant déjà au centime ressort inchangé."""
    cumul, rendu, sortie = ZERO, ZERO, []
    for montant in montants:
        cumul += montant
        arrondi = cumul.quantize(CENTIME, rounding=ROUND_HALF_UP)
        sortie.append(arrondi - rendu)
        rendu = arrondi
    return sortie


def chiffre_de(cle, base, lignes):
    """Le chiffre = la somme de ses lignes, au centime."""
    if base is None:
        return Chiffre(cle, None, lignes, None)
    for ligne, montant in zip(
            lignes, arrondis_repartis([li.montant for li in lignes])):
        ligne.montant = montant
    return Chiffre(cle, base, lignes, sum(
        (li.montant for li in lignes), ZERO).quantize(CENTIME))


def nom_client(client):
    if client is None:
        return ''
    return f"{client.nom} {client.prenom or ''}".strip()


def _jour_local(instant):
    from django.utils import timezone
    return timezone.localtime(instant).date() if instant else None


def _ligne_devis(devis, jour, cle_total):
    from apps.ventes.utils.options import option_totaux
    return Ligne(devis.pk, 'devis', devis.reference, nom_client(devis.client),
                 jour, Decimal(str(option_totaux(devis)[cle_total])), devis.pk,
                 devis)


def _ligne_facture(facture, jour, montant):
    return Ligne(facture.pk, 'facture', facture.reference,
                 nom_client(facture.client), jour, montant, facture.pk, facture)


# ── Ventes : devis ──────────────────────────────────────────────────────────

def chiffre_signes(devis):
    """Signé : HT de l'option acceptée, à la date d'acceptation."""
    return chiffre_de('devis_signes', 'HT', [
        _ligne_devis(d, d.date_acceptation, 'ht')
        for d in devis.select_related(
            'lead', 'lead__owner', 'created_by', 'company', 'client')])


def chiffre_envoyes(devis, cle='devis_envoyes'):
    """Envoyé : HT de l'option, à la date d'envoi."""
    return chiffre_de(cle, 'HT', [
        _ligne_devis(d, _jour_local(d.date_envoi), 'ht')
        for d in devis.select_related('client', 'created_by', 'company')])


def devis_signes_qs(company, du, au):
    return devis_signes_de_la_fenetre({'company': company}, du, au)


def devis_envoyes_qs(company, du, au):
    from apps.ventes.selectors import devis_envoyes_periode
    return devis_envoyes_periode(
        company, date_debut=du, date_fin=au, en_vigueur=True)


class Lecture:
    """Ce qu'UN compte lit : sa société, sa portée, et la balance âgée lue une
    seule fois (elle sert les cartes, les tranches et « Qui relancer ? »)."""

    def __init__(self, user, aujourdhui=None):
        self.user = user
        self.company = user.company
        self.aujourdhui = aujourdhui or aujourd_hui_local()

    @cached_property
    def visibles(self):
        return portee_du_role(self.user)

    @property
    def portee(self):
        if self.visibles is None:
            return 'societe'
        return 'equipe' if len(self.visibles) > 1 else 'soi'

    def _devis_du_compte(self, devis):
        """Les devis de la portée, attribués comme dans « Mes chiffres »
        (``q_au_compte_de``) : les deux pages disent le même chiffre."""
        devis = borner_portee(devis, self.user, 'devis')
        if self.visibles is None:
            return devis
        return devis.filter(q_au_compte_de(self.visibles))

    # — chiffres d'une période —

    def devis_signes(self, du, au):
        return chiffre_signes(
            self._devis_du_compte(devis_signes_qs(self.company, du, au)))

    def devis_envoyes(self, du, au):
        return chiffre_envoyes(
            self._devis_du_compte(devis_envoyes_qs(self.company, du, au)))

    def ca_facture(self, du, au):
        """Une ligne par facture (+) et par avoir (−) émis dans la période :
        les termes mêmes de ``metriques_ca.ca_facture_ht_periode``."""
        from django.db.models import prefetch_related_objects

        from .metriques_ca import STATUTS_CA, documents_ca
        documents = documents_ca(self.company, (du, au),
                                 {'statut__in': list(STATUTS_CA)}, self.user)
        prefetch_related_objects(
            [d.document for d in documents if d.type == 'facture'], 'client')
        return chiffre_de('ca_facture', 'HT', [Ligne(
            d.document.pk, d.type, d.document.reference,
            nom_client(d.document.client), d.document.date_emission, d.ht,
            d.document.facture_id if d.type == 'avoir' else d.document.pk,
            d.document) for d in documents])

    def encaisse(self, du, au):
        """Argent reçu, à la date du paiement : l'escompte accordé n'est jamais
        de l'argent reçu (décision du 02/01/2027, anciens paiements compris).
        Mêmes paiements que le tableau Quote-to-Cash (rejetés et saisies
        annulées exclus ; une avance sans facture n'a pas d'auteur : elle
        n'existe qu'en portée « tout »), qui, lui, ajoute encore l'escompte :
        un test tient cet écart et rien d'autre. ``ventes.selectors``
        n'exporte pas ``kpis_q2c_periode`` (L5F956)."""
        from apps.ventes.models import Paiement

        paiements = Paiement.objects.filter(
            company=self.company, date_paiement__gte=du, date_paiement__lte=au,
        ).exclude(statut__in=Paiement.STATUTS_NON_COMPTES).select_related(
            'client', 'facture', 'facture__client')
        if self.visibles is not None:
            paiements = paiements.filter(facture__created_by__in=self.visibles)
        lignes = [Ligne(
            p.pk, 'paiement',
            p.facture.reference if p.facture_id else (p.reference or ''),
            nom_client(p.client or (p.facture.client if p.facture_id else None)),
            p.date_paiement, p.montant,
            p.facture_id, p) for p in paiements.order_by('date_paiement', 'pk')]
        return chiffre_de('encaisse', 'TTC', lignes)

    # — soldes, lus aujourd'hui —

    def _devis_en_attente(self, **bornes):
        """Devis envoyés sans réponse, non expirés, filtrés en SQL par la
        jumelle de ``date_expiration`` ; un devis sans lead y figure."""
        from apps.ventes.selectors import (
            devis_avec_totaux, devis_envoyes_en_attente)
        from apps.ventes.utils.expiry import q_expiration
        devis = devis_envoyes_en_attente(self.company).filter(
            q_expiration(self.company, **bornes))
        return devis_avec_totaux(
            self._devis_du_compte(devis).select_related('client', 'company'))

    def pipeline(self):
        return chiffre_de('pipeline', 'TTC', [
            _ligne_devis(d, _jour_local(d.date_envoi), 'ttc')
            for d in self._devis_en_attente(apres=self.aujourdhui)])

    def devis_expirants(self, jours=7):
        from apps.ventes.utils.expiry import date_expiration
        lignes = [_ligne_devis(d, date_expiration(d), 'ttc')
                  for d in self._devis_en_attente(
                      apres=self.aujourdhui,
                      avant=self.aujourdhui + timedelta(days=jours))]
        lignes.sort(key=lambda li: (li.date, li.id))
        return chiffre_de('devis_expirants', 'TTC', lignes)

    @cached_property
    def _balance(self):
        """Les factures de la balance âgée, même source que son écran et son
        export : ``[(facture, jours de retard, reste dû)]``."""
        from apps.ventes.recouvrement import _facture_due_rows
        return [(f, f.jours_retard, f.montant_du)
                for f in _facture_due_rows(self.user)]

    def _creances(self, cle, retenue):
        return chiffre_de(cle, 'TTC', [
            _ligne_facture(f, f.echeance_exigible, du)
            for f, jours, du in self._balance if retenue(jours)])

    def a_encaisser(self):
        return self._creances('a_encaisser', lambda jours: True)

    def en_retard(self):
        return self._creances('en_retard', lambda jours: jours > 0)

    def tranches(self):
        """Le reste dû par ancienneté ; un retard compte dès le premier jour."""
        return [self._creances(cle, lambda j, a=mini, b=maxi: (
            j >= a and (b is None or j <= b))) for cle, mini, maxi in TRANCHES]

    def qui_relancer(self):
        """Les clients en retard : somme due et plus vieux retard, du plus gros
        montant au plus petit."""
        par_client = {}
        for f, jours, du in self._balance:
            if jours <= 0:
                continue
            entree = par_client.setdefault(
                f.client_id, {'client': f.client, 'jours': 0, 'montant': ZERO})
            entree['jours'] = max(entree['jours'], jours)
            entree['montant'] += du
        return sorted(par_client.values(), key=lambda e: (
            -e['montant'], -e['jours'], e['client'].pk))

    def chantiers_en_cours(self):
        """Ni annulés, ni réceptionnés, ni clôturés (statuts canoniques)."""
        from apps.installations.models import Installation
        from apps.installations.selectors import chantiers_visibles
        finis = (Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE)
        ouverts = [s for s in Installation.Statut.values
                   if Installation.canonical_statut(s) not in finis]
        return chiffre_de('chantiers_en_cours', None, [
            Ligne(c.pk, 'chantier', c.reference, nom_client(c.client),
                  c.date_pose_prevue, None, c.pk, c)
            for c in chantiers_visibles(self.user).filter(
                annule=False, statut__in=ouverts)
            .select_related('client').order_by('-pk')])


TRANCHES = (('non_echu', 0, 0), ('1_30', 1, 30), ('31_60', 31, 60),
            ('61_90', 61, 90), ('90_plus', 91, None))

#: Détail borné : au-delà, ``coupe`` dit le nombre total (jamais muet).
LIGNES_MAX = 1000


def texte(montant):
    """Montant en texte décimal au centime ; ``None`` reste ``None``."""
    return None if montant is None else str(montant.quantize(CENTIME))


def jour_iso(jour):
    return jour.isoformat() if jour else None


def periode_json(periode):
    return None if periode is None else {
        'du': periode[0].isoformat(), 'au': periode[1].isoformat()}


def resume(chiffre):
    return {'nombre': chiffre.nombre, 'montant': texte(chiffre.montant)}


def detail_json(chiffre, cle=None):
    """Le corps de ``…/detail/`` : les lignes du chiffre, récentes d'abord."""
    lignes = sorted(chiffre.lignes, key=lambda li: (li.date or date.min, li.id),
                    reverse=True)
    return {
        'chiffre': cle or chiffre.cle, 'base': chiffre.base, **resume(chiffre),
        'coupe': chiffre.nombre if chiffre.nombre > LIGNES_MAX else None,
        'lignes': [{
            'id': li.id, 'type': li.type, 'reference': li.reference,
            'client': li.client, 'date': jour_iso(li.date),
            'montant': texte(li.montant), 'lien_id': li.lien_id,
        } for li in lignes[:LIGNES_MAX]],
    }
