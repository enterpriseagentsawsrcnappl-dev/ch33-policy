import { usePrefersReducedMotion } from '../../lib/motion';

/** Animated SVG: caller -> gateway -> OPA -> (executor on allow | 403 on deny). Packets travel only when motion is allowed. */
export function ArchitectureFlow() {
  const reduced = usePrefersReducedMotion();
  const animated = !reduced;
  const allowPath = 'M700 130 C 730 130, 730 58, 760 58';
  const denyPath = 'M700 130 C 730 130, 730 202, 760 202';

  return (
    <svg className={`policy-flow ${animated ? 'animated' : ''}`} viewBox="0 0 960 260" role="img" aria-labelledby="flow-title flow-desc">
      <title id="flow-title">Tool call decision flow</title>
      <desc id="flow-desc">
        A caller sends a tool call to the gateway. The gateway asks OPA for a decision. Allow runs the executor. Deny returns 403.
      </desc>

      <path id="edge-in" className="edge edge-dash" d="M180 130 L250 130" />
      <path id="edge-policy" className="edge edge-dash" d="M430 130 L520 130" />
      <path id="edge-allow" className="edge edge-allow" d={allowPath} />
      <path id="edge-deny" className="edge edge-deny" d={denyPath} />

      <text x="215" y="90" textAnchor="middle" className="sub">1 call</text>
      <text x="475" y="90" textAnchor="middle" className="sub">2 policy input</text>
      <text x="612" y="44" className="edge-label-allow">3a allow</text>
      <text x="612" y="232" className="edge-label-deny">3b deny</text>

      <g className="node">
        <rect x="20" y="100" width="160" height="60" rx="12" />
        <text x="100" y="128" textAnchor="middle">Caller</text>
        <text x="100" y="146" textAnchor="middle" className="sub">X-Tenant-Id, X-User-Id</text>
      </g>
      <g className="node node-accent">
        <rect x="250" y="100" width="180" height="60" rx="12" />
        <text x="340" y="128" textAnchor="middle">Tool gateway</text>
        <text x="340" y="146" textAnchor="middle" className="sub">app/agent.py</text>
      </g>
      <g className="node node-accent">
        <rect x="520" y="100" width="180" height="60" rx="12" />
        <text x="610" y="128" textAnchor="middle">OPA decision point</text>
        <text x="610" y="146" textAnchor="middle" className="sub">platform.authz (Rego)</text>
      </g>
      <g className="node">
        <rect x="760" y="30" width="180" height="56" rx="12" />
        <text x="850" y="54" textAnchor="middle">Executor</text>
        <text x="850" y="72" textAnchor="middle" className="sub">only on allow, never simulate</text>
      </g>
      <g className="node">
        <rect x="760" y="174" width="180" height="56" rx="12" />
        <text x="850" y="198" textAnchor="middle">403 denied</text>
        <text x="850" y="216" textAnchor="middle" className="sub">policy_unavailable on outage</text>
      </g>

      {animated && (
        <>
          <circle r="6" className="packet">
            <animateMotion dur="2.4s" repeatCount="indefinite" path="M180 130 L250 130 L430 130 L520 130 L700 130 C 730 130, 730 58, 760 58" />
          </circle>
          <circle r="6" className="packet packet-deny">
            <animateMotion dur="2.4s" begin="1.2s" repeatCount="indefinite" path="M180 130 L250 130 L430 130 L520 130 L700 130 C 730 130, 730 202, 760 202" />
          </circle>
          <circle r="5" className="packet packet-allow">
            <animateMotion dur="3s" begin="0.6s" repeatCount="indefinite" path="M180 130 L250 130 L430 130 L520 130 L700 130 C 730 130, 730 58, 760 58" />
          </circle>
        </>
      )}
    </svg>
  );
}
