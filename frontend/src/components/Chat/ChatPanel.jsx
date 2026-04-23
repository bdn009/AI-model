import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { 
  Send, Search, Settings, Bot, User, 
  FileCode, Terminal, FolderOpen, Check, X,
  Loader2, ChevronDown, ChevronRight
} from 'lucide-react';
import useStore from '../../store/useStore';
import * as api from '../../services/api';

// Code block with copy button
const CodeBlock = ({ language, children }) => {
  const [copied, setCopied] = useState(false);
  
  const handleCopy = () => {
    navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  
  return (
    <div className="code-block-wrapper">
      <div className="code-header">
        <span>{language || 'code'}</span>
        <button className={`copy-btn ${copied ? 'copied' : ''}`} onClick={handleCopy}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <SyntaxHighlighter
        language={language}
        style={oneDark}
        customStyle={{ margin: 0, borderRadius: '0 0 8px 8px' }}
      >
        {children}
      </SyntaxHighlighter>
    </div>
  );
};

// Tool call indicator component
const ToolCallIndicator = ({ toolCall, isExpanded, onToggle }) => {
  const getToolIcon = (tool) => {
    switch (tool) {
      case 'read_file':
      case 'write_file':
        return <FileCode size={14} />;
      case 'run_command':
        return <Terminal size={14} />;
      case 'list_directory':
      case 'search_files':
        return <FolderOpen size={14} />;
      default:
        return <Bot size={14} />;
    }
  };
  
  const getStatusIcon = (status) => {
    if (status === 'executing') {
      return <Loader2 size={14} className="spinning" />;
    }
    if (status === 'completed') {
      return toolCall.result?.success ? 
        <Check size={14} className="success" /> : 
        <X size={14} className="error" />;
    }
    return null;
  };
  
  return (
    <div className={`tool-call ${toolCall.status}`}>
      <div className="tool-call-header" onClick={onToggle}>
        <span className="tool-call-icon">{getToolIcon(toolCall.tool)}</span>
        <span className="tool-call-name">{toolCall.tool}</span>
        {toolCall.params?.path && (
          <span className="tool-call-path">{toolCall.params.path}</span>
        )}
        {toolCall.params?.command && (
          <span className="tool-call-command">{toolCall.params.command}</span>
        )}
        <span className="tool-call-status">{getStatusIcon(toolCall.status)}</span>
        <span className="tool-call-expand">
          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </div>
      
      {isExpanded && toolCall.result && (
        <div className="tool-call-result">
          {toolCall.result.success ? (
            <pre>{JSON.stringify(toolCall.result.result, null, 2)}</pre>
          ) : (
            <div className="tool-error">{toolCall.result.error}</div>
          )}
        </div>
      )}
    </div>
  );
};

// Message component
const Message = ({ message, toolCalls = [] }) => {
  const isUser = message.role === 'user';
  const [expandedTools, setExpandedTools] = useState(new Set());
  
  const toggleTool = (index) => {
    setExpandedTools(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };
  
  return (
    <div className="message">
      <div className="message-header">
        <div className={`message-avatar ${message.role}`}>
          {isUser ? <User size={16} /> : <Bot size={16} />}
        </div>
        <span className="message-sender">{isUser ? 'You' : 'AI Agent'}</span>
      </div>
      
      {/* Show tool calls for this message */}
      {!isUser && toolCalls.length > 0 && (
        <div className="message-tools">
          {toolCalls.map((tc, idx) => (
            <ToolCallIndicator 
              key={idx} 
              toolCall={tc}
              isExpanded={expandedTools.has(idx)}
              onToggle={() => toggleTool(idx)}
            />
          ))}
        </div>
      )}
      
      <div className="message-content">
        <ReactMarkdown
          components={{
            code({ node, inline, className, children, ...props }) {
              const match = /language-(\w+)/.exec(className || '');
              return !inline && match ? (
                <CodeBlock language={match[1]}>
                  {String(children).replace(/\n$/, '')}
                </CodeBlock>
              ) : (
                <code className={className} {...props}>{children}</code>
              );
            }
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>
    </div>
  );
};

// Typing indicator
const TypingIndicator = () => (
  <div className="message">
    <div className="message-header">
      <div className="message-avatar assistant"><Bot size={16} /></div>
      <span className="message-sender">AI Agent</span>
    </div>
    <div className="typing-indicator">
      <div className="typing-dot" />
      <div className="typing-dot" />
      <div className="typing-dot" />
    </div>
  </div>
);

// Main chat panel
const ChatPanel = () => {
  const {
    conversations,
    setConversations,
    currentConversation,
    setCurrentConversation,
    messages,
    addMessage,
    isLoading,
    setIsLoading,
    isStreaming,
    setIsStreaming,
    streamingContent,
    appendStreamingContent,
    clearStreamingContent,
    agentMode,
    setAgentMode,
    toolCalls,
    addToolCall,
    updateToolCall,
    clearToolCalls,
    newConversation,
  } = useStore();
  
  const [input, setInput] = useState('');
  const [useSearch, setUseSearch] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  
  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, toolCalls]);
  
  // Load conversations on mount
  useEffect(() => {
    loadConversations();
  }, []);
  
  const loadConversations = async () => {
    try {
      const res = await api.getConversations();
      setConversations(res.data);
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  };
  
  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);
    clearToolCalls();
    
    // Add user message
    addMessage({
      id: Date.now(),
      role: 'user',
      content: userMessage,
    });
    
    setIsStreaming(true);
    clearStreamingContent();
    
    if (agentMode) {
      // Use agent endpoint
      let toolCallIndex = 0;
      
      await api.sendAgentMessage(
        userMessage,
        currentConversation?.id,
        // On chunk
        (chunk) => {
          appendStreamingContent(chunk);
        },
        // On tool call
        (toolCall) => {
          addToolCall({
            ...toolCall,
            index: toolCallIndex++
          });
        },
        // On tool result
        (result) => {
          updateToolCall(result.index || toolCallIndex - 1, {
            status: 'completed',
            result: result.result
          });
        },
        // On done
        async (conversationId, finalToolCalls) => {
          const fullContent = useStore.getState().streamingContent;
          addMessage({
            id: Date.now() + 1,
            role: 'assistant',
            content: fullContent,
            toolCalls: finalToolCalls
          });
          clearStreamingContent();
          setIsStreaming(false);
          setIsLoading(false);
          
          await loadConversations();
          
          if (!currentConversation && conversationId) {
            try {
              const res = await api.getConversation(conversationId);
              setCurrentConversation(res.data);
            } catch (err) {
              console.error('Failed to load conversation:', err);
            }
          }
        },
        // On error
        (error) => {
          addMessage({
            id: Date.now() + 1,
            role: 'assistant',
            content: `Error: ${error}`,
          });
          setIsStreaming(false);
          setIsLoading(false);
        }
      );
    } else {
      // Use regular chat endpoint
      await api.sendMessage(
        userMessage,
        currentConversation?.id,
        useSearch,
        (chunk) => appendStreamingContent(chunk),
        async (conversationId) => {
          const fullContent = useStore.getState().streamingContent;
          addMessage({
            id: Date.now() + 1,
            role: 'assistant',
            content: fullContent,
          });
          clearStreamingContent();
          setIsStreaming(false);
          setIsLoading(false);
          
          await loadConversations();
        },
        (error) => {
          addMessage({
            id: Date.now() + 1,
            role: 'assistant',
            content: `Error: ${error}`,
          });
          setIsStreaming(false);
          setIsLoading(false);
        }
      );
    }
  };
  
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
  
  return (
    <div className="chat-panel">
      <div className="chat-header">
        <div className="chat-title">
          <Bot size={18} />
          <span>AI Agent</span>
        </div>
        <div className="chat-actions">
          <button 
            className={`mode-toggle ${agentMode ? 'active' : ''}`}
            onClick={() => setAgentMode(!agentMode)}
            title={agentMode ? 'Agent Mode (can edit files)' : 'Chat Mode'}
          >
            {agentMode ? '🤖 Agent' : '💬 Chat'}
          </button>
          <button className="new-chat-btn" onClick={newConversation}>
            New Chat
          </button>
        </div>
      </div>
      
      <div className="messages-container">
        <div className="messages-list">
          {messages.length === 0 && !streamingContent ? (
            <div className="empty-state">
              <div className="empty-state-icon"><Bot size={48} /></div>
              <h3 className="empty-state-title">AI Code Agent</h3>
              <p className="empty-state-description">
                I can help you write, edit, and debug code. I can also read files, 
                create new ones, and run terminal commands. Just ask!
              </p>
              <div className="suggestions">
                <button onClick={() => setInput('Create a new React component')}>
                  Create a React component
                </button>
                <button onClick={() => setInput('Show me the project structure')}>
                  Show project structure
                </button>
                <button onClick={() => setInput('Help me debug my code')}>
                  Debug my code
                </button>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => (
                <Message 
                  key={msg.id || idx} 
                  message={msg} 
                  toolCalls={msg.toolCalls || []}
                />
              ))}
              
              {/* Show current tool calls */}
              {isStreaming && toolCalls.length > 0 && (
                <div className="message">
                  <div className="message-header">
                    <div className="message-avatar assistant"><Bot size={16} /></div>
                    <span className="message-sender">AI Agent</span>
                  </div>
                  <div className="message-tools">
                    {toolCalls.map((tc, idx) => (
                      <ToolCallIndicator 
                        key={idx} 
                        toolCall={tc}
                        isExpanded={false}
                        onToggle={() => {}}
                      />
                    ))}
                  </div>
                </div>
              )}
              
              {isStreaming && streamingContent && (
                <Message 
                  message={{ role: 'assistant', content: streamingContent }} 
                />
              )}
              {isLoading && !streamingContent && <TypingIndicator />}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>
      
      <div className="chat-input-container">
        <div className="input-wrapper">
          <div className="input-box">
            <textarea
              ref={inputRef}
              className="message-input"
              placeholder={agentMode ? "Ask me to edit code, create files, or run commands..." : "Ask me anything..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
            />
            <div className="input-actions">
              {!agentMode && (
                <button
                  className={`search-toggle ${useSearch ? 'active' : ''}`}
                  onClick={() => setUseSearch(!useSearch)}
                >
                  <Search size={14} />
                  Search
                </button>
              )}
              <button
                className="send-btn"
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatPanel;
