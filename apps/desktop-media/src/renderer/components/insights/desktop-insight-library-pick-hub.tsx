import type { ReactElement } from "react";
import { FolderOpen } from "lucide-react";
import { PageHeader } from "../ui/page-header";

function libraryRootDisplayName(rootPath: string): string {
  const trimmed = rootPath.trim().replace(/[/\\]+$/, "");
  const parts = trimmed.split(/[/\\]+/).filter((s) => s.length > 0);
  return parts[parts.length - 1] ?? trimmed;
}

export function DesktopInsightLibraryPickHub({
  title,
  emptyMessage,
  libraryRoots,
  onPickLibrary,
}: {
  title: string;
  emptyMessage: string;
  libraryRoots: readonly string[];
  onPickLibrary: (folderPath: string) => void;
}): ReactElement {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-4 md:px-8">
      <PageHeader title={title} />

      {libraryRoots.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        <ul className="grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {libraryRoots.map((rootPath) => (
            <li key={rootPath}>
              <button
                type="button"
                onClick={() => {
                  onPickLibrary(rootPath);
                }}
                title={rootPath}
                className="flex w-full min-w-0 flex-col items-start gap-1 rounded-lg border border-border bg-card px-4 py-3 text-left hover:bg-accent"
              >
                <span className="flex min-w-0 items-center gap-2 text-foreground">
                  <FolderOpen size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 truncate text-sm font-medium">
                    {libraryRootDisplayName(rootPath)}
                  </span>
                </span>
                <span className="line-clamp-2 w-full break-all text-xs text-muted-foreground">{rootPath}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
