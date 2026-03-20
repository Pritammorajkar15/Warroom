'use client';

interface Props {
  message: string;
}

export default function StakeholderMessages({ message }: Props) {
  if (!message) return null;

  return (
    <div className="wr-panel" style={{ padding: 16 }}>
      <div style={{
        fontSize: 9,
        fontFamily: 'var(--font-jetbrains-mono), monospace',
        color: 'var(--text-muted)',
        letterSpacing: 1.5,
        marginBottom: 10,
      }}>
        STAKEHOLDER MESSAGE
      </div>
      <div style={{
        fontSize: 13,
        color: 'var(--text-secondary)',
        lineHeight: 1.7,
        padding: 12,
        background: 'rgba(4,5,15,0.5)',
        borderRadius: 3,
        border: '1px solid var(--border-default)',
      }}>
        {message}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button className="wr-btn wr-btn--primary" style={{ fontSize: 10, padding: '5px 12px' }}>
          Copy to Slack
        </button>
        <button className="wr-btn" style={{
          fontSize: 10,
          padding: '5px 12px',
          background: 'transparent',
          border: '1px solid var(--border-default)',
          color: 'var(--text-muted)',
        }}>
          Copy to Email
        </button>
      </div>
    </div>
  );
}
