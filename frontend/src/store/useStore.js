import { create } from 'zustand';

const useStore = create((set, get) => ({
  // ============== Conversations ==============
  conversations: [],
  currentConversation: null,
  messages: [],
  
  // ============== UI State ==============
  isLoading: false,
  isStreaming: false,
  streamingContent: '',
  sidebarOpen: false,
  settingsOpen: false,
  
  // ============== Settings ==============
  settings: {
    model_name: 'qwen2.5-coder:7b',
    temperature: 0.7,
    max_tokens: 2048,
    web_search_enabled: false,
    custom_system_prompt: '',
  },
  
  // ============== Health ==============
  ollamaStatus: 'checking',
  
  // ============== File Explorer ==============
  fileTree: null,
  currentDirectory: '',
  selectedFile: null,
  expandedFolders: new Set(),
  
  // ============== Code Editor ==============
  openFiles: [], // Array of { path, content, language, isDirty }
  activeFile: null, // Currently active file path
  
  // ============== Terminal ==============
  terminalHistory: [],
  isTerminalVisible: true,
  terminalInput: '',
  
  // ============== Agent ==============
  agentMode: true, // Use agent mode by default
  toolCalls: [], // Track ongoing tool calls
  pendingChanges: [], // Changes waiting for approval
  
  // ============== Workspace ==============
  workspaceInfo: null,
  
  // ============== Actions ==============
  
  // Conversations
  setConversations: (conversations) => set({ conversations }),
  
  setCurrentConversation: (conversation) => set({ 
    currentConversation: conversation,
    messages: conversation?.messages || [] 
  }),
  
  addMessage: (message) => set((state) => ({
    messages: [...state.messages, message]
  })),
  
  updateLastMessage: (content) => set((state) => {
    const messages = [...state.messages];
    if (messages.length > 0) {
      messages[messages.length - 1] = {
        ...messages[messages.length - 1],
        content
      };
    }
    return { messages };
  }),
  
  // UI State
  setIsLoading: (isLoading) => set({ isLoading }),
  setIsStreaming: (isStreaming) => set({ isStreaming }),
  
  appendStreamingContent: (content) => set((state) => ({
    streamingContent: state.streamingContent + content
  })),
  
  clearStreamingContent: () => set({ streamingContent: '' }),
  
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  
  // Settings
  setSettings: (settings) => set({ settings }),
  updateSetting: (key, value) => set((state) => ({
    settings: { ...state.settings, [key]: value }
  })),
  
  setOllamaStatus: (status) => set({ ollamaStatus: status }),
  
  // New conversation
  newConversation: () => set({
    currentConversation: null,
    messages: [],
    streamingContent: '',
    toolCalls: [],
  }),
  
  // ============== File Explorer Actions ==============
  
  setFileTree: (fileTree) => set({ fileTree }),
  
  setCurrentDirectory: (path) => set({ currentDirectory: path }),
  
  setSelectedFile: (path) => set({ selectedFile: path }),
  
  toggleFolder: (path) => set((state) => {
    const expanded = new Set(state.expandedFolders);
    if (expanded.has(path)) {
      expanded.delete(path);
    } else {
      expanded.add(path);
    }
    return { expandedFolders: expanded };
  }),
  
  expandFolder: (path) => set((state) => {
    const expanded = new Set(state.expandedFolders);
    expanded.add(path);
    return { expandedFolders: expanded };
  }),
  
  // ============== Code Editor Actions ==============
  
  openFile: (fileData) => set((state) => {
    const existing = state.openFiles.find(f => f.path === fileData.path);
    if (existing) {
      return { activeFile: fileData.path };
    }
    return {
      openFiles: [...state.openFiles, {
        path: fileData.path,
        content: fileData.content,
        language: fileData.language || 'plaintext',
        isDirty: false,
        originalContent: fileData.content
      }],
      activeFile: fileData.path
    };
  }),
  
  closeFile: (path) => set((state) => {
    const newOpenFiles = state.openFiles.filter(f => f.path !== path);
    let newActiveFile = state.activeFile;
    
    if (state.activeFile === path) {
      newActiveFile = newOpenFiles.length > 0 ? newOpenFiles[newOpenFiles.length - 1].path : null;
    }
    
    return {
      openFiles: newOpenFiles,
      activeFile: newActiveFile
    };
  }),
  
  setActiveFile: (path) => set({ activeFile: path }),
  
  updateFileContent: (path, content) => set((state) => ({
    openFiles: state.openFiles.map(f => 
      f.path === path 
        ? { ...f, content, isDirty: content !== f.originalContent }
        : f
    )
  })),
  
  markFileSaved: (path) => set((state) => ({
    openFiles: state.openFiles.map(f =>
      f.path === path
        ? { ...f, isDirty: false, originalContent: f.content }
        : f
    )
  })),
  
  // ============== Terminal Actions ==============
  
  addTerminalOutput: (output) => set((state) => ({
    terminalHistory: [...state.terminalHistory, output]
  })),
  
  clearTerminal: () => set({ terminalHistory: [] }),
  
  setTerminalVisible: (visible) => set({ isTerminalVisible: visible }),
  
  setTerminalInput: (input) => set({ terminalInput: input }),
  
  // ============== Agent Actions ==============
  
  setAgentMode: (enabled) => set({ agentMode: enabled }),
  
  addToolCall: (toolCall) => set((state) => ({
    toolCalls: [...state.toolCalls, toolCall]
  })),
  
  updateToolCall: (index, updates) => set((state) => ({
    toolCalls: state.toolCalls.map((tc, i) => 
      i === index ? { ...tc, ...updates } : tc
    )
  })),
  
  clearToolCalls: () => set({ toolCalls: [] }),
  
  addPendingChange: (change) => set((state) => ({
    pendingChanges: [...state.pendingChanges, change]
  })),
  
  removePendingChange: (index) => set((state) => ({
    pendingChanges: state.pendingChanges.filter((_, i) => i !== index)
  })),
  
  clearPendingChanges: () => set({ pendingChanges: [] }),
  
  // ============== Workspace Actions ==============
  
  setWorkspaceInfo: (info) => set({ workspaceInfo: info }),
}));

export default useStore;
