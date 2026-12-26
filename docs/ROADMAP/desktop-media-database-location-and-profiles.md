# Desktop-media: Database Location and Profiles

Status: Roadmap (partially implemented)

## Scope

This roadmap tracks data-location UX for the desktop-media Electron app.

## Phase 3A (implemented now)

- During Windows installer flow, user can pick a folder for app user data.
- App persists this selection and uses it as Electron `userData` root.
- SQLite DB remains `desktop-media.db` inside that selected folder.
- Settings page shows database location in a read-only section for visibility.

## Named libraries (implemented)

- Named database profiles, called "libraries" in the app (for example: Family, Work, Documents).
- Switching the open library in one app installation, with a safe restart.
- Product behaviour: [Libraries](../PRODUCT-FEATURES/11-settings-and-configuration/05-libraries.md).

## Future extension: custom data folder

Still open (not implemented):

- Allow selecting a different database file/folder from app settings. New libraries are always
  created inside the app data folder.

## Open design questions

- Should profile switch require full app restart in v1? **Answered:** yes. The app restarts.
- Should models/cache paths stay global or be profile-specific? **Answered:** they stay global.
- Should import/export/backup be profile-aware from day one? Open.
