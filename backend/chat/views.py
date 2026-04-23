from rest_framework import viewsets, status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.views import APIView
from django.http import StreamingHttpResponse
import json

from .models import Conversation, Message, TrainingExample, Settings
from .serializers import (
    ConversationSerializer, ConversationListSerializer,
    MessageSerializer, TrainingExampleSerializer,
    SettingsSerializer, ChatRequestSerializer,
)
from .services.ollama_service import OllamaService, OllamaError
from .services.search_service import SearchService
from .services.file_service import FileService, FileSystemError
from .services.terminal_service import TerminalService, TerminalError
from .services.agent_service import AgentService


class ConversationViewSet(viewsets.ModelViewSet):
    queryset = Conversation.objects.all()
    
    def get_serializer_class(self):
        if self.action == 'list':
            return ConversationListSerializer
        return ConversationSerializer


class TrainingExampleViewSet(viewsets.ModelViewSet):
    queryset = TrainingExample.objects.all()
    serializer_class = TrainingExampleSerializer


class ChatView(APIView):
    def post(self, request):
        serializer = ChatRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        data = serializer.validated_data
        user_message = data['message']
        conversation_id = data.get('conversation_id')
        use_search = data.get('use_search', False)
        
        if conversation_id:
            try:
                conversation = Conversation.objects.get(id=conversation_id)
            except Conversation.DoesNotExist:
                return Response({'error': 'Not found'}, status=404)
        else:
            title = user_message[:50] + "..." if len(user_message) > 50 else user_message
            conversation = Conversation.objects.create(title=title)
        
        search_results = None
        search_context = ""
        if use_search:
            search_service = SearchService()
            search_results = search_service.search(user_message)
            search_context = search_service.format_results_for_llm(search_results)
        
        Message.objects.create(
            conversation=conversation,
            role='user',
            content=user_message,
            search_results=search_results
        )
        
        messages = self._build_messages(conversation, search_context)
        app_settings = Settings.get_settings()
        
        def generate():
            ollama = OllamaService(model_name=app_settings.model_name)
            full_response = ""
            
            try:
                for chunk in ollama.chat(messages=messages, temperature=app_settings.temperature, stream=True):
                    full_response += chunk
                    yield f"data: {json.dumps({'content': chunk})}\n\n"
                
                Message.objects.create(conversation=conversation, role='assistant', content=full_response)
                conversation.save()
                yield f"data: {json.dumps({'done': True, 'conversation_id': str(conversation.id)})}\n\n"
            except OllamaError as e:
                yield f"data: {json.dumps({'error': str(e)})}\n\n"
        
        response = StreamingHttpResponse(generate(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        return response
    
    def _build_messages(self, conversation, search_context=""):
        messages = []
        app_settings = Settings.get_settings()
        system_prompt = app_settings.custom_system_prompt or conversation.system_prompt
        
        training = TrainingExample.objects.filter(is_active=True)[:5]
        if training.exists():
            examples = "\n\nExamples:\n"
            for ex in training:
                examples += f"\nUser: {ex.user_input}\nAssistant: {ex.assistant_response}\n"
            system_prompt += examples
        
        messages.append({'role': 'system', 'content': system_prompt})
        
        for msg in conversation.messages.all()[:20]:
            messages.append({'role': msg.role, 'content': msg.content})
        
        if search_context:
            messages.append({'role': 'system', 'content': f"Search results: {search_context}"})
        
        return messages


# ============== Agent Chat View ==============

class AgentChatView(APIView):
    """Chat view with AI agent capabilities (tool calling)."""
    
    def post(self, request):
        message = request.data.get('message', '')
        conversation_id = request.data.get('conversation_id')
        
        if not message:
            return Response({'error': 'Message is required'}, status=400)
        
        # Get or create conversation
        if conversation_id:
            try:
                conversation = Conversation.objects.get(id=conversation_id)
            except Conversation.DoesNotExist:
                return Response({'error': 'Not found'}, status=404)
        else:
            title = message[:50] + "..." if len(message) > 50 else message
            conversation = Conversation.objects.create(title=title)
        
        # Save user message
        Message.objects.create(
            conversation=conversation,
            role='user',
            content=message
        )
        
        # Build conversation history
        history = []
        for msg in conversation.messages.all()[:20]:
            history.append({'role': msg.role, 'content': msg.content})
        
        app_settings = Settings.get_settings()
        
        def generate():
            agent = AgentService(model_name=app_settings.model_name)
            full_response = ""
            tool_calls = []
            
            try:
                for event in agent.chat(history, temperature=app_settings.temperature):
                    event_type = event.get('type')
                    
                    if event_type == 'content':
                        full_response += event.get('content', '')
                        yield f"data: {json.dumps(event)}\n\n"
                    
                    elif event_type == 'tool_call':
                        tool_calls.append(event)
                        yield f"data: {json.dumps(event)}\n\n"
                    
                    elif event_type == 'tool_result':
                        yield f"data: {json.dumps(event)}\n\n"
                    
                    elif event_type == 'done':
                        # Save assistant message
                        Message.objects.create(
                            conversation=conversation,
                            role='assistant',
                            content=full_response
                        )
                        conversation.save()
                        yield f"data: {json.dumps({'done': True, 'conversation_id': str(conversation.id), 'tool_calls': tool_calls})}\n\n"
                    
                    elif event_type == 'error':
                        yield f"data: {json.dumps({'error': event.get('error')})}\n\n"
                
            except Exception as e:
                yield f"data: {json.dumps({'error': str(e)})}\n\n"
        
        response = StreamingHttpResponse(generate(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        return response


# ============== File System Views ==============

class FileListView(APIView):
    """List directory contents."""
    
    def get(self, request):
        path = request.query_params.get('path', '')
        try:
            fs = FileService()
            files = fs.list_directory(path)
            return Response({
                'path': path,
                'files': files,
                'workspace': fs.get_workspace_info()
            })
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)


class FileTreeView(APIView):
    """Get file tree structure."""
    
    def get(self, request):
        path = request.query_params.get('path', '')
        max_depth = int(request.query_params.get('depth', 3))
        try:
            fs = FileService()
            tree = fs.get_file_tree(path, max_depth)
            return Response(tree)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)


class FileContentView(APIView):
    """Read and write file contents."""
    
    def get(self, request):
        """Read file content."""
        path = request.query_params.get('path', '')
        if not path:
            return Response({'error': 'Path is required'}, status=400)
        
        try:
            fs = FileService()
            content = fs.read_file(path)
            return Response(content)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)
    
    def post(self, request):
        """Write file content."""
        path = request.data.get('path', '')
        content = request.data.get('content', '')
        
        if not path:
            return Response({'error': 'Path is required'}, status=400)
        
        try:
            fs = FileService()
            result = fs.write_file(path, content)
            return Response(result)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)


