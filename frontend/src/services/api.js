import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ============== File System API ==============

export const getFileTree = (path = '', depth = 3) => 
  api.get('/files/tree/', { params: { path, depth } });

export const listDirectory = (path = '') => 
  api.get('/files/', { params: { path } });

export const readFile = (path) => 
  api.get('/files/content/', { params: { path } });

export const writeFile = (path, content) => 
  api.post('/files/content/', { path, content });

export const createDirectory = (path) => 
  api.post('/files/operations/', { path });

export const deletePath = (path) => 
  api.delete('/files/operations/', { params: { path } });

export const renamePath = (oldPath, newPath) => 
  api.put('/files/operations/', { old_path: oldPath, new_path: newPath });

export const searchFiles = (query, path = '') => 
  api.get('/files/search/', { params: { q: query, path } });

export const getWorkspaceInfo = () => 
  api.get('/workspace/');

// ============== Terminal API ==============

export const runCommand = async (command, cwd = '') => {
  const response = await api.post('/terminal/run/', { command, cwd, stream: false });
  return response.data;
};

export const runCommandStream = async (command, cwd = '', onOutput, onDone, onError) => {
  try {
    const response = await fetch(`${API_BASE}/terminal/run/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command, cwd, stream: true }),
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(line => line.startsWith('data: '));

      for (const line of lines) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.type === 'exit') {
            onDone(data);
          } else if (data.type === 'error') {
            onError(data.content);
          } else {
            onOutput(data);
          }
        } catch (e) {
          console.error('Parse error:', e);
        }
      }
    }
  } catch (error) {
    onError(error.message);
  }
};

export const getTerminalStatus = () => 
  api.get('/terminal/status/');

// ============== Agent Chat API ==============

export const sendAgentMessage = async (message, conversationId, onChunk, onToolCall, onToolResult, onDone, onError) => {
  try {
    const response = await fetch(`${API_BASE}/agent/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
      }),
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(line => line.startsWith('data: '));

      for (const line of lines) {
        try {
          const data = JSON.parse(line.slice(6));
          
          if (data.error) {
            onError(data.error);
          } else if (data.done) {
            onDone(data.conversation_id, data.tool_calls || []);
          } else if (data.type === 'content') {
            onChunk(data.content);
          } else if (data.type === 'tool_call') {
            onToolCall(data);
          } else if (data.type === 'tool_result') {
            onToolResult(data);
          }
        } catch (e) {
          console.error('Parse error:', e);
        }
      }
    }
  } catch (error) {
    onError(error.message);
  }
};

// ============== Original Chat API ==============

export const getConversations = () => api.get('/conversations/');
export const getConversation = (id) => api.get(`/conversations/${id}/`);
export const createConversation = (data) => api.post('/conversations/', data);
export const deleteConversation = (id) => api.delete(`/conversations/${id}/`);

export const sendMessage = async (message, conversationId, useSearch, onChunk, onDone, onError) => {
  try {
    const response = await fetch(`${API_BASE}/chat/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        use_search: useSearch,
      }),
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(line => line.startsWith('data: '));

      for (const line of lines) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.error) {
            onError(data.error);
          } else if (data.done) {
            onDone(data.conversation_id);
          } else if (data.content) {
            onChunk(data.content);
          }
        } catch (e) {
          console.error('Parse error:', e);
        }
      }
    }
  } catch (error) {
    onError(error.message);
  }
};

// Settings
export const getSettings = () => api.get('/settings/');
export const updateSettings = (data) => api.post('/settings/update/', data);

// Models
export const getModels = () => api.get('/models/');

// Health
export const checkHealth = () => api.get('/health/');

// Training Examples
export const getTrainingExamples = () => api.get('/training/');
export const createTrainingExample = (data) => api.post('/training/', data);
export const deleteTrainingExample = (id) => api.delete(`/training/${id}/`);

export default api;
