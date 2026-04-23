"""
File System Service for the Agentic Code Editor.
Provides secure file operations within a configured workspace.
"""
import os
import shutil
import mimetypes
from pathlib import Path
from typing import Optional, List, Dict, Any
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


class FileSystemError(Exception):
    """Base exception for file system operations."""
    pass


class PathSecurityError(FileSystemError):
    """Raised when a path access violation is detected."""
    pass


class FileService:
    """
    Service for secure file system operations within a workspace.
    All operations are restricted to the configured workspace directory.
    """
    
    def __init__(self, workspace_path: Optional[str] = None):
        self.workspace = Path(workspace_path or getattr(
            settings, 'WORKSPACE_PATH', 'E:/AI model/workspace'
        )).resolve()
        
        # Ensure workspace exists
        self.workspace.mkdir(parents=True, exist_ok=True)
    
    def _validate_path(self, path: str) -> Path:
        """
        Validate and resolve a path, ensuring it's within the workspace.
        
        Args:
            path: Relative or absolute path to validate
            
        Returns:
            Resolved Path object
            
        Raises:
            PathSecurityError: If path is outside workspace
        """
        if not path:
            return self.workspace
        
        # Handle both relative and absolute paths
        if os.path.isabs(path):
            resolved = Path(path).resolve()
        else:
            resolved = (self.workspace / path).resolve()
        
        # Security check: ensure path is within workspace
        try:
            resolved.relative_to(self.workspace)
        except ValueError:
            raise PathSecurityError(
                f"Access denied: Path '{path}' is outside the workspace"
            )
        
        return resolved
    
    def _get_relative_path(self, absolute_path: Path) -> str:
        """Get path relative to workspace."""
        try:
            return str(absolute_path.relative_to(self.workspace))
        except ValueError:
            return str(absolute_path)
    
    def list_directory(self, path: str = "") -> List[Dict[str, Any]]:
        """
        List contents of a directory.
        
        Args:
            path: Relative path within workspace (empty for root)
            
        Returns:
            List of file/folder info dictionaries
        """
        dir_path = self._validate_path(path)
        
        if not dir_path.exists():
            raise FileSystemError(f"Directory not found: {path}")
        
        if not dir_path.is_dir():
            raise FileSystemError(f"Not a directory: {path}")
        
        items = []
        try:
            for item in sorted(dir_path.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
                item_info = self._get_item_info(item)
                items.append(item_info)
        except PermissionError:
            raise FileSystemError(f"Permission denied: {path}")
        
        return items
    
    def _get_item_info(self, path: Path) -> Dict[str, Any]:
        """Get information about a file or directory."""
        try:
            stat = path.stat()
            is_dir = path.is_dir()
            
            info = {
                "name": path.name,
                "path": self._get_relative_path(path),
                "is_directory": is_dir,
                "size": stat.st_size if not is_dir else None,
                "modified": stat.st_mtime,
                "extension": path.suffix.lower() if not is_dir else None,
            }
            
            # Add file type info
            if not is_dir:
                mime_type, _ = mimetypes.guess_type(str(path))
                info["mime_type"] = mime_type
                info["is_binary"] = self._is_binary_file(path)
            
            return info
        except Exception as e:
            logger.error(f"Error getting info for {path}: {e}")
            return {
                "name": path.name,
                "path": self._get_relative_path(path),
                "is_directory": path.is_dir(),
                "error": str(e)
            }
    
    def _is_binary_file(self, path: Path, check_bytes: int = 8192) -> bool:
        """Check if a file is binary by reading the first bytes."""
        try:
            with open(path, 'rb') as f:
                chunk = f.read(check_bytes)
                # Check for null bytes (common in binary files)
                if b'\x00' in chunk:
                    return True
                # Try to decode as UTF-8
                try:
                    chunk.decode('utf-8')
                    return False
                except UnicodeDecodeError:
                    return True
        except Exception:
            return True
    
    def read_file(self, path: str) -> Dict[str, Any]:
        """
        Read contents of a file.
        
        Args:
            path: Relative path to file
            
        Returns:
            Dictionary with file content and metadata
        """
        file_path = self._validate_path(path)
        
        if not file_path.exists():
            raise FileSystemError(f"File not found: {path}")
        
        if file_path.is_dir():
            raise FileSystemError(f"Cannot read directory as file: {path}")
        
        is_binary = self._is_binary_file(file_path)
        
        if is_binary:
            return {
                "path": path,
                "is_binary": True,
                "content": None,
                "size": file_path.stat().st_size,
                "message": "Binary file - cannot display content"
            }
        
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()
            
            return {
                "path": path,
                "is_binary": False,
                "content": content,
                "size": len(content),
                "extension": file_path.suffix.lower(),
                "language": self._detect_language(file_path)
            }
        except Exception as e:
            raise FileSystemError(f"Error reading file: {e}")
    
    def _detect_language(self, path: Path) -> str:
        """Detect programming language from file extension."""
        ext_map = {
            '.py': 'python',
            '.js': 'javascript',
            '.jsx': 'javascript',
            '.ts': 'typescript',
            '.tsx': 'typescript',
            '.html': 'html',
            '.css': 'css',
            '.scss': 'scss',
            '.json': 'json',
            '.md': 'markdown',
            '.yaml': 'yaml',
            '.yml': 'yaml',
            '.xml': 'xml',
            '.sql': 'sql',
            '.sh': 'shell',
            '.bash': 'shell',
            '.ps1': 'powershell',
            '.bat': 'batch',
            '.cmd': 'batch',
            '.java': 'java',
            '.c': 'c',
            '.cpp': 'cpp',
            '.h': 'c',
            '.hpp': 'cpp',
            '.cs': 'csharp',
            '.go': 'go',
            '.rs': 'rust',
            '.rb': 'ruby',
            '.php': 'php',
            '.swift': 'swift',
            '.kt': 'kotlin',
            '.vue': 'vue',
            '.svelte': 'svelte',
        }
        return ext_map.get(path.suffix.lower(), 'plaintext')
    
    def write_file(self, path: str, content: str, create_dirs: bool = True) -> Dict[str, Any]:
        """
        Write content to a file.
        
        Args:
            path: Relative path to file
            content: Content to write
            create_dirs: Create parent directories if they don't exist
            
        Returns:
            Dictionary with operation result
        """
        file_path = self._validate_path(path)
        
        if file_path.is_dir():
            raise FileSystemError(f"Cannot write to directory: {path}")
        
        if create_dirs:
            file_path.parent.mkdir(parents=True, exist_ok=True)
        
        try:
            with open(file_path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(content)
            
            return {
                "success": True,
                "path": path,
                "size": len(content),
                "message": f"File saved successfully"
            }
        except Exception as e:
            raise FileSystemError(f"Error writing file: {e}")
    
    def create_directory(self, path: str) -> Dict[str, Any]:
        """
        Create a new directory.
        
        Args:
            path: Relative path for new directory
            
        Returns:
            Dictionary with operation result
        """
        dir_path = self._validate_path(path)
        
        if dir_path.exists():
            raise FileSystemError(f"Path already exists: {path}")
        
        try:
            dir_path.mkdir(parents=True, exist_ok=True)
            return {
                "success": True,
                "path": path,
                "message": "Directory created successfully"
            }
        except Exception as e:
            raise FileSystemError(f"Error creating directory: {e}")
    
    def delete_path(self, path: str) -> Dict[str, Any]:
        """
        Delete a file or directory.
        
        Args:
            path: Relative path to delete
            
        Returns:
            Dictionary with operation result
        """
        target_path = self._validate_path(path)
        
        if not target_path.exists():
            raise FileSystemError(f"Path not found: {path}")
        
        # Prevent deleting workspace root
        if target_path == self.workspace:
            raise FileSystemError("Cannot delete workspace root")
        
        try:
            if target_path.is_dir():
                shutil.rmtree(target_path)
                return {
                    "success": True,
                    "path": path,
                    "type": "directory",
                    "message": "Directory deleted successfully"
                }
            else:
                target_path.unlink()
                return {
                    "success": True,
                    "path": path,
                    "type": "file",
                    "message": "File deleted successfully"
                }
        except Exception as e:
            raise FileSystemError(f"Error deleting: {e}")
    
    def rename_path(self, old_path: str, new_path: str) -> Dict[str, Any]:
        """
        Rename or move a file/directory.
        
        Args:
            old_path: Current relative path
            new_path: New relative path
            
        Returns:
            Dictionary with operation result
        """
        source = self._validate_path(old_path)
        destination = self._validate_path(new_path)
        
        if not source.exists():
            raise FileSystemError(f"Source not found: {old_path}")
        
        if destination.exists():
            raise FileSystemError(f"Destination already exists: {new_path}")
        
        try:
            destination.parent.mkdir(parents=True, exist_ok=True)
            source.rename(destination)
            return {
                "success": True,
                "old_path": old_path,
                "new_path": new_path,
                "message": "Renamed successfully"
            }
        except Exception as e:
            raise FileSystemError(f"Error renaming: {e}")
    
    def search_files(self, query: str, path: str = "", max_results: int = 50) -> List[Dict[str, Any]]:
        """
        Search for files by name within the workspace.
        
        Args:
            query: Search query (case-insensitive)
            path: Starting path for search
            max_results: Maximum number of results
            
        Returns:
            List of matching file info dictionaries
        """
        search_path = self._validate_path(path)
        query_lower = query.lower()
        results = []
        
        try:
            for item in search_path.rglob("*"):
                if query_lower in item.name.lower():
                    results.append(self._get_item_info(item))
                    if len(results) >= max_results:
                        break
        except PermissionError:
            pass
        
        return results
    
    def get_file_tree(self, path: str = "", max_depth: int = 3) -> Dict[str, Any]:
        """
        Get a tree structure of the directory.
        
        Args:
            path: Starting path
            max_depth: Maximum depth to traverse
            
        Returns:
            Nested dictionary representing file tree
        """
        def build_tree(current_path: Path, depth: int) -> Dict[str, Any]:
            info = self._get_item_info(current_path)
            
            if current_path.is_dir() and depth < max_depth:
                try:
                    children = []
                    for item in sorted(current_path.iterdir(), 
                                       key=lambda x: (not x.is_dir(), x.name.lower())):
                        # Skip hidden files and common ignore patterns
                        if item.name.startswith('.') or item.name in ('node_modules', '__pycache__', 'venv', '.git'):
                            continue
                        children.append(build_tree(item, depth + 1))
                    info['children'] = children
                except PermissionError:
                    info['children'] = []
            
            return info
        
        start_path = self._validate_path(path)
        return build_tree(start_path, 0)
    
    def get_workspace_info(self) -> Dict[str, Any]:
        """Get information about the current workspace."""
        return {
            "path": str(self.workspace),
            "name": self.workspace.name,
            "exists": self.workspace.exists(),
        }
