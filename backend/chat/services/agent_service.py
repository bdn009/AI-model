"""
Agent Service for the Agentic Code Editor.
Provides AI agent capabilities with tool calling for file operations,
terminal commands, and code generation.
"""
import json
import re
from typing import Optional, Generator, Dict, Any, List
from django.conf import settings
import logging

from .ollama_service import OllamaService, OllamaError
from .file_service import FileService, FileSystemError
from .terminal_service import TerminalService, TerminalError

logger = logging.getLogger(__name__)


# System prompt for the AI agent
AGENT_SYSTEM_PROMPT = """You are an intelligent AI coding assistant with the ability to interact with the user's codebase. You can read files, write files, list directories, and execute terminal commands.

## Available Tools

You have access to the following tools. To use a tool, output a JSON block in this exact format:

```tool
{
  "tool": "tool_name",
  "params": {
    "param1": "value1"
  }
}
```

### Tools:

1. **read_file** - Read the contents of a file
   - params: {"path": "relative/path/to/file"}

2. **write_file** - Create or overwrite a file
   - params: {"path": "relative/path/to/file", "content": "file contents"}

3. **list_directory** - List files and folders in a directory
   - params: {"path": "relative/path"} (use "" for root)

4. **run_command** - Execute a terminal command
   - params: {"command": "command to run", "cwd": "optional/working/dir"}

5. **search_files** - Search for files by name
   - params: {"query": "search term"}

## Guidelines

1. When the user asks you to modify code, ALWAYS read the file first to understand its current state.
2. When writing files, include the COMPLETE file content, not just the changes.
3. Explain what you're doing before using tools.
4. After making changes, offer to run relevant commands (like npm run dev, python script.py, etc.)
5. If a command fails, analyze the error and suggest fixes.
6. Be proactive - if you see issues in the code, mention them.

## Response Format

Think through the problem step by step, use tools as needed, and provide clear explanations.
When you use a tool, wait for the result before continuing.
"""


