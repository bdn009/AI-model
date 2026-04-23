import { useEffect, useRef, useState } from 'react';
import { Terminal as TerminalIcon, X, Maximize2, Minimize2 } from 'lucide-react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import useStore from '../../store/useStore';
import * as api from '../../services/api';

const Terminal = () => {
  const { 
    terminalHistory, 
    addTerminalOutput, 
    clearTerminal,
    isTerminalVisible,
    setTerminalVisible 
  } = useStore();
  
  const terminalRef = useRef(null);
  const xtermRef = useRef(null);
  const fitAddonRef = useRef(null);
  const [input, setInput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  
  useEffect(() => {
    if (!terminalRef.current || xtermRef.current) return;
    
    // Initialize xterm
    const term = new XTerm({
      theme: {
        background: '#0d1117',
        foreground: '#f0f6fc',
        cursor: '#58a6ff',
        cursorAccent: '#0d1117',
        selectionBackground: '#264f78',
        black: '#0d1117',
        red: '#f85149',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#f0f6fc',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#ffffff',
      },
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      fontSize: 13,
      lineHeight: 1.4,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 5000,
    });
    
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    
    term.open(terminalRef.current);
    fitAddon.fit();
    
    xtermRef.current = term;
    fitAddonRef.current = fitAddon;
    
    // Welcome message
    term.writeln('\x1b[36m╔══════════════════════════════════════╗\x1b[0m');
    term.writeln('\x1b[36m║    \x1b[1m🚀 AI Agent Terminal\x1b[0m\x1b[36m              ║\x1b[0m');
    term.writeln('\x1b[36m╚══════════════════════════════════════╝\x1b[0m');
    term.writeln('');
    term.writeln('\x1b[90mType commands and press Enter to execute.\x1b[0m');
    term.writeln('');
    
    // Handle resize
    const handleResize = () => {
      fitAddon.fit();
    };
    window.addEventListener('resize', handleResize);
    
    return () => {
      window.removeEventListener('resize', handleResize);
      term.dispose();
    };
  }, []);
  
  // Refit on visibility or maximize change
  useEffect(() => {
    if (fitAddonRef.current && isTerminalVisible) {
      setTimeout(() => fitAddonRef.current.fit(), 100);
    }
  }, [isTerminalVisible, isMaximized]);
  
  const executeCommand = async (command) => {
    if (!command.trim() || isRunning) return;
    
    const term = xtermRef.current;
    if (!term) return;
    
    setIsRunning(true);
    term.writeln(`\x1b[32m❯\x1b[0m ${command}`);
    
    try {
      const result = await api.runCommand(command);
      
      if (result.stdout) {
        term.writeln(result.stdout);
      }
      if (result.stderr) {
        term.writeln(`\x1b[31m${result.stderr}\x1b[0m`);
      }
      
      if (result.success) {
        term.writeln(`\x1b[90m✓ Completed\x1b[0m`);
      } else {
        term.writeln(`\x1b[31m✗ Exit code: ${result.return_code}\x1b[0m`);
      }
      
      addTerminalOutput({
        command,
        output: result.stdout,
        error: result.stderr,
        success: result.success,
        timestamp: Date.now()
      });
      
    } catch (err) {
      term.writeln(`\x1b[31mError: ${err.message}\x1b[0m`);
    } finally {
      term.writeln('');
      setIsRunning(false);
    }
  };
  
  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim()) {
      executeCommand(input);
      setInput('');
    }
  };
  
  const handleClear = () => {
    if (xtermRef.current) {
      xtermRef.current.clear();
    }
    clearTerminal();
  };
  
  if (!isTerminalVisible) {
    return (
      <div className="terminal-collapsed" onClick={() => setTerminalVisible(true)}>
        <TerminalIcon size={16} />
        <span>Terminal</span>
      </div>
    );
  }
  
  return (
    <div className={`terminal-panel ${isMaximized ? 'maximized' : ''}`}>
      <div className="terminal-header">
        <div className="terminal-title">
          <TerminalIcon size={14} />
          <span>Terminal</span>
          {isRunning && <span className="running-indicator">Running...</span>}
        </div>
        <div className="terminal-actions">
          <button onClick={handleClear} title="Clear">
            Clear
          </button>
          <button onClick={() => setIsMaximized(!isMaximized)} title={isMaximized ? 'Restore' : 'Maximize'}>
            {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button onClick={() => setTerminalVisible(false)} title="Close">
            <X size={14} />
          </button>
        </div>
      </div>
      
      <div className="terminal-content" ref={terminalRef} />
      
      <form className="terminal-input-form" onSubmit={handleSubmit}>
        <span className="prompt">❯</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter command..."
          disabled={isRunning}
          autoFocus
        />
      </form>
    </div>
  );
};

export default Terminal;
