import { useState, useEffect, useCallback } from 'react';
import { 
  Folder, FolderOpen, File, FileCode, FileJson, FileText,
  ChevronRight, ChevronDown, RefreshCw, Plus, Search, X
} from 'lucide-react';
import useStore from '../../store/useStore';
import * as api from '../../services/api';

// File icon mapping based on extension
const getFileIcon = (name, isDirectory) => {
  if (isDirectory) return null; // Handled separately
  
  const ext = name.split('.').pop()?.toLowerCase();
  const iconProps = { size: 16 };
  
  const codeExts = ['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php'];
  const jsonExts = ['json', 'yaml', 'yml', 'xml'];
  
  if (codeExts.includes(ext)) {
    return <FileCode {...iconProps} className="file-icon code" />;
  }
  if (jsonExts.includes(ext)) {
    return <FileJson {...iconProps} className="file-icon json" />;
  }
  
  return <FileText {...iconProps} className="file-icon" />;
};

// Tree node component
const TreeNode = ({ item, depth = 0 }) => {
  const { 
    expandedFolders, 
    toggleFolder, 
    selectedFile, 
    setSelectedFile,
    openFile 
  } = useStore();
  
  const isExpanded = expandedFolders.has(item.path);
  const isSelected = selectedFile === item.path;
  
  const handleClick = async () => {
    if (item.is_directory) {
      toggleFolder(item.path);
    } else {
      setSelectedFile(item.path);
      // Load and open file
      try {
        const response = await api.readFile(item.path);
        openFile({
          path: item.path,
          content: response.data.content || '',
          language: response.data.language || 'plaintext'
        });
      } catch (err) {
        console.error('Failed to open file:', err);
      }
    }
  };
  
  return (
    <div className="tree-node">
      <div 
        className={`tree-item ${isSelected ? 'selected' : ''}`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={handleClick}
      >
        {item.is_directory ? (
          <>
            <span className="tree-chevron">
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </span>
            {isExpanded ? (
              <FolderOpen size={16} className="folder-icon open" />
            ) : (
              <Folder size={16} className="folder-icon" />
            )}
          </>
        ) : (
          <>
            <span className="tree-chevron" />
            {getFileIcon(item.name, false)}
          </>
        )}
        <span className="tree-name">{item.name}</span>
      </div>
      
      {item.is_directory && isExpanded && item.children && (
        <div className="tree-children">
          {item.children.map((child) => (
            <TreeNode key={child.path} item={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

const FileExplorer = () => {
  const { fileTree, setFileTree, workspaceInfo, setWorkspaceInfo } = useStore();
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  
  const loadFileTree = useCallback(async () => {
    setIsLoading(true);
    try {
      const [treeRes, workspaceRes] = await Promise.all([
        api.getFileTree('', 4),
        api.getWorkspaceInfo()
      ]);
      setFileTree(treeRes.data);
      setWorkspaceInfo(workspaceRes.data);
    } catch (err) {
      console.error('Failed to load file tree:', err);
    } finally {
      setIsLoading(false);
    }
  }, [setFileTree, setWorkspaceInfo]);
  
  useEffect(() => {
    loadFileTree();
  }, [loadFileTree]);
  
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    
    setIsSearching(true);
    try {
      const response = await api.searchFiles(searchQuery);
      setSearchResults(response.data.results || []);
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };
  
  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };
  
  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
  };
  
  return (
    <div className="file-explorer">
      <div className="explorer-header">
        <span className="explorer-title">
          {workspaceInfo?.name || 'EXPLORER'}
        </span>
        <div className="explorer-actions">
          <button className="explorer-btn" onClick={loadFileTree} title="Refresh">
            <RefreshCw size={14} className={isLoading ? 'spinning' : ''} />
          </button>
        </div>
      </div>
      
      <div className="explorer-search">
        <Search size={14} className="search-icon" />
        <input
          type="text"
          placeholder="Search files..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
        {searchQuery && (
          <button className="clear-search" onClick={clearSearch}>
            <X size={14} />
          </button>
        )}
      </div>
      
      <div className="explorer-content">
        {searchResults.length > 0 ? (
          <div className="search-results">
            <div className="search-results-header">
              Search Results ({searchResults.length})
            </div>
            {searchResults.map((item) => (
              <TreeNode key={item.path} item={item} depth={0} />
            ))}
          </div>
        ) : (
          fileTree && <TreeNode item={fileTree} depth={0} />
        )}
      </div>
    </div>
  );
};

export default FileExplorer;
