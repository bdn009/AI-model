# AI Coding Assistant

A 100% free, local AI coding assistant. **No Ollama, no API keys, no cloud services!**

## Features

- 🤖 **Direct AI** - Runs model directly in Python (no Ollama needed)
- 🔍 **Web Search** - DuckDuckGo (free, no API key)
- 💬 **Chat Interface** - Modern dark theme with streaming
- 📝 **Code Highlighting** - Syntax highlighting for all languages
- 🎓 **Trainable** - Teach it your coding style

## Requirements

- **Python 3.10+**
- **Node.js 18+**
- **8GB+ RAM** (16GB recommended)
- ~4GB disk space for model

## Quick Start

### 1. Setup (First Time Only)

```bash
# Double-click or run:
setup.bat
```

This will:

- Install Python packages
- **Download AI model (~4GB)** from HuggingFace
- Install React packages

### 2. Run the App

```bash
# Double-click or run:
start.bat
```

Opens http://localhost:5173 automatically!

## How It Works

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   React     │ ──► │   Django    │ ──► │   LLM       │
│   (UI)      │     │   (API)     │     │   (Brain)   │
│             │ ◄── │             │ ◄── │ DeepSeek    │
└─────────────┘     └─────────────┘     └─────────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │ DuckDuckGo  │
                    │  (Search)   │
                    └─────────────┘
```

**No Ollama!** The model runs directly in Python using `llama-cpp-python`.

## Training Your AI

1. Access Django Admin: `http://localhost:8000/admin/`
2. Create superuser: `python manage.py createsuperuser`
3. Add training examples with input/response pairs

## Troubleshooting

**First message is slow?**

- Model loading takes 20-30 seconds on first use
- Subsequent messages are faster

**Out of memory?**

- Close other applications
- Use a smaller model (edit `llm_service.py`)

**Want GPU acceleration?**

- Install `llama-cpp-python` with CUDA support
- Set `n_gpu_layers` > 0 in `llm_service.py`
