# Plan: n8n Event Notification System for Hyderabad

Automated daily workflow on Raspberry Pi 5 that uses Google Gemini API with Search grounding to find kid-friendly events in Hyderabad, India, and sends notifications via messaging app (Telegram or WhatsApp - to be decided later).

## Architecture Overview

```
[Schedule Trigger: Daily 9 AM IST]
    ↓
[HTTP Request: Gemini API with Google Search Grounding]
    ↓
[Code Node: Parse & Format Events]
    ↓
[Messaging Node: Telegram or WhatsApp (TBD)]
```

## Steps

1. **Set up n8n on Raspberry Pi 5**: Install Docker on Ubuntu, create data directory on NVME SSD at `/mnt/nvme/n8n_data`, run n8n container with timezone `Asia/Kolkata`, access workflow UI from Windows browser at `http://<pi5-ip>:5678`.

2. **Configure Google Gemini API credentials**: Obtain API key from Google AI Studio (https://aistudio.google.com/apikey), store as n8n credential, use `gemini-2.5-flash` model with Google Search grounding enabled for real-time event data.

3. **Build Gemini API request with search grounding**: Create HTTP Request node to POST to `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`, include `tools: [{ google_search: {} }]` in request body, craft prompt for kid-friendly events in Hyderabad.

4. **Create data transformation logic**: Add Code node to parse Gemini response, extract event details from `groundingMetadata`, format message with event names, venues, times, and source links.

5. **Configure messaging integration (TBD)**: Choose between Telegram (official API, free, native n8n node) or WhatsApp (official Meta API with costs, or unofficial Whapi.cloud with risks), add appropriate node and credentials.

6. **Set up scheduling and error handling**: Configure Schedule Trigger for daily 9 AM IST execution, add Error Trigger node for failure notifications, test end-to-end workflow before activating.

## Technical Details

### n8n Docker Command

```bash
docker volume create n8n_data

docker run -d --restart unless-stopped \
  --name n8n \
  -p 5678:5678 \
  -e GENERIC_TIMEZONE="Asia/Kolkata" \
  -e TZ="Asia/Kolkata" \
  -v /mnt/nvme/n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

### Gemini API Request Structure

```json
{
  "contents": [{
    "parts": [{
      "text": "Find upcoming kid-friendly and family events happening in Hyderabad, India this week. Include educational activities, recreational events, workshops, and entertainment suitable for children. For each event provide: name, venue, date/time, age range, and booking link if available."
    }]
  }],
  "tools": [{
    "google_search": {}
  }]
}
```

## Messaging Options Comparison

| Feature | Telegram | WhatsApp (Official) | WhatsApp (Whapi.cloud) |
|---------|----------|---------------------|------------------------|
| Official API | ✅ Yes | ✅ Yes | ❌ No |
| n8n Native Node | ✅ Yes | ✅ Yes | ❌ HTTP only |
| Cost | Free | Per-message charges | Free tier (5 convos/month) |
| Account Risk | None | None | Ban possible |
| Setup Complexity | Simple | Requires Meta verification | Simple |
| Privacy | Good | Good | Third-party routing |

## Decisions Pending

1. **Messaging platform**: Telegram vs WhatsApp - to be decided based on personal preference and usage patterns
2. **Event scope**: Kids-only events or broader family-friendly events
3. **Frequency**: Daily digest vs weekly summary
4. **Additional recipients**: Personal only or shareable channel/group

## Prerequisites

- Raspberry Pi 5 with Ubuntu and NVME SSD mounted
- Docker installed on Pi5
- Google account with Gemini API access (Pro account available)
- Windows machine on same network for n8n UI access
- Telegram or WhatsApp account (based on final decision)
