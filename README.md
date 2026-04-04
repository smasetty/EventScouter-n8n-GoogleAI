# Summary

Automated daily workflow running on Raspberry Pi 5 that uses Google Gemini API with search grounding to find family-friendly events in Hyderabad, India, and sends notifications via WhatsApp.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Raspberry Pi 5                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌──────────────┐    ┌──────────────────┐    ┌──────────────────┐  │
│  │     n8n      │───▶│  Python Script   │    │  Baileys Server  │  │
│  │    :5678     │    │   (Gemini AI)    │    │      :3000       │  │
│  │              │◀───│                  │    │                  │  │
│  │              │─────────────────────────▶  │                  │──▶ WhatsApp
│  └──────────────┘    └──────────────────┘    └──────────────────┘  │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

## Workflow

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│ Schedule Trigger│────▶│ Google Gemini   │────▶│ Parse Script    │
│  (Daily 9 AM)   │     │   API Call      │     │    Output       │
└─────────────────┘     └─────────────────┘     └────────┬────────┘
                                                         │
                                    ┌────────────────────┴────────────────────┐
                                    ▼                                         ▼
                          ┌─────────────────┐                       ┌─────────────────┐
                          │  Send-WhatsApp  │                       │ Send-WhatsApp   │
                          │    (Group)      │                       │   (To-Me)       │
                          └─────────────────┘                       └─────────────────┘
```

## Features

- **AI-Powered Event Search**: Uses Google Gemini 2.5 Flash with search grounding for real-time event data
- **Thinking Mode**: Leverages Gemini's thinking capabilities for better reasoning
- **YAML-Based Prompts**: Versioned, maintainable prompt templates
- **WhatsApp Integration**: Self-hosted Baileys server for message delivery
- **n8n Orchestration**: Visual workflow management with scheduling and error handling

## Project Structure

```
n8n-orchestration/
├── src/
│   ├── agents/
│   │   ├── simple_agent.py      # Main entry point (invoked by n8n)
│   │   ├── llm_response.py      # Standardized LLM response wrapper
│   │   ├── n8n_output.py        # N8N JSON output formatter
│   │   ├── base_client.py       # Abstract LLM client interface
│   │   └── gemini_client.py     # Gemini implementation + factory
│   └── whatsapp-server/
│       ├── index.js             # Baileys connection + Express server
│       ├── app.js               # REST API endpoints
│       ├── logger.js            # Pino structured logging
│       └── package.json         # Node.js dependencies
├── prompts/
│   ├── __init__.py              # Package exports
│   ├── prompt.py                # Prompt dataclass
│   ├── loader.py                # YAML loader utilities
│   └── events/
│       └── hyderabad_v1.yaml    # Event search prompt
├── tests/
│   ├── api.test.js              # WhatsApp API endpoint tests
│   ├── utils.test.js            # Utility function tests
│   ├── test_prompts.py          # Prompt loading tests
│   └── test_whatsapp.py         # WhatsApp integration tests
├── docs/
│   ├── docker-setup.md          # n8n Docker setup guide
│   └── todo.md                  # Project tasks
├── requirements.txt             # Python dependencies
├── .env                         # API keys (not in git)
└── .gitignore
```

## Prerequisites

- Raspberry Pi 5 (or any Linux machine)
- Python 3.11+
- Node.js 18+
- Docker (for n8n)
- Google Gemini API key

## Installation

### 1. Clone the repository

```bash
git clone <repo-url>
cd n8n-orchestration
```

### 2. Set up Python environment

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 3. Configure environment variables

```bash
cp .env.example .env
# Edit .env and add your GOOGLE_API_KEY
```

### 4. Set up WhatsApp server

```bash
cd src/whatsapp-server
npm install
npm start
# Scan QR code with WhatsApp to authenticate
```

### 5. Set up n8n (Docker)

```bash
docker run -d --restart unless-stopped \
  --name n8n \
  -p 5678:5678 \
  -e GENERIC_TIMEZONE="Asia/Kolkata" \
  -e TZ="Asia/Kolkata" \
  -v /mnt/nvme/n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

Access n8n at `http://<pi-ip>:5678`

## Usage

### Run the AI agent manually

```bash
cd ~/projects/n8n-orchestration
./venv/bin/python src/agents/simple_agent.py
```

### Test WhatsApp sending

```bash
# Check server health
curl http://localhost:3000/health

# Send a message
curl -X POST http://localhost:3000/send \
  -H "Content-Type: application/json" \
  -d '{"phone": "919876543210", "message": "Hello!"}'

# List groups
curl http://localhost:3000/groups
```

### Run tests

```bash
# Test prompt loading
./venv/bin/python tests/test_prompts.py

# Test WhatsApp API
./venv/bin/python tests/test_whatsapp.py --health
```

## API Endpoints (WhatsApp Server)

| Endpoint | Method | Body | Description |
|----------|--------|------|-------------|
| `/health` | GET | - | Check connection status |
| `/send` | POST | `{ phone, message }` | Send to individual |
| `/send-group` | POST | `{ groupId, message }` | Send to group |
| `/groups` | GET | - | List all groups |

## n8n Workflow Configuration

### SSH Node (Google Gemini API Call)

```bash
cd /home/smasetty/projects/n8n-orchestration && ./venv/bin/python src/agents/simple_agent.py
```

### Code Node (Parse Script Output)

```javascript
const output = JSON.parse($input.first().json.stdout);

return {
  success: output.success,
  message: output.message,
  recipients: output.recipients,
  group_ids: output.group_ids,
  sources: output.sources,
  error: output.error
};
```

### HTTP Request Node (Send-WhatsApp)

- **Method**: POST
- **URL**: `http://localhost:3000/send`
- **Body**:
```json
{
  "phone": "{{ $json.recipients[0] }}",
  "message": "{{ $json.message }}"
}
```

## Prompt Management

Prompts are stored as YAML files in `prompts/events/`:

```yaml
name: hyderabad_events
version: "1.0.0"

config:
  temperature: 0.3
  thinking_budget: -1

system_prompt: |
  You are a helpful event assistant...

user_prompt: |
  Find family-friendly events between {start_date} and {end_date}...
```

### Load and use prompts

```python
from prompts import load_prompt

prompt = load_prompt("events/hyderabad_v1.yaml")
rendered = prompt.render(start_date="Feb 22, 2026", end_date="Mar 04, 2026")
```

## Services (systemd)

### WhatsApp Server

```bash
sudo systemctl status whatsapp-server
sudo systemctl restart whatsapp-server
sudo journalctl -u whatsapp-server -f
```

## Technologies

| Component | Technology |
|-----------|------------|
| Orchestration | n8n (Docker) |
| AI | Google Gemini 2.5 Flash |
| Search Grounding | Google Search API |
| WhatsApp | Baileys (Node.js) |
| Scripts | Python 3.11 |
| Prompt Storage | YAML |

## License

MIT
