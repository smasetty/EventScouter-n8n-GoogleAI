"""
N8N output formatter — structures data as JSON for n8n to parse from stdout.
"""

import json
from datetime import datetime
from typing import Any, Dict, List, Optional


class N8NOutput:
    """Formats output as JSON for n8n to capture from stdout."""

    def __init__(
        self,
        message: str,
        success: bool = True,
        recipients: Optional[List[str]] = None,
        group_ids: Optional[List[str]] = None,
        sources: Optional[List[Dict[str, Any]]] = None,
        error: Optional[str] = None,
    ):
        self.message = message
        self.success = success
        self.recipients = recipients or []
        self.group_ids = group_ids or []
        self.sources = sources or []
        self.error = error
        self.timestamp = datetime.now().isoformat()

    def to_json(self) -> str:
        """
        Output as JSON string - THIS IS WHAT N8N READS.

        Example output:
        {
            "success": true,
            "message": "🎉 *Weekend Events*\\n\\n• *Event Name*...",
            "recipients": ["919876543210"],
            "group_ids": ["123456789@g.us"],
            "sources": [{"title": "EventBrite", "uri": "https://..."}],
            "timestamp": "2026-02-21T10:30:00"
        }
        """
        return json.dumps({
            "success": self.success,
            "message": self.message,
            "recipients": self.recipients,
            "group_ids": self.group_ids,
            "sources": self.sources,
            "error": self.error,
            "timestamp": self.timestamp,
        })

    def print_for_n8n(self) -> None:
        """
        Print JSON to stdout for n8n to capture.

        IMPORTANT: This must be the ONLY print statement when running in n8n mode.
        Any other prints (debug, errors) will break JSON parsing.
        """
        print(self.to_json())
