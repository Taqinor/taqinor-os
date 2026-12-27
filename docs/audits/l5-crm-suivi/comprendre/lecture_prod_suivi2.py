# LECTURE SEULE de la production, zoom du round 2. Requetes ORM directes, transaction READ ONLY, agregats seulement.
import collections, datetime, statistics
from zoneinfo import ZoneInfo
from django.apps import apps
from django.db import connection, transaction
from apps.crm.models import Lead, LeadActivity
from apps.crm.models_cadence import RelanceEtape
TZ = ZoneInfo('Africa/Casablanca'); C = collections.Counter
def med(v): return round(statistics.median(v), 1) if v else '--'
def lire():
    now = datetime.datetime.now(TZ); cid = 1
    E = RelanceEtape.objects.filter(company_id=cid); L = Lead.objects.filter(company_id=cid)
    # A. Les fiches ouvertes sans prochaine etape : d'ou viennent-elles ?
    actifs = list(L.filter(is_archived=False, perdu=False).exclude(stage__in=['SIGNED', 'COLD']).values_list('id', 'owner_id', 'stage', 'date_creation', 'source', 'ne_plus_contacter', 'external_system', 'relance_date'))
    avec = set(E.filter(statut='a_faire').values_list('lead_id', flat=True))
    sans = [a for a in actifs if a[0] not in avec]; ids = [a[0] for a in sans]
    print('=== A. ouvertes sans etape :', len(sans), '| source', dict(C(a[4] for a in sans)), '| systeme externe', dict(C(a[6] or 'aucun' for a in sans)),
          '| ne plus contacter', sum(1 for a in sans if a[5]), '| avec relance_date sur la fiche', sum(1 for a in sans if a[7]),
          '| sans responsable', sum(1 for a in sans if not a[1]))
    print('annee de creation :', dict(sorted(C(a[3].year * 100 + a[3].month for a in sans).items())))
    der = {}
    for (lid, cad, st, tl, dd, cle) in E.filter(lead_id__in=ids).order_by('due_date', 'id').values_list('lead_id', 'cadence', 'statut', 'traite_le', 'due_date', 'cle'):
        der[lid] = (cad, st, dd, cle)
    print('jamais eu d etape :', sum(1 for i in ids if i not in der), '| derniere etape connue (cadence, statut) :', C((v[0], v[1]) for v in der.values()).most_common(12))
    print('jours depuis la derniere etape : mediane', med([(now.date() - v[2]).days for v in der.values()]))
    act = {}
    for (lid, ts) in LeadActivity.objects.filter(lead_id__in=ids, kind__in=['appel', 'whatsapp', 'email', 'note']).order_by('created_at').values_list('lead_id', 'created_at'):
        act[lid] = ts
    ages = [(now - act[i]).days for i in ids if i in act]
    print('sans aucun geste humain :', sum(1 for i in ids if i not in act), '| jours depuis le dernier geste : mediane', med(ages),
          '| moins de 30 j :', sum(1 for x in ages if x < 30), '| 30-90 :', sum(1 for x in ages if 30 <= x < 90), '| plus de 90 :', sum(1 for x in ages if x >= 90))
    rec = [a for a in sans if (now - a[3]).days <= 90]
    print('dont fiches de moins de 90 jours :', len(rec), '| par stade', dict(C(a[2] for a in rec)), '| derniere etape', C((der[a[0]][0], der[a[0]][1]) if a[0] in der else 'aucune' for a in rec).most_common(8))
    # B. Les signes : rang de la tentative ou le client a ete joint, nombre de gestes
    JOINT = {'joint', 'rappel', 'refuse', 'interesse', 'visite_acceptee'}
    for lid in L.filter(stage='SIGNED').values_list('id', flat=True):
        s = list(LeadActivity.objects.filter(lead_id=lid, kind='appel', user__isnull=False).order_by('created_at').values_list('outcome', 'created_at'))
        k = next((i + 1 for i, (oc, _) in enumerate(s) if oc in JOINT), None)
        n = E.filter(lead_id=lid, statut='fait').count()
        print('signe : appels', len(s), '| joint au rang', k, '| heure du 1er joint', s[k - 1][1].astimezone(TZ).hour if k else '--', '| etapes faites', n)
    # C. Equipes commerciales et objectifs declares
    for nom in ('EquipeCommerciale', 'ObjectifCommercial', 'PeriodeAbsence', 'ExperienceCadence'):
        try:
            M = apps.get_model('crm', nom); print('C.', nom, ':', M.objects.filter(company_id=cid).count())
        except Exception as e:
            print('C.', nom, ': ?', type(e).__name__)
    # D. Le meme jour : combien de comptes distincts ont traite des etapes, par semaine
    sem = collections.defaultdict(set)
    for (u, t) in E.filter(statut='fait', traite_le__gte=now - datetime.timedelta(days=90)).values_list('traite_par_id', 'traite_le'):
        sem[t.astimezone(TZ).isocalendar()[1]].add(u)
    print('D. comptes actifs par semaine :', {k: len(v) for k, v in sorted(sem.items())})
    # E. Notes : part des etapes faites avec une note, longueur
    notes = list(E.filter(statut='fait', traite_le__gte=now - datetime.timedelta(days=90)).values_list('note', 'canal'))
    print('E. etapes faites avec note :', sum(1 for n, _ in notes if n.strip()), 'sur', len(notes), '| longueur mediane', med([len(n) for n, _ in notes if n.strip()]),
          '| appels avec note', sum(1 for n, c in notes if n.strip() and c == 'appel'), 'sur', sum(1 for _, c in notes if c == 'appel'))
    print('=== fin (lecture seule)')
with transaction.atomic():
    with connection.cursor() as cur:
        cur.execute('SET TRANSACTION READ ONLY')
    lire()
