import type { ReactElement, ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderMinus,
  LayoutDashboard,
  Loader,
  Pause,
  Play,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import { UI_TEXT } from "../lib/ui-text";
import {
  POPOVER_MENU_ICON_SIZE,
  PopoverMenuCheckbox,
  PopoverMenuItem,
  PopoverMenuLabel,
  PopoverMenuSeparator,
} from "./popover-menu";

export type FolderMenuPage = "root" | "scan" | "ai" | "duplicates";

const START_METADATA_SCAN_TITLE = "Start metadata scan";
const RUN_DUPLICATE_CHECK_TITLE = "Run duplicate check";

export function FolderMenuRootPage({
  isLibraryRoot,
  showDuplicates,
  onOpenDashboard,
  onOpenPage,
  onRemove,
}: {
  isLibraryRoot: boolean;
  showDuplicates: boolean;
  onOpenDashboard: () => void;
  onOpenPage: (page: Exclude<FolderMenuPage, "root">) => void;
  onRemove: () => void;
}): ReactElement {
  return (
    <>
      <MenuActionRow
        label={UI_TEXT.folderMenuDashboard}
        icon={<LayoutDashboard size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
        onClick={onOpenDashboard}
      />
      <MenuDrillRow
        label={UI_TEXT.folderMenuScan}
        icon={<ScanSearch size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
        onOpen={() => onOpenPage("scan")}
      />
      <MenuDrillRow
        label={UI_TEXT.folderMenuAiAnalysis}
        icon={<Sparkles size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
        onOpen={() => onOpenPage("ai")}
      />
      {showDuplicates ? (
        <MenuDrillRow
          label={UI_TEXT.folderMenuDuplicates}
          icon={<Copy size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
          onOpen={() => onOpenPage("duplicates")}
        />
      ) : null}
      {isLibraryRoot ? (
        <>
          <PopoverMenuSeparator />
          <MenuActionRow
            label="Remove (does not delete)"
            icon={<FolderMinus size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
            onClick={onRemove}
          />
        </>
      ) : null}
    </>
  );
}

export function FolderMenuBackButton({
  onBack,
  label = UI_TEXT.folderMenuBack,
}: {
  onBack: () => void;
  label?: string;
}): ReactElement {
  return (
    <>
      <PopoverMenuItem
        label={label}
        onClick={onBack}
        icon={<ChevronLeft size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
      />
      <PopoverMenuSeparator className="mb-3" />
    </>
  );
}

function MenuActionRow({
  label,
  onClick,
  icon,
}: {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}): ReactElement {
  return <PopoverMenuItem label={label} onClick={onClick} icon={icon} />;
}

export function MenuDrillRow({
  label,
  onOpen,
  icon,
}: {
  label: string;
  onOpen: () => void;
  icon?: ReactNode;
}): ReactElement {
  return (
    <PopoverMenuItem
      label={label}
      onClick={onOpen}
      icon={icon}
      trailing={<ChevronRight size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
    />
  );
}

export function MenuCheckboxOption({
  label,
  checked,
  disabled,
  testId,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  testId?: string;
  onChange: (checked: boolean) => void;
}): ReactElement {
  return (
    <PopoverMenuCheckbox
      label={label}
      checked={checked}
      disabled={disabled}
      testId={testId}
      onChange={onChange}
    />
  );
}

export function MenuRunRow({
  label,
  title,
  disabled,
  onRun,
  icon,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onRun: () => void;
  icon: ReactElement;
}): ReactElement {
  return (
    <PopoverMenuItem label={label} title={title} disabled={disabled} onClick={onRun} icon={icon} />
  );
}

export function ScanMenuPage({
  folderPath,
  isMetadataScanRunning,
  includeSubfolders,
  onIncludeSubfoldersChange,
  onStart,
  onCancel,
}: {
  folderPath: string;
  isMetadataScanRunning: boolean;
  includeSubfolders: boolean;
  onIncludeSubfoldersChange: (includeSubfolders: boolean) => void;
  onStart: () => void;
  onCancel: () => void;
}): ReactElement {
  const title = isMetadataScanRunning ? UI_TEXT.cancelScan : START_METADATA_SCAN_TITLE;
  return (
    <>
      <MenuRunRow
        label={isMetadataScanRunning ? UI_TEXT.cancelScan : UI_TEXT.folderMenuStart}
        title={title}
        disabled={!folderPath}
        onRun={isMetadataScanRunning ? onCancel : onStart}
        icon={
          isMetadataScanRunning ? (
            <>
              <Loader size={12} className="animate-spin" aria-hidden="true" />
              <Pause size={12} aria-hidden="true" />
            </>
          ) : (
            <Play size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />
          )
        }
      />
      <PopoverMenuLabel>{UI_TEXT.folderMenuSettings}</PopoverMenuLabel>
      <MenuCheckboxOption
        label="Include sub-folders"
        checked={includeSubfolders}
        disabled={isMetadataScanRunning}
        testId="sidebar-metadata-scan-include-subfolders"
        onChange={onIncludeSubfoldersChange}
      />
    </>
  );
}

export function DuplicateMenuPage({
  folderPath,
  includeSubfolders,
  onIncludeSubfoldersChange,
  onRun,
}: {
  folderPath: string;
  includeSubfolders: boolean;
  onIncludeSubfoldersChange: (includeSubfolders: boolean) => void;
  onRun: () => void;
}): ReactElement {
  return (
    <>
      <MenuRunRow
        label={UI_TEXT.folderMenuStart}
        title={RUN_DUPLICATE_CHECK_TITLE}
        disabled={!folderPath}
        onRun={onRun}
        icon={<Play size={POPOVER_MENU_ICON_SIZE} aria-hidden="true" />}
      />
      <PopoverMenuLabel>{UI_TEXT.folderMenuSettings}</PopoverMenuLabel>
      <MenuCheckboxOption
        label="Include sub-folders"
        checked={includeSubfolders}
        onChange={onIncludeSubfoldersChange}
      />
    </>
  );
}
