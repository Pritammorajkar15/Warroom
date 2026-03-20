'use client';

import { useEffect, useRef, useState } from 'react';

export type Phase = 'idle' | 'incident' | 'analyzing' | 'ready' | 'deploying' | 'resolved';

interface Props {
  phase: Phase;
  analysis: string;
  stakeholderMessage: string;
  onStakeholderChange: (msg: string) => void;
  onTrigger: () => void;
  onDeploy: () => void;
  onReset: () => void;
  onCreateJira: () => void;
  jiraKey: string | null;
  jiraLoading: boolean;
}

export default function AICommander({
  phase,
  analysis,
  stakeholderMessage,
  onStakeholderChange,
  onTrigger,
  onDeploy,
  onReset,
  onCreateJira,
  jiraKey,
  jiraLoading,
}: Props) {
  const analysisRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (analysisRef.current) {
      analysisRef.current.scrollTop = analysisRef.current.scrollHeight;
    }
  }, [analysis]);

  const handleCopy = () => {
    navigator.clipboard.writeText(stakeholderMessage).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const showBothPanels = phase === 'ready' || phase === 'deploying' || phase === 'resolved';

  return (
    <div className="wr-panel" style={{ padding: '14px 16px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14 }}>◈</span>
          <span style={{
            fontSize: 11,
            fontFamily: 'var(--font-jetbrains-mono), monospace',
            fontWeight: 600,
            letterSpacing: 1.5,
            color: 'var(--text-secondary)',
          }}>
            RESPONSE CENTER
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {phase === 'analyzing' && (
            <span className="wr-badge-blink" style={{
              fontSize: 10,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-amber)',
              background: 'rgba(251,191,36,0.1)',
              padding: '3px 8px',
              borderRadius: 2,
              border: '1px solid rgba(251,191,36,0.2)',
            }}>
              ANALYZING
            </span>
          )}
          {(phase === 'ready' || phase === 'deploying' || phase === 'resolved') && (
            <span style={{
              fontSize: 10,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-green)',
              background: 'rgba(52,211,153,0.1)',
              padding: '3px 8px',
              borderRadius: 2,
              border: '1px solid rgba(52,211,153,0.2)',
            }}>
              ✓ READY
            </span>
          )}

          {/* Action buttons */}
          {phase === 'idle' && (
            <button
              className="wr-btn wr-btn--danger"
              onClick={onTrigger}
              style={{ fontSize: 11, padding: '5px 12px' }}
              title="Simulates a P0 payments outage and runs the full AI response pipeline"
            >
              ⚡ Simulate P0 Incident
            </button>
          )}
          {phase === 'ready' && (
            <>
              {!jiraKey && (
                <button
                  className="wr-btn wr-btn--primary"
                  onClick={onCreateJira}
                  disabled={jiraLoading}
                  style={{ fontSize: 11, padding: '5px 12px' }}
                >
                  {jiraLoading ? 'Creating...' : 'Create Jira'}
                </button>
              )}
              {jiraKey && (
                <span style={{
                  fontSize: 10,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  color: 'var(--accent-indigo)',
                  background: 'rgba(99,102,241,0.1)',
                  padding: '3px 8px',
                  borderRadius: 2,
                }}>
                  {jiraKey}
                </span>
              )}
              <button
                className="wr-btn wr-btn--success"
                onClick={onDeploy}
                style={{ fontSize: 11, padding: '5px 12px' }}
              >
                Mark Resolved
              </button>
            </>
          )}
          {phase === 'resolved' && (
            <button className="wr-btn wr-btn--primary" onClick={onReset} style={{ fontSize: 11, padding: '5px 12px' }}>
              Reset Demo
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {showBothPanels ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

          {/* Left: AI technical analysis */}
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
              <span style={{
                fontSize: 9,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-muted)',
                letterSpacing: 1.5,
              }}>
                AI ROOT CAUSE ANALYSIS
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>for your engineering team</span>
            </div>
            <pre
              ref={analysisRef}
              style={{
                fontSize: 12.5,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-secondary)',
                lineHeight: 1.7,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                background: 'rgba(4,5,15,0.5)',
                padding: 10,
                borderRadius: 3,
                border: '1px solid var(--border-default)',
                maxHeight: 220,
                overflowY: 'auto',
                margin: 0,
              }}
            >
              {analysis}
            </pre>
          </div>

          {/* Right: Stakeholder comms draft */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{
                  fontSize: 9,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  color: 'var(--text-muted)',
                  letterSpacing: 1.5,
                }}>
                  COMMS DRAFT
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>edit &amp; send to management/Slack</span>
              </div>
              <button
                onClick={handleCopy}
                title="Copy to clipboard"
                style={{
                  background: copied ? 'rgba(52,211,153,0.1)' : 'rgba(99,102,241,0.08)',
                  border: `1px solid ${copied ? 'rgba(52,211,153,0.3)' : 'rgba(99,102,241,0.2)'}`,
                  color: copied ? 'var(--accent-green)' : 'var(--accent-indigo-light)',
                  fontSize: 9,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  padding: '2px 8px',
                  borderRadius: 2,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {copied ? '✓ Copied' : '⎘ Copy'}
              </button>
            </div>
            <textarea
              value={stakeholderMessage || 'Generating comms draft...'}
              onChange={(e) => onStakeholderChange(e.target.value)}
              style={{
                width: '100%',
                fontSize: 12.5,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-secondary)',
                lineHeight: 1.7,
                background: 'rgba(4,5,15,0.5)',
                padding: 10,
                borderRadius: 3,
                border: '1px solid var(--border-default)',
                maxHeight: 220,
                height: 220,
                overflowY: 'auto',
                resize: 'none',
                outline: 'none',
                boxSizing: 'border-box',
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.4)'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)'; }}
            />
          </div>
        </div>
      ) : (
        <pre
          ref={analysisRef}
          style={{
            fontSize: 13,
            fontFamily: 'var(--font-jetbrains-mono), monospace',
            color: phase === 'idle' ? 'var(--text-muted)' : 'var(--text-secondary)',
            lineHeight: 1.7,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            background: 'rgba(4,5,15,0.5)',
            padding: 12,
            borderRadius: 3,
            border: '1px solid var(--border-default)',
            minHeight: 60,
            maxHeight: 200,
            overflowY: 'auto',
            margin: 0,
          }}
        >
          {phase === 'idle'
            ? '◈ Awaiting incident — click "Simulate P0 Incident" to run the full AI response pipeline, or connect your app to receive live events'
            : analysis}
          {phase === 'analyzing' && <span className="wr-cursor" />}
        </pre>
      )}
    </div>
  );
}
