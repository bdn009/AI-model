"""
Ollama service for interacting with local LLM.
"""
import ollama
from django.conf import settings
from typing import Iterator, Optional
import logging

logger = logging.getLogger(__name__)


class OllamaService:
    """Service for interacting with Ollama local LLM"""
    
    def __init__(self, model_name: Optional[str] = None):
        self.model = model_name or getattr(settings, 'OLLAMA_MODEL', 'qwen2.5-coder:7b')
        self.host = getattr(settings, 'OLLAMA_HOST', 'http://localhost:11434')
        self.client = ollama.Client(host=self.host)
    
    def chat(self, messages: list[dict], temperature: float = 0.7, stream: bool = True):
        try:
            if stream:
                response_stream = self.client.chat(
                    model=self.model,
                    messages=messages,
                    stream=True,
                    options={'temperature': temperature}
                )
                for chunk in response_stream:
                    if 'message' in chunk and 'content' in chunk['message']:
                        yield chunk['message']['content']
            else:
                response = self.client.chat(
                    model=self.model,
                    messages=messages,
                    stream=False,
                    options={'temperature': temperature}
                )
                return response['message']['content']
        except Exception as e:
            logger.error(f"Ollama error: {e}")
            raise OllamaError(str(e))
    
    def list_models(self) -> list[dict]:
        try:
            response = self.client.list()
            return response.get('models', [])
        except Exception as e:
            logger.error(f"Error listing models: {e}")
            return []
    
    def check_health(self) -> bool:
        try:
            self.client.list()
            return True
        except Exception:
            return False


class OllamaError(Exception):
    pass
