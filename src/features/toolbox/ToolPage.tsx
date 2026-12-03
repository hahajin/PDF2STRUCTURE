// Page shell for a tool: a slim header with a way back, then the tool itself.
// Styled with the portable spreadsheet-ui classes, not with Tailwind.

import { Suspense } from 'react';
import { useLocation, useRoute } from 'wouter';
import { ArrowLeft } from 'lucide-react';

import { getTool } from './toolRegistry';

export default function ToolPage() {
  const [, params] = useRoute('/tools/:toolId');
  const [, navigate] = useLocation();
  const tool = getTool(params?.toolId);

  return (
    <div className="sx-page">
      <header className="sx-page-header">
        <button
          type="button"
          className="sx-btn"
          onClick={() => navigate('/projects')}
          title="Back to the project list"
        >
          <ArrowLeft size={13} />
          Projects
        </button>
        <h1 className="sx-page-title">{tool ? tool.title : 'Tool not found'}</h1>
        {tool && <span className="sx-page-subtitle">Toolbox</span>}
      </header>

      <main className="sx-page-body sx-root">
        {tool ? (
          <Suspense fallback={<p className="sx-note">Loading…</p>}>
            <tool.component />
          </Suspense>
        ) : (
          <p className="sx-note sx-error">
            There is no tool called “{params?.toolId}”. Go back and pick one from the toolbox.
          </p>
        )}
      </main>
    </div>
  );
}
