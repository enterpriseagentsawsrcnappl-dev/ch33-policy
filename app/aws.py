"""AWS adapter: decision logs to Amazon CloudWatch Logs.

Used only when POLICY_CLOUDWATCH_LOG_GROUP is set. The log group and stream are created by the
infrastructure code (not here). Tests use an injected stub client; no AWS call is made in tests.
"""

from __future__ import annotations

import json
import time
from typing import Any


class CloudWatchDecisionSink:
    def __init__(self, log_group: str, log_stream: str, region: str = "us-east-1", client: Any = None) -> None:
        if client is None:
            import boto3

            client = boto3.client("logs", region_name=region)
        self._client = client
        self._group = log_group
        self._stream = log_stream

    def emit(self, entry: dict[str, Any]) -> None:
        """Send one decision. The entry holds no personal data: subjects are hashed."""
        self._client.put_log_events(
            logGroupName=self._group,
            logStreamName=self._stream,
            logEvents=[{"timestamp": int(time.time() * 1000), "message": json.dumps(entry, sort_keys=True)}],
        )
