import type { ReactElement } from "react";
import { ArrowLeft, Undo2 } from "lucide-react";
import {
  AlbumDetailActions,
  AlbumListActions,
  SmartAlbumActions,
  type AlbumDetailActionsProps,
  type AlbumListActionsProps,
  type SmartAlbumActionsProps,
} from "./albums/AlbumsHeaderActions";
import { ToolbarIconButton } from "./ToolbarIconButton";
import { buttonClass } from "./ui/button-class";
import { Input } from "./ui/input";
import { PageHeader } from "./ui/page-header";

const ROW_CLASS = "flex min-w-0 items-center gap-2 border-b border-border bg-background px-4 py-2";

interface DesktopAlbumsWorkspaceHeaderProps
  extends SmartAlbumActionsProps, AlbumDetailActionsProps, Omit<AlbumListActionsProps, "onOpenCreate"> {
  showingSmart: boolean;
  showingDetail: boolean;
  showingCreate: boolean;
  /** The open place or year. Null while the list of the smart album is shown. */
  openSmartAlbumTitle: string | null;
  selectedAlbumTitle: string | null;
  onBackToSmartRoot: () => void;
  onModeChange: (mode: "list" | "create" | "detail" | "smart") => void;
  newTitle: string;
  onNewTitleChange: (value: string) => void;
  onCreate: () => void;
  /** A library without albums has no search. The page shows the form for the first album instead. */
  inlineAlbumCreateInListHeader?: boolean;
}

function CreateAlbumRow({
  newTitle,
  onNewTitleChange,
  onCreate,
  onBack,
}: {
  newTitle: string;
  onNewTitleChange: (value: string) => void;
  onCreate: () => void;
  onBack?: () => void;
}): ReactElement {
  return (
    <div className={ROW_CLASS}>
      <div className="flex w-full max-w-xl items-center gap-2">
        {onBack ? (
          <ToolbarIconButton title="Back to albums" onClick={onBack}>
            <Undo2 size={16} aria-hidden="true" />
          </ToolbarIconButton>
        ) : null}
        <Input
          value={newTitle}
          onChange={(event) => onNewTitleChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") onCreate();
          }}
          placeholder="New album title"
          className="h-8 min-w-0 flex-1"
        />
        <button type="button" onClick={onCreate} className={buttonClass({ variant: "primary" })}>
          Create
        </button>
      </div>
    </div>
  );
}

/** Actions of the albums pages in the top bar, and the few rows that stay in the page. */
export function DesktopAlbumsWorkspaceHeader(props: DesktopAlbumsWorkspaceHeaderProps): ReactElement {
  const { newTitle, onNewTitleChange, onCreate, onModeChange } = props;

  if (props.showingSmart) {
    return (
      <>
        <SmartAlbumActions {...props} />
        {props.openSmartAlbumTitle ? (
          <div className={ROW_CLASS}>
            <ToolbarIconButton title="Back to smart albums" onClick={props.onBackToSmartRoot}>
              <ArrowLeft size={16} aria-hidden="true" />
            </ToolbarIconButton>
            <PageHeader level={2} className="min-w-0 flex-1" title={props.openSmartAlbumTitle} />
          </div>
        ) : null}
      </>
    );
  }

  if (props.showingDetail && props.selectedAlbumTitle) return <AlbumDetailActions {...props} />;

  if (props.showingCreate) {
    return (
      <CreateAlbumRow
        newTitle={newTitle}
        onNewTitleChange={onNewTitleChange}
        onCreate={onCreate}
        onBack={() => onModeChange("list")}
      />
    );
  }

  if (props.inlineAlbumCreateInListHeader) {
    return <CreateAlbumRow newTitle={newTitle} onNewTitleChange={onNewTitleChange} onCreate={onCreate} />;
  }

  return (
    <AlbumListActions
      {...props}
      onOpenCreate={() => {
        props.store.getState().selectAlbum(null);
        onModeChange("create");
      }}
    />
  );
}