class AgentService:
    """
    AI Agent with tool-calling capabilities for code editing.
    """
    
    TOOL_PATTERN = re.compile(r'```tool\s*\n(.*?)\n```', re.DOTALL)
    
    def __init__(self, model_name: Optional[str] = None, workspace_path: Optional[str] = None):
        self.ollama = OllamaService(model_name=model_name)
        self.file_service = FileService(workspace_path=workspace_path)
        self.terminal_service = TerminalService(workspace_path=workspace_path)
        self.tool_calls = []
    
    def _parse_tool_calls(self, content: str) -> List[Dict[str, Any]]:
        """
        Parse tool calls from the AI response.
        
        Args:
            content: AI response content
            
        Returns:
            List of tool call dictionaries
        """
        tools = []
        matches = self.TOOL_PATTERN.findall(content)
        
        for match in matches:
            try:
                tool_data = json.loads(match.strip())
                if 'tool' in tool_data:
                    tools.append(tool_data)
            except json.JSONDecodeError as e:
                logger.warning(f"Failed to parse tool call: {e}")
                continue
        
        return tools
    
    def _execute_tool(self, tool_call: Dict[str, Any]) -> Dict[str, Any]:
        """
        Execute a single tool call.
        
        Args:
            tool_call: Tool call dictionary with 'tool' and 'params'
            
        Returns:
            Tool execution result
        """
        tool_name = tool_call.get('tool')
        params = tool_call.get('params', {})
        
        try:
            if tool_name == 'read_file':
                result = self.file_service.read_file(params.get('path', ''))
                return {
                    "success": True,
                    "tool": tool_name,
                    "result": result
                }
            
            elif tool_name == 'write_file':
                result = self.file_service.write_file(
                    params.get('path', ''),
                    params.get('content', '')
                )
                return {
                    "success": True,
                    "tool": tool_name,
                    "result": result
                }
            
            elif tool_name == 'list_directory':
                result = self.file_service.list_directory(params.get('path', ''))
                return {
                    "success": True,
                    "tool": tool_name,
                    "result": result
                }
            
            elif tool_name == 'run_command':
                result = self.terminal_service.run_command(
                    params.get('command', ''),
                    params.get('cwd')
                )
                return {
                    "success": True,
                    "tool": tool_name,
                    "result": result
                }
            
            elif tool_name == 'search_files':
                result = self.file_service.search_files(params.get('query', ''))
                return {
                    "success": True,
                    "tool": tool_name,
                    "result": result
                }
            
            else:
                return {
                    "success": False,
                    "tool": tool_name,
                    "error": f"Unknown tool: {tool_name}"
                }
                
        except (FileSystemError, TerminalError) as e:
            return {
                "success": False,
                "tool": tool_name,
                "error": str(e)
            }
        except Exception as e:
            logger.error(f"Tool execution error: {e}")
            return {
                "success": False,
                "tool": tool_name,
                "error": f"Tool execution failed: {e}"
            }
    
    def _format_tool_result(self, result: Dict[str, Any]) -> str:
        """Format tool result for the AI context."""
        if result.get('success'):
            tool_result = result.get('result', {})
            # Truncate very long results
            result_str = json.dumps(tool_result, indent=2, default=str)
            if len(result_str) > 10000:
                result_str = result_str[:10000] + "\n... (truncated)"
            return f"Tool `{result['tool']}` executed successfully:\n```json\n{result_str}\n```"
        else:
            return f"Tool `{result['tool']}` failed: {result.get('error', 'Unknown error')}"
    
    def chat(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.7,
        max_iterations: int = 5
    ) -> Generator[Dict[str, Any], None, None]:
        """
        Chat with the AI agent, handling tool calls.
        
        Args:
            messages: Conversation history
            temperature: Model temperature
            max_iterations: Maximum tool call iterations
            
        Yields:
            Response chunks and tool call results
        """
        # Prepend agent system prompt
        agent_messages = [
            {"role": "system", "content": AGENT_SYSTEM_PROMPT}
        ] + messages
        
        iteration = 0
        
        while iteration < max_iterations:
            iteration += 1
            full_response = ""
            
            # Stream the response
            try:
                for chunk in self.ollama.chat(
                    messages=agent_messages,
                    temperature=temperature,
                    stream=True
                ):
                    full_response += chunk
                    yield {"type": "content", "content": chunk}
                
            except OllamaError as e:
                yield {"type": "error", "error": str(e)}
                return
            
            # Check for tool calls in the response
            tool_calls = self._parse_tool_calls(full_response)
            
            if not tool_calls:
                # No tool calls, we're done
                yield {"type": "done", "content": full_response}
                return
            
            # Execute tool calls
            for tool_call in tool_calls:
                yield {
                    "type": "tool_call",
                    "tool": tool_call.get('tool'),
                    "params": tool_call.get('params', {}),
                    "status": "executing"
                }
                
                result = self._execute_tool(tool_call)
                self.tool_calls.append(result)
                
                yield {
                    "type": "tool_result",
                    "tool": tool_call.get('tool'),
                    "result": result,
                    "status": "completed"
                }
                
                # Add the result to the conversation
                formatted_result = self._format_tool_result(result)
                agent_messages.append({
                    "role": "assistant",
                    "content": full_response
                })
                agent_messages.append({
                    "role": "user",
                    "content": f"[Tool Result]\n{formatted_result}\n\nContinue based on this result."
                })
        
        yield {
            "type": "warning",
            "message": "Maximum iterations reached. Some operations may be incomplete."
        }
    
    def chat_single(
        self,
        message: str,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.7
    ) -> Generator[Dict[str, Any], None, None]:
        """
        Simplified chat method for a single message.
        
        Args:
            message: User message
            history: Optional conversation history
            temperature: Model temperature
            
        Yields:
            Response chunks and tool results
        """
        messages = history or []
        messages.append({"role": "user", "content": message})
        
        yield from self.chat(messages, temperature=temperature)
    
    def get_tool_calls(self) -> List[Dict[str, Any]]:
        """Get the list of tool calls made during the session."""
        return self.tool_calls
    
    def clear_tool_calls(self):
        """Clear the tool call history."""
        self.tool_calls = []
