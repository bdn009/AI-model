import { useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import { X, Circle } from 'lucide-react';
import useStore from '../../store/useStore';
import * as api from '../../services/api';

// Get language from file extension
const getLanguageFromPath = (path) => {
  const ext = path?.split('.').pop()?.toLowerCase();
  const langMap = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    html: 'html',
    css: 'css',
    scss: 'scss',
    json: 'json',
    md: 'markdown',
    yaml: 'yaml',
    yml: 'yaml',
    xml: 'xml',
    sql: 'sql',
    sh: 'shell',
    bash: 'shell',
    ps1: 'powershell',
    bat: 'bat',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    h: 'c',
    hpp: 'cpp',
    cs: 'csharp',
    go: 'go',
    rs: 'rust',
    rb: 'ruby',
    php: 'php',
    swift: 'swift',
    kt: 'kotlin',
    vue: 'vue',
  };
  return langMap[ext] || 'plaintext';
};

// Get filename from path
const getFileName = (path) => {
  return path?.split(/[/\\]/).pop() || 'Untitled';
};

// Editor tabs component
const EditorTabs = () => {
  const { openFiles, activeFile, setActiveFile, closeFile } = useStore();
  
  const handleClose = (e, path) => {
    e.stopPropagation();
    closeFile(path);
  };
  
  if (openFiles.length === 0) return null;
  
  return (
    <div className="editor-tabs">
      {openFiles.map((file) => (
        <div 
          key={file.path}
          className={`editor-tab ${activeFile === file.path ? 'active' : ''}`}
          onClick={() => setActiveFile(file.path)}
        >
          <span className="tab-name">
            {file.isDirty && <Circle size={8} className="dirty-indicator" />}
            {getFileName(file.path)}
          </span>
          <button 
            className="tab-close"
            onClick={(e) => handleClose(e, file.path)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};

// Main code editor component
const CodeEditor = () => {
  const { openFiles, activeFile, updateFileContent, markFileSaved } = useStore();
  const editorRef = useRef(null);
  
  const activeFileData = openFiles.find(f => f.path === activeFile);
  
  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;
    
    // Configure Monaco theme to match our dark theme
    monaco.editor.defineTheme('agent-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6e7681' },
        { token: 'keyword', foreground: 'ff7b72' },
        { token: 'string', foreground: 'a5d6ff' },
        { token: 'number', foreground: '79c0ff' },
        { token: 'type', foreground: 'ffa657' },
      ],
      colors: {
        'editor.background': '#0d1117',
        'editor.foreground': '#f0f6fc',
        'editor.lineHighlightBackground': '#161b2240',
        'editorLineNumber.foreground': '#6e7681',
        'editorLineNumber.activeForeground': '#f0f6fc',
        'editor.selectionBackground': '#264f78',
        'editor.inactiveSelectionBackground': '#264f7840',
        'editorCursor.foreground': '#58a6ff',
        'editorWhitespace.foreground': '#30363d',
        'editorIndentGuide.background': '#21262d',
        'editorIndentGuide.activeBackground': '#30363d',
      }
    });
    monaco.editor.setTheme('agent-dark');
    
    // Add Ctrl+S save handler
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleSave();
    });
  };
  
  const handleEditorChange = useCallback((value) => {
    if (activeFile) {
      updateFileContent(activeFile, value || '');
    }
  }, [activeFile, updateFileContent]);
  
  const handleSave = async () => {
    if (!activeFile || !activeFileData?.isDirty) return;
    
    try {
      await api.writeFile(activeFile, activeFileData.content);
      markFileSaved(activeFile);
    } catch (err) {
      console.error('Failed to save file:', err);
    }
  };
  
  if (!activeFile || !activeFileData) {
    return (
      <div className="code-editor">
        <EditorTabs />
        <div className="editor-empty">
          <div className="empty-message">
            <h3>No file open</h3>
            <p>Select a file from the explorer to start editing</p>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="code-editor">
      <EditorTabs />
      <div className="editor-container">
        <Editor
          height="100%"
          language={activeFileData.language || getLanguageFromPath(activeFile)}
          value={activeFileData.content}
          onChange={handleEditorChange}
          onMount={handleEditorDidMount}
          options={{
            fontSize: 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            minimap: { enabled: true, scale: 1 },
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            automaticLayout: true,
            tabSize: 2,
            insertSpaces: true,
            renderWhitespace: 'selection',
            bracketPairColorization: { enabled: true },
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            smoothScrolling: true,
            padding: { top: 16 },
          }}
        />
      </div>
    </div>
  );
};

export default CodeEditor;