class FileOperationsView(APIView):
    """File and directory operations (create, delete, rename)."""
    
    def post(self, request):
        """Create directory."""
        path = request.data.get('path', '')
        if not path:
            return Response({'error': 'Path is required'}, status=400)
        
        try:
            fs = FileService()
            result = fs.create_directory(path)
            return Response(result)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)
    
    def delete(self, request):
        """Delete file or directory."""
        path = request.query_params.get('path', '')
        if not path:
            return Response({'error': 'Path is required'}, status=400)
        
        try:
            fs = FileService()
            result = fs.delete_path(path)
            return Response(result)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)
    
    def put(self, request):
        """Rename/move file or directory."""
        old_path = request.data.get('old_path', '')
        new_path = request.data.get('new_path', '')
        
        if not old_path or not new_path:
            return Response({'error': 'Both old_path and new_path are required'}, status=400)
        
        try:
            fs = FileService()
            result = fs.rename_path(old_path, new_path)
            return Response(result)
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)


class FileSearchView(APIView):
    """Search for files."""
    
    def get(self, request):
        query = request.query_params.get('q', '')
        path = request.query_params.get('path', '')
        
        if not query:
            return Response({'error': 'Query is required'}, status=400)
        
        try:
            fs = FileService()
            results = fs.search_files(query, path)
            return Response({'results': results})
        except FileSystemError as e:
            return Response({'error': str(e)}, status=400)


# ============== Terminal Views ==============

class TerminalRunView(APIView):
    """Execute terminal commands."""
    
    def post(self, request):
        command = request.data.get('command', '')
        cwd = request.data.get('cwd', '')
        stream = request.data.get('stream', False)
        
        if not command:
            return Response({'error': 'Command is required'}, status=400)
        
        try:
            ts = TerminalService()
            
            if stream:
                def generate():
                    for output in ts.run_command_stream(command, cwd):
                        yield f"data: {json.dumps(output)}\n\n"
                
                response = StreamingHttpResponse(generate(), content_type='text/event-stream')
                response['Cache-Control'] = 'no-cache'
                return response
            else:
                result = ts.run_command(command, cwd)
                return Response(result)
                
        except TerminalError as e:
            return Response({'error': str(e)}, status=400)


class TerminalStatusView(APIView):
    """Get terminal status."""
    
    def get(self, request):
        ts = TerminalService()
        return Response(ts.get_status())


# ============== Settings Views ==============

@api_view(['GET'])
def get_settings(request):
    return Response(SettingsSerializer(Settings.get_settings()).data)


@api_view(['POST'])
def update_settings(request):
    s = Settings.get_settings()
    serializer = SettingsSerializer(s, data=request.data, partial=True)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)
    return Response(serializer.errors, status=400)


@api_view(['GET'])
def list_models(request):
    return Response({'models': OllamaService().list_models()})


@api_view(['GET'])
def health_check(request):
    ok = OllamaService().check_health()
    return Response({'status': 'online' if ok else 'offline'})


@api_view(['GET'])
def workspace_info(request):
    """Get workspace information."""
    fs = FileService()
    return Response(fs.get_workspace_info())
