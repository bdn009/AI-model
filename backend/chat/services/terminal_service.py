"""
Terminal Service for the Agentic Code Editor.
Provides command execution capabilities within the workspace.
"""
import subprocess
import threading
import queue
import os
import signal
from typing import Optional, Generator, Dict, Any, Callable
from pathlib import Path
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


class TerminalError(Exception):
    """Base exception for terminal operations."""
    pass


class CommandExecutionError(TerminalError):
    """Raised when command execution fails."""
    pass


class TerminalService:
    """
    Service for executing terminal commands within the workspace.
    Provides both synchronous and streaming command execution.
    """
    
    # Commands that are allowed by default
    ALLOWED_COMMANDS = {
        'npm', 'npx', 'node', 'python', 'python3', 'pip', 'pip3',
        'git', 'ls', 'dir', 'cat', 'type', 'echo', 'cd', 'pwd',
        'mkdir', 'touch', 'cp', 'mv', 'rm', 'rmdir',
        'curl', 'wget', 'grep', 'find', 'head', 'tail',
        'django-admin', 'pytest', 'jest', 'vitest',
    }
    
    # Commands that are blocked for security
    BLOCKED_COMMANDS = {
        'format', 'fdisk', 'shutdown', 'reboot', 'del /s', 'rd /s',
        'rm -rf /', 'mkfs', 'dd',
    }
    
    def __init__(self, workspace_path: Optional[str] = None):
        self.workspace = Path(workspace_path or getattr(
            settings, 'WORKSPACE_PATH', 'E:/AI model/workspace'
        )).resolve()
        
        self.current_process: Optional[subprocess.Popen] = None
        self.is_running = False
        
    def _validate_command(self, command: str) -> bool:
        """
        Validate that a command is safe to execute.
        
        Args:
            command: Command string to validate
            
        Returns:
            True if command is allowed
            
        Raises:
            CommandExecutionError: If command is blocked
        """
        cmd_lower = command.lower().strip()
        
        # Check for blocked commands
        for blocked in self.BLOCKED_COMMANDS:
            if blocked in cmd_lower:
                raise CommandExecutionError(f"Command blocked for security: {blocked}")
        
        return True
    
    def _get_shell(self) -> tuple:
        """Get appropriate shell for the current platform."""
        if os.name == 'nt':  # Windows
            return ('powershell', '-Command')
        else:  # Unix/Linux/Mac
            return ('/bin/bash', '-c')
    
    def run_command(
        self, 
        command: str, 
        cwd: Optional[str] = None,
        timeout: Optional[int] = 60
    ) -> Dict[str, Any]:
        """
        Execute a command and return the result.
        
        Args:
            command: Command to execute
            cwd: Working directory (relative to workspace)
            timeout: Command timeout in seconds
            
        Returns:
            Dictionary with command output and status
        """
        self._validate_command(command)
        
        # Resolve working directory
        if cwd:
            work_dir = (self.workspace / cwd).resolve()
            # Security check
            try:
                work_dir.relative_to(self.workspace)
            except ValueError:
                raise CommandExecutionError("Working directory must be within workspace")
        else:
            work_dir = self.workspace
        
        if not work_dir.exists():
            work_dir.mkdir(parents=True, exist_ok=True)
        
        shell, shell_arg = self._get_shell()
        
        try:
            result = subprocess.run(
                [shell, shell_arg, command],
                cwd=str(work_dir),
                capture_output=True,
                text=True,
                timeout=timeout,
                env={**os.environ, 'PYTHONIOENCODING': 'utf-8'}
            )
            
            return {
                "success": result.returncode == 0,
                "return_code": result.returncode,
                "stdout": result.stdout,
                "stderr": result.stderr,
                "command": command,
                "cwd": str(work_dir)
            }
            
        except subprocess.TimeoutExpired:
            return {
                "success": False,
                "return_code": -1,
                "stdout": "",
                "stderr": f"Command timed out after {timeout} seconds",
                "command": command,
                "cwd": str(work_dir)
            }
        except Exception as e:
            logger.error(f"Command execution error: {e}")
            raise CommandExecutionError(f"Failed to execute command: {e}")
    
    def run_command_stream(
        self, 
        command: str, 
        cwd: Optional[str] = None,
        on_output: Optional[Callable[[str, str], None]] = None
    ) -> Generator[Dict[str, Any], None, None]:
        """
        Execute a command with streaming output.
        
        Args:
            command: Command to execute
            cwd: Working directory (relative to workspace)
            on_output: Callback for output (content, type)
            
        Yields:
            Dictionary with output chunks
        """
        self._validate_command(command)
        
        # Resolve working directory
        if cwd:
            work_dir = (self.workspace / cwd).resolve()
            try:
                work_dir.relative_to(self.workspace)
            except ValueError:
                raise CommandExecutionError("Working directory must be within workspace")
        else:
            work_dir = self.workspace
        
        if not work_dir.exists():
            work_dir.mkdir(parents=True, exist_ok=True)
        
        shell, shell_arg = self._get_shell()
        
        try:
            self.current_process = subprocess.Popen(
                [shell, shell_arg, command],
                cwd=str(work_dir),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                env={**os.environ, 'PYTHONIOENCODING': 'utf-8'}
            )
            self.is_running = True
            
            # Create queues for stdout/stderr
            stdout_queue = queue.Queue()
            stderr_queue = queue.Queue()
            
            def read_output(pipe, q, stream_type):
                try:
                    for line in iter(pipe.readline, ''):
                        if line:
                            q.put((stream_type, line))
                    pipe.close()
                except Exception as e:
                    q.put(('error', str(e)))
            
            # Start reader threads
            stdout_thread = threading.Thread(
                target=read_output, 
                args=(self.current_process.stdout, stdout_queue, 'stdout')
            )
            stderr_thread = threading.Thread(
                target=read_output, 
                args=(self.current_process.stderr, stderr_queue, 'stderr')
            )
            
            stdout_thread.daemon = True
            stderr_thread.daemon = True
            stdout_thread.start()
            stderr_thread.start()
            
            # Yield output as it arrives
            while self.is_running:
                # Check both queues
                try:
                    stream_type, line = stdout_queue.get_nowait()
                    yield {"type": stream_type, "content": line}
                    if on_output:
                        on_output(line, stream_type)
                except queue.Empty:
                    pass
                
                try:
                    stream_type, line = stderr_queue.get_nowait()
                    yield {"type": stream_type, "content": line}
                    if on_output:
                        on_output(line, stream_type)
                except queue.Empty:
                    pass
                
                # Check if process has finished
                if self.current_process.poll() is not None:
                    break
            
            # Wait for threads to finish
            stdout_thread.join(timeout=1)
            stderr_thread.join(timeout=1)
            
            # Drain remaining output
            while not stdout_queue.empty():
                stream_type, line = stdout_queue.get_nowait()
                yield {"type": stream_type, "content": line}
            
            while not stderr_queue.empty():
                stream_type, line = stderr_queue.get_nowait()
                yield {"type": stream_type, "content": line}
            
            return_code = self.current_process.returncode
            yield {
                "type": "exit",
                "return_code": return_code,
                "success": return_code == 0
            }
            
        except Exception as e:
            logger.error(f"Streaming command error: {e}")
            yield {"type": "error", "content": str(e)}
        finally:
            self.is_running = False
            self.current_process = None
    
    def kill_process(self) -> Dict[str, Any]:
        """
        Kill the currently running process.
        
        Returns:
            Dictionary with operation result
        """
        if self.current_process is None:
            return {
                "success": False,
                "message": "No process is currently running"
            }
        
        try:
            if os.name == 'nt':  # Windows
                self.current_process.terminate()
            else:  # Unix
                os.killpg(os.getpgid(self.current_process.pid), signal.SIGTERM)
            
            self.is_running = False
            return {
                "success": True,
                "message": "Process terminated"
            }
        except Exception as e:
            logger.error(f"Error killing process: {e}")
            return {
                "success": False,
                "message": f"Failed to terminate process: {e}"
            }
    
    def get_status(self) -> Dict[str, Any]:
        """Get the current terminal status."""
        return {
            "is_running": self.is_running,
            "has_process": self.current_process is not None,
            "workspace": str(self.workspace)
        }
