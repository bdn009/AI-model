from django.db import models
import uuid


class Conversation(models.Model):
    """Stores conversation sessions"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255, default="New Chat")
    system_prompt = models.TextField(blank=True, default="You are a helpful AI coding assistant. Provide clear, accurate code examples and explanations.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-updated_at']
    
    def __str__(self):
        return self.title


class Message(models.Model):
    """Stores individual messages in a conversation"""
    ROLE_CHOICES = [
        ('user', 'User'),
        ('assistant', 'Assistant'),
        ('system', 'System'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    role = models.CharField(max_length=10, choices=ROLE_CHOICES)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    
    # Optional: Store search results if web search was used
    search_results = models.JSONField(null=True, blank=True)
    
    class Meta:
        ordering = ['created_at']
    
    def __str__(self):
        return f"{self.role}: {self.content[:50]}..."


class TrainingExample(models.Model):
    """Store custom training examples for few-shot learning"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_input = models.TextField(help_text="Example user question/prompt")
    assistant_response = models.TextField(help_text="Desired AI response")
    category = models.CharField(max_length=100, blank=True, default="general")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.category}: {self.user_input[:50]}..."


class Settings(models.Model):
    """Global settings for the AI assistant"""
    model_name = models.CharField(max_length=100, default="deepseek-coder:6.7b")
    temperature = models.FloatField(default=0.7)
    max_tokens = models.IntegerField(default=2048)
    web_search_enabled = models.BooleanField(default=False)
    custom_system_prompt = models.TextField(blank=True)
    
    class Meta:
        verbose_name_plural = "Settings"
    
    @classmethod
    def get_settings(cls):
        settings, _ = cls.objects.get_or_create(pk=1)
        return settings
