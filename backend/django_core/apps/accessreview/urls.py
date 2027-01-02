from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AccessReviewCampaignViewSet, ConstatsRevusView, SodRuleViewSet)

router = DefaultRouter()
router.register(r'campaigns', AccessReviewCampaignViewSet,
                basename='accessreview-campaign')
router.register(r'sod-rules', SodRuleViewSet, basename='accessreview-sod')

urlpatterns = [
    path('constats/', ConstatsRevusView.as_view(), name='accessreview-constats'),
    path('', include(router.urls)),
]
