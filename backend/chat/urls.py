from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'conversations', views.ConversationViewSet)
router.register(r'training', views.TrainingExampleViewSet)

urlpatterns = [
    path('', include(router.urls)),
    
    # Chat endpoints
    path('chat/', views.ChatView.as_view(), name='chat'),
    path('agent/', views.AgentChatView.as_view(), name='agent-chat'),
    
    # File system endpoints
    path('files/', views.FileListView.as_view(), name='file-list'),
    path('files/tree/', views.FileTreeView.as_view(), name='file-tree'),
    path('files/content/', views.FileContentView.as_view(), name='file-content'),
    path('files/operations/', views.FileOperationsView.as_view(), name='file-operations'),
    path('files/search/', views.FileSearchView.as_view(), name='file-search'),
    
    # Terminal endpoints
    path('terminal/run/', views.TerminalRunView.as_view(), name='terminal-run'),
    path('terminal/status/', views.TerminalStatusView.as_view(), name='terminal-status'),
    
    # Settings endpoints
    path('settings/', views.get_settings, name='get-settings'),
    path('settings/update/', views.update_settings, name='update-settings'),
    path('workspace/', views.workspace_info, name='workspace-info'),
    
    # Health & models
    path('models/', views.list_models, name='list-models'),
    path('health/', views.health_check, name='health-check'),
]

