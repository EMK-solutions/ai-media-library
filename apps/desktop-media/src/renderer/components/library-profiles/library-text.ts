import { MAX_LIBRARY_PROFILES } from "../../../shared/library-profiles";

/** Every text of the library UI. */
export const LIBRARY_TEXT = {
  libraries: "Libraries",
  openLibraryLabel: (name: string): string => `Library: ${name}`,
  newLibrary: "New library",
  manage: "Manage libraries",
  loading: "Loading…",
  tryAgain: "Try again",
  limit: `You can have at most ${MAX_LIBRARY_PROFILES} libraries.`,
  noAnswer: "The app did not answer. Try again.",
  createBody: "It has its own folders, albums and people. The app restarts to open it.",
  createConfirm: "Create and open",
  namePlaceholder: "Name, for example Documents",
  nameLabel: "Library name",
  renameTitle: (name: string): string => `Rename “${name}”`,
  rename: "Rename",
  removeTitle: (name: string): string => `Remove “${name}”?`,
  remove: "Remove",
  removeLabel: (name: string): string => `Remove “${name}”`,
  removeBody: "It is hidden, and its files stay on disk. You can restore it in Settings.",
  restoreTitle: (name: string): string => `Restore “${name}”`,
  restore: "Restore",
  switchTitle: (name: string): string => `Open “${name}”?`,
  open: "Open",
  switchBody: "The app restarts.",
  runningWork: "This work is running and will be stopped:",
  moreWork: (count: number): string => `and ${count} more`,
  stopAndOpen: "Stop work and open",
  restarting:
    "The app restarts by itself. If work or file changes are still running, this can take up to two minutes.",
  blockedTitle: "This folder cannot be added",
  blockedByDeletion: "The records of another folder are being deleted. Add this folder afterwards.",
  blockedBody: "A folder can be in one library only.",
  chooseAnother: "Choose another folder",
  close: "Close",
  cardBody: "Each library has its own folders, albums and people.",
  openNow: "Open now",
  removed: "Removed",
  failedTitle: (name?: string): string =>
    name === undefined ? "Could not open the library" : `Could not open the library “${name}”`,
  openOther: (name: string): string => `Open “${name}”`,
  closeMessage: "Close message",
  listFromBackup:
    "The list of libraries was damaged and was loaded from its backup. The last change to it may be missing.",
  settingsDamaged:
    "The settings file was damaged, so all settings are back at their defaults. The app keeps a copy of the file.",
  settingsNotRead:
    "The settings could not be read. Your saved settings and folders are safe, but changes are not saved now. Restart the app.",
  foldersDamaged:
    "The folder list of this library was damaged. Add its folders again. What the app knows about the files is kept.",
  foldersNotSaved:
    "The folder list of this library could not be read, so folder changes are not saved. Restart the app. If that does not help, update it.",
} as const;
