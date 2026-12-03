// Toolbox shown on the project list page. Every entry of the tool registry is a
// compact tile that opens the tool's own page.

import { useLocation } from 'wouter';
import { Wrench } from 'lucide-react';

import { TOOLS } from './toolRegistry';

export function Toolbox() {
  const [, navigate] = useLocation();

  return (
    <section className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-medium flex items-center gap-2">
          <Wrench className="w-4 h-4 text-primary" />
          Toolbox
        </h2>
        <span className="text-xs text-muted-foreground">
          {TOOLS.length} {TOOLS.length === 1 ? 'tool' : 'tools'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;

          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => navigate(`/tools/${tool.id}`)}
              className="group flex items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition-all hover:border-primary/40 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10">
                <Icon className="h-4 w-4 text-primary" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{tool.title}</span>
                <span className="block line-clamp-2 text-xs text-muted-foreground">
                  {tool.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
