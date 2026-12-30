# Decision states for one tool call

The gateway is a plain decide-then-act step. It has no multi-step workflow state, so it is not a
LangGraph graph. Each call ends in exactly one of these states.

```mermaid
stateDiagram-v2
  [*] --> Unknown : tool name not in catalog
  [*] --> Decide : tool found
  Decide --> Answered : OPA returns a boolean allow
  Decide --> Unavailable : timeout, connection error, HTTP error, bad answer, or client exception
  Unavailable --> Denied : deny with reason policy_unavailable
  Answered --> Allowed : allow is true
  Answered --> Denied : allow is false with reasons
  Allowed --> Simulated : mode is simulate
  Allowed --> Executed : mode is invoke and an executor exists
  Allowed --> NotImplemented : mode is invoke and no executor exists
  Denied --> [*]
  Simulated --> [*]
  Executed --> [*]
  NotImplemented --> [*]
  Unknown --> [*]
```

Only `Executed` runs a tool. Every state after `Decide` writes a decision record first.
