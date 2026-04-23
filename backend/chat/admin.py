from django.contrib import admin
from .models import Conversation, Message, TrainingExample, Settings


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ['title', 'created_at', 'updated_at']
    search_fields = ['title']


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ['conversation', 'role', 'created_at']
    list_filter = ['role']


@admin.register(TrainingExample)
class TrainingExampleAdmin(admin.ModelAdmin):
    list_display = ['category', 'user_input', 'is_active', 'created_at']
    list_filter = ['category', 'is_active']


@admin.register(Settings)
class SettingsAdmin(admin.ModelAdmin):
    list_display = ['model_name', 'temperature', 'web_search_enabled']
