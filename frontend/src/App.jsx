import { useState, useEffect } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { Settings, Menu, X, Bot, Terminal as TerminalIcon } from 'lucide-react';
import FileExplorer from './components/FileExplorer/FileExplorer';
import CodeEditor from './components/CodeEditor/CodeEditor';
import Terminal from './components/Terminal/Terminal';
import ChatPanel from './components/Chat/ChatPanel';
import useStore from './store/useStore';
import * as api from './services/api';

// Settings panel component
const SettingsPanel = ({ isOpen, onClose }) => {
  const { settings, updateSetting, setSettings, ollamaStatus } = useStore();
  
  const handleSave = async () => {
    try {
      await api.updateSettings(settings);
      onClose();
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  };
  
  if (!isOpen) return null;
  
  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h3 className="settings-title">Settings</h3>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="settings-content">
          <div className="setting-group">
            <label className="setting-label">Model Name</label>
            <p className="setting-description">
              Currently using: {settings.model_name}
            </p>
            <input
              type="text"
              className="setting-input"
              value={settings.model_name}
              onChange={(e) => updateSetting('model_name', e.target.value)}
            />
          </div>
          
          <div className="setting-group">
            <label className="setting-label">Temperature</label>
            <p className="setting-description">
              Controls creativity (0.0 = focused, 1.0 = creative)
            </p>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={settings.temperature}
              onChange={(e) => updateSetting('temperature', parseFloat(e.target.value))}
              style={{ width: '100%' }}
            />
            <span style={{ color: 'var(--text-secondary)' }}>{settings.temperature}</span>
          </div>
          
          <div className="setting-group">
            <label className="setting-label">Custom System Prompt</label>
            <p className="setting-description">Override the default assistant behavior</p>
            <textarea
              className="setting-input"
              rows={4}
              value={settings.custom_system_prompt}
              onChange={(e) => updateSetting('custom_system_prompt', e.target.value)}
              placeholder="You are a helpful AI coding assistant..."
            />
          </div>
          
          <button className="save-btn" onClick={handleSave}>
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};

// Main App component
function App() {
  const { 
    ollamaStatus, 
    setOllamaStatus, 
    setSettings,
    isTerminalVisible,
    setTerminalVisible 
  } = useStore();
  
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  
  useEffect(() => {
    loadInitialData();
  }, []);
  
  const loadInitialData = async () => {
    try {
      const [healthRes, settingsRes] = await Promise.all([
        api.checkHealth(),
        api.getSettings()
      ]);
      setOllamaStatus(healthRes.data.status);
      setSettings(settingsRes.data);
    } catch (err) {
      console.error('Failed to load initial data:', err);
      setOllamaStatus('offline');
    }
  };
  
  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="header-left">
          <button 
            className="header-btn menu-btn"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          >
            {sidebarCollapsed ? <Menu size={18} /> : <X size={18} />}
          </button>
          <div className="app-logo">
            <Bot size={24} />
            <span>AI Code Agent</span>
          </div>
        </div>
        
        <div className="header-center">
          <div className="status-indicator">
            <div className={`status-dot ${ollamaStatus !== 'online' ? 'offline' : ''}`} />
            <span>Ollama {ollamaStatus}</span>
          </div>
        </div>
        
        <div className="header-right">
          <button 
            className={`header-btn ${isTerminalVisible ? 'active' : ''}`}
            onClick={() => setTerminalVisible(!isTerminalVisible)}
            title="Toggle Terminal"
          >
            <TerminalIcon size={18} />
          </button>
          <button 
            className="header-btn"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </header>
      
      {/* Main content */}
      <div className="main-content">
        <PanelGroup direction="horizontal" autoSaveId="main-layout">
          {/* File Explorer */}
          {!sidebarCollapsed && (
            <>
              <Panel defaultSize={15} minSize={10} maxSize={30}>
                <FileExplorer />
              </Panel>
              <PanelResizeHandle className="resize-handle vertical" />
            </>
          )}
          
          {/* Editor + Terminal */}
          <Panel defaultSize={55} minSize={30}>
            <PanelGroup direction="vertical" autoSaveId="editor-layout">
              <Panel defaultSize={70} minSize={30}>
                <CodeEditor />
              </Panel>
              
              {isTerminalVisible && (
                <>
                  <PanelResizeHandle className="resize-handle horizontal" />
                  <Panel defaultSize={30} minSize={15} maxSize={60}>
                    <Terminal />
                  </Panel>
                </>
              )}
            </PanelGroup>
          </Panel>
          
          <PanelResizeHandle className="resize-handle vertical" />
          
          {/* Chat Panel */}
          <Panel defaultSize={30} minSize={20} maxSize={50}>
            <ChatPanel />
          </Panel>
        </PanelGroup>
      </div>
      
      {/* Settings Panel */}
      <SettingsPanel isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export default App;
