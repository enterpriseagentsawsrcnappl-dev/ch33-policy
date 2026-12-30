import json

from app.aws import CloudWatchDecisionSink


class _StubLogs:
    def __init__(self):
        self.calls = []

    def put_log_events(self, **kwargs):
        self.calls.append(kwargs)
        return {}


def test_cloudwatch_sink_sends_one_json_event_per_decision():
    client = _StubLogs()
    sink = CloudWatchDecisionSink("/policy/decisions", "stream-1", client=client)
    entry = {"tool": "knowledge.search", "decision": "allow", "policy_version": "2026.12.1"}
    sink.emit(entry)
    call = client.calls[0]
    assert call["logGroupName"] == "/policy/decisions"
    assert call["logStreamName"] == "stream-1"
    event = call["logEvents"][0]
    assert isinstance(event["timestamp"], int)
    assert json.loads(event["message"]) == entry
