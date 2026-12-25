# P2: `@emk/app-nav` 0.1.1

Master plan: [master-plan.md](./master-plan.md) · Status: merged, waits for the release tag

## Context

`@emk/app-nav` 0.1.0 cannot be used by an app that is loaded from a file: it stores its layout only in cookies, which are silently dropped there. It also has no place for an app's own content below a destination, and a fixed panel width, page width and title. This phase adds these as options.

- **Code repository**: `C:/EMK-Dev/worktrees/shared-packages-app-nav`, branch `feat/app-nav-host-options`, base `main`. All paths below are relative to `packages/app-nav/` there, unless they start with `/`, which is the root of that repository. Dependencies are installed.
- **Rules**: `/AGENTS.md` and `AGENTS.md` of the package. Read both first.
- **That repository is public.** Code, tests, docs, commit messages and the pull request never name the app or the repository that needs this, nor this plan. Write "an app that is loaded from a file". Test data is neutral: "Library", "Shelf list", "Reports".
- **Everything is optional.** An app that uses none of the additions gets the behaviour, the cookies, the HTML and the classes of 0.1.0. No existing test changes its assertions.
- **Limits**: 200 code lines in `.ts`, 300 in `.tsx`. After adding a file, run `pnpm sync:exports` and commit `package.json` with it.
- **Check for every step**: `pnpm check` in the repository root passes before the commit. The tests print "Not implemented: navigation" from jsdom. That is normal.
- **Commit**: `<step id>: <what changed>`, the body says why.
- **Pull request** into `main`. Title: "Add content below a destination and layout storage by the app to @emk/app-nav (0.1.1)". Body: Summary and Test plan, as in the merged pull requests of that repository.

## Design

### Public additions

```ts
// AppShellProps (panel/app-shell.tsx)
/** Stores the layout in place of the cookies. Gets all values after each change. Cookies are written when omitted. */
writePreferences?: (preferences: SidebarPreferences) => void;
/** Width of the full panel as a CSS length, such as "20rem". 16rem when omitted. */
panelWidth?: string;
/** The page takes the whole width beside the panel. Without it, the page is at most 120rem wide and centered. */
fullWidthPage?: boolean;
/** The title in the header. The label of the active destination when omitted or empty. */
pageTitle?: string;

// panel/app-panel-types.ts
/** The app's own content below a destination, such as a tree. */
export interface AppPanelContent {
  body: ReactNode;
  defaultExpanded?: boolean;   // false when omitted
  expandLabel?: string;        // "Expand" when omitted, goes before the label of the destination
  collapseLabel?: string;      // "Collapse" when omitted
}
// AppPanelDestination
content?: AppPanelContent;
// AppPanelSectionState, both optional
readContentExpanded?: (profileId: string, destinationId: string) => boolean | undefined;
writeContentExpanded?: (profileId: string, destinationId: string, expanded: boolean) => void;
// AppPanelBrand
/** The address is a page of this app, so the click goes through `Link`. A plain anchor when omitted. */
inApp?: boolean;

// panel/use-app-panel-item-select.ts, exported from index.ts
export function useAppPanelItemSelect(): () => void;
```

`index.ts` also exports the type `AppPanelContent`.

### Storage

- `storagePrefix` stays a required prop, also with `writePreferences`, which does not use it. Making it optional could let two apps on one host share cookies without notice.
- With `writePreferences`, the panel writes no cookie. It calls the function wherever 0.1.0 writes a cookie: layout, shown or hidden, float, close on click, left-edge button. It never calls it on the first render, for the temporary width of icons only through the border, or for the sheet of a narrow screen. It can pass values that are already stored, as the cookies do.
- The function gets a complete `SidebarPreferences`. The current values are in a ref, so two changes before one render do not lose the first.
- The panel keeps the latest function in a ref. An app often passes a new function on each render, and the callbacks of the panel must stay stable: `useEscapeToHide` sets up its listeners again when `hide` changes, and forgets then that a menu was open.
- Without the function, each change writes the same cookies as in 0.1.0 and no other.

### Expand state of the content

The panel owns it, with the rule that sections already have. One rule for both:

| Event | Result |
|---|---|
| First render | `readContentExpanded`, else `defaultExpanded`, else folded |
| The destination is active | Unfolded, without a write |
| The person folds or unfolds it with the toggle | Stored with `writeContentExpanded`. Folding also wins over "active" |
| The person selects the destination | Unfolded, also after it was folded, without a write |
| Another destination becomes active | Back to the stored choice |

- "Active" means this destination itself, not a row in its child list.
- Folded content is not rendered, so a large tree costs nothing. Its own React state is lost then. The app keeps what must stay, outside of the content.
- Content that is hidden by icons only or by a hidden panel stays rendered, so it keeps its state.
- Folding a section removes its destinations, as in 0.1.0. After that, the content starts again from the stored choice.
- A disabled destination shows neither toggle nor content. A row of a child list has no content. With `children` and `content`, the list is above the content, and the toggle folds only the content.

### The row

- The toggle is a `SidebarMenuAction` with a `ChevronDown`, turned with `-rotate-90` when folded, always visible, at the right end. It is a sibling of the link, not inside it.
- `trailingAction` stays and moves left of the toggle: `right-12 md:right-7`. The larger distance on a narrow screen keeps the enlarged touch areas apart. DOM and tab order: link, trailing action, toggle.
- The link keeps free space for both: `group-has-data-[sidebar=menu-action]/menu-item:pr-20 md:group-has-data-[sidebar=menu-action]/menu-item:pr-14`. Only when both exist. A plain `pr-14` would lose against the `group-has-…:pr-8` of the button (tested). With the toggle alone, `pr-8` is enough.
- Accessibility: `aria-expanded`, `aria-controls` with the id of the content, and the name `Collapse Library` or `Expand Library`, as in `SectionHeading`.
- The content is its own `<li>` after the row (and after the child list), so a pointer in the content does not show the trailing action. The `<li>` is always rendered, with `hidden` when folded, so `aria-controls` always has a target. Inside is `<div id role="group" aria-label={destination.label}>`.
- In icons only, the `<li>` is hidden with `group-data-[collapsible=icon]:hidden`. The toggle and the trailing action are hidden there already.

### Scrolling

The panel (`SidebarContent`, `overflow-auto` in both directions) is the only scroll area. The content wrapper has no `overflow` class and no padding. So wide content scrolls the panel sideways, the scrollbar stays at the bottom of the panel, and `sticky` in the content sticks to the edge of the panel. An app that wants something else brings its own scroll area inside the body.

### Panel modes

| Mode | Selecting a destination with content | A click inside the content |
|---|---|---|
| Expanded | Unfolds the content | Nothing |
| Icons only, rail | Widens the panel for now (`iconExpanded`, not stored) and unfolds the content | Not visible |
| Icons only, widened | Stays wide | Nothing |
| "Close on item click" or floating | Hides the panel, as any destination. The choice of the person wins | Nothing |
| Sheet of a narrow screen | Closes the sheet, as any destination | Nothing |

The panel cannot know which click in the content chooses something and which only unfolds a branch. So no click there changes the panel. When the person chooses an item, the content calls the function from `useAppPanelItemSelect()`, which does what a click on a normal destination does. It works only in a component that is rendered below `AppShell`, so inside `body`.

`onDestinationClick` keeps its signature. A second function, `onContentDestinationClick`, holds the new rule: an optional argument would become true when an app passes `onDestinationClick` as a click handler.

## Steps

### [x] P2.1 The app can store the layout itself
- Files:
  - `panel/sidebar-cookies.ts` (change): add `writeSidebarChange(prefix: string, change: Partial<SidebarPreferences>): void`. It writes one cookie for each key in `change` whose value is not `undefined`, from a map of keys to cookie names. The four existing write functions stay exported and call it.
  - `panel/use-preference-store.ts` (create, `"use client"`): `usePreferenceStore(input: { storagePrefix: string; initialPreferences: SidebarPreferences; writePreferences?: (preferences: SidebarPreferences) => void }): (change: Partial<SidebarPreferences>) => void`. It holds the current values and the latest writer in refs, as in Design. Write the ref of the writer in an effect: the lint rules forbid it during render. The returned function changes only with `storagePrefix`.
  - `panel/use-sidebar-style.tsx` (change): `SidebarStyleProvider` takes `writePreferences` and stores every change through the hook.
  - `panel/app-shell.tsx` (change): the prop `writePreferences`, passed to the provider and left out of the props of `PanelFrame`.
  - `package.json`: `pnpm sync:exports`.
- Tests:
  - `panel/sidebar-cookies.test.ts`: `writeSidebarChange` writes only the keys of the change, and writes `false`.
  - `panel/stored-preferences.test.tsx` (create), with `AppShell` and a prefix that no other test uses:
    - without a writer: hide the panel, then check the cookies of layout and visible, and that no other cookie of the prefix exists
    - with a writer, for each of: hide with the border, pick "Icons only", check "Close on item click", "Float over the page", "Left-edge button": the last call has all five values, and `document.cookie` has no name with the prefix
    - two changes one after the other: the second call holds the first change too
    - values that the panel does not change, such as a given `edgeReveal: true`, come back unchanged
    - no call on the first render, for widening the rail with the border, or for `Ctrl+B` on a narrow screen
    - a rerender with another function: only the new one is called
- Docs: none, see P2.5.
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P2.2a Content below a destination
- Files:
  - `panel/app-panel-types.ts` (change): `AppPanelContent`, `content`, `readContentExpanded`, `writeContentExpanded`, as in Design.
  - `panel/use-expanded.ts` (create, `"use client"`): the rule of `useSectionExpanded`, for both. `useExpanded(input: { readStored: () => boolean | undefined; writeStored: (expanded: boolean) => void; defaultExpanded: boolean; activeDestinationId?: string }): { expanded: boolean; toggle: () => void; showActive: () => void }`. `readStored` runs once, for the first state. `showActive` forgets that the active visit was folded, and writes nothing.
  - `panel/use-section-expanded.ts` (change): calls `useExpanded`. Same input, and still returns only `expanded` and `toggle`.
  - `panel/use-content-expanded.ts` (create, `"use client"`): `useContentExpanded(input: { sectionState?: AppPanelSectionState; profileId: string; destination: AppPanelDestination; active: boolean })`, with the result of `useExpanded`.
  - `panel/destination-row.tsx` (create, `"use client"`): `DestinationRow({ destination, activeDestinationId, searchQuery, profileId, sectionState })` renders `NavItem`, then `DestinationChildren`, then the `<li>` with the content. It always calls the hook, so a destination that gets content later keeps its link and its focus. The id comes from `useId`.
  - `panel/nav-section.tsx` (change): renders `DestinationRow` in place of the `Fragment`.
  - `panel/nav-item.tsx` (change): optional prop `contentToggle?: NavItemContentToggle` with `{ contentId: string; expanded: boolean; expandLabel?: string; collapseLabel?: string; onToggle: () => void; onSelect: () => void }`. It draws the toggle and moves the trailing action. A click on the link calls `onSelect` first, then does what it does today. Use `cn` for the classes.
  - `index.ts` (change): export the type `AppPanelContent`.
  - `package.json`: `pnpm sync:exports`.
- Tests:
  - `panel/use-content-expanded.test.tsx` (create): the stored value wins over `defaultExpanded`; `readContentExpanded` is missing or returns `undefined`; active unfolds without a write; the toggle writes with the ids of profile and destination; folded while active stays folded until `showActive`; back to the stored choice when no longer active; works without `sectionState`.
  - `panel/destination-content.test.tsx` (create), with `NavSection` in a `SidebarStyleProvider`, as in `nav-section.test.tsx`:
    - folded: no body, `aria-expanded="false"`, and the element of `aria-controls` exists and is inside a `hidden` element
    - unfolded: the body is in a group with the label of the destination
    - the toggle does not navigate and does not call the trailing action, and the trailing action does not fold
    - tab order: link, trailing action, toggle
    - trailing action and toggle: the action has `right-12` and `md:right-7`, and the link has the `pr-20` and `md:…pr-14` classes. Trailing action alone: the classes of 0.1.0
    - a click on the active destination unfolds content that was folded
    - own `expandLabel` and `collapseLabel` are in the name of the toggle
    - a disabled destination has no toggle and no body
    - a destination without content has no toggle and no additional `<li>`
    - with `children` and `content`, "Browse all" is before the body and stays when the content is folded
- Docs: none, see P2.5.
- Acceptance: `pnpm check` passes, with `use-section-expanded.test.tsx`, `nav-section.test.tsx` and `nav-item.test.tsx` unchanged. `/scripts/package-styles.test.ts` finds a rule for every new class.
- Parallel: no

### [x] P2.2b Content in the modes of the panel
- Files:
  - `panel/use-sidebar-style.tsx` (change): `onContentDestinationClick: () => void` in the context. It hides the panel when `hidesPanelOnDestination` says so. Otherwise it sets `iconExpanded` when the layout is `icon` and the panel is not wide, without storing it. Otherwise it does nothing.
  - `panel/use-app-panel-item-select.ts` (create, `"use client"`): `useAppPanelItemSelect(): () => void` closes the sheet on a narrow screen, else calls `onDestinationClick`. This is today's `closePanel` of `NavItem`.
  - `panel/nav-item.tsx` (change): uses that hook. With `contentToggle` on a wide screen, it calls `onContentDestinationClick` instead.
  - `index.ts` (change): export `useAppPanelItemSelect`.
  - `package.json`: `pnpm sync:exports`.
- Tests: `panel/content-modes.test.tsx` (create), with `AppShell`, `setScreenWidth`, a `Link` that changes `activePath` in state as in `panel-focus.test.tsx`, and content with a plain button and a button that calls the hook. When Radix needs `ResizeObserver` in jsdom, stub it as in `panel-focus.test.tsx`.
  - rail: a click on the destination sets `data-icon-expanded="true"`, shows the body, keeps `data-layout="icon"`, keeps the focus on the link, and does not call `writePreferences`
  - widened rail: a click on a destination with content stays wide, a click on one without content returns to the rail
  - rail with "Close on item click": the panel hides
  - floating: the toggle, the plain button and a right-click in the content keep the panel. The destination hides it
  - "Close on item click", docked: the plain button keeps the panel, the button with the hook hides it
  - widened rail: the button with the hook returns to the rail
  - narrow screen: the toggle and the plain button keep the sheet, the button with the hook closes it, and `writePreferences` is not called
  - content keeps its own state (a text in an input) from wide to the rail and back
  - the hook outside of `AppShell` throws
- Docs: none, see P2.5.
- Acceptance: `pnpm check` passes, with `sidebar-display.test.tsx`, `narrow-screen.test.tsx` and `panel-focus.test.tsx` unchanged.
- Parallel: no

### [x] P2.3 Width of the panel, width of the page, title
- Files:
  - `panel/app-shell.tsx` (change): the props `panelWidth`, `fullWidthPage` and `pageTitle`. With `fullWidthPage`, the page area has neither `mx-auto` nor `max-w-[120rem]`, and keeps its other classes.
  - `panel/use-sidebar-style.tsx` (change): `SidebarStyleProvider` takes `panelWidth` and gives `SidebarProvider` the style `--sidebar-width`. Without `panelWidth` it passes no style at all: a key with `undefined` would remove the default of 16rem.
  - `panel/workspace-header.tsx` (change): the prop `pageTitle`. The title is `pageTitle || label of the active destination || label of the profile`.
- The rail (4.5rem) and the sheet of a narrow screen (18rem) keep their width.
- Tests: `panel/frame-options.test.tsx` (create), with `AppShell`:
  - without options: `--sidebar-width` is `16rem`, the page area has `max-w-[120rem]` and `mx-auto`, the `<h1>` is the label of the active destination
  - `panelWidth="20rem"` sets `--sidebar-width`, and `--sidebar-width-icon` stays `4.5rem`
  - the sheet of a narrow screen keeps `18rem` with `panelWidth`
  - `fullWidthPage` removes both classes and keeps `overflow-auto` and `flex-1`
  - `pageTitle` wins over the active destination, an empty one does not, and there is one `<h1>`
- Docs: none, see P2.5.
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P2.4 The brand can use the link of the app
- Files:
  - `panel/app-panel-types.ts` (change): `inApp` in `AppPanelBrand`.
  - `panel/app-sidebar.tsx` (change): with `inApp`, the brand is the `Link` from `usePanelHost()`, with the same `href`, `title`, classes and text. Without it, `<a>` as today. The brand is not a destination, so its click does not hide the panel. The sheet closes when `activePath` changes, as today.
- Tests: `panel/app-sidebar.test.tsx` (add):
  - with `inApp` and a `Link` of the app, the brand is that link, with `href` and `title`
  - with a `Link` but without `inApp`, the brand is a plain anchor
  - with `inApp` and no `Link`, it is a plain anchor
- Docs: none, see P2.5.
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P2.5 Packed test, docs and version
- Files:
  - `/scripts/packed-packages/fixtures/shared/panel.tsx` (change): a destination "Library" with an icon, a `trailingAction` and `content: { defaultExpanded: true, body: <p>Shelf list</p> }`, and `panelWidth="20rem"` on `AppShell`. The fixture keeps the cookies.
  - `/scripts/packed-packages/run.mjs` (change): add `Shelf list` to `TEXTS`.
  - `package.json` (change): version `0.1.1`.
- Docs:
  - `CHANGELOG.md`: a section `## 0.1.1` at the top. State first that nothing changes for an app that uses none of it, and that it needs `@emk/ui-kit` 0.1.1 or a later 0.1 version. Then one line each: `writePreferences`; `content` with its toggle, `readContentExpanded` and `writeContentExpanded`; `useAppPanelItemSelect`; `panelWidth`, `fullWidthPage` and `pageTitle`; `inApp` of the brand.
  - `README.md`:
    - the install address names `app-nav-v0.1.1` and `emk-app-nav-0.1.1.tgz`
    - the list at the top: content of the app below a destination, and storage in cookies or by the app
    - "Entry points": add `useAppPanelItemSelect`
    - the table of `AppShell`: the four new props. `storagePrefix` is required also with `writePreferences`, which does not use it. `brand`: a plain link, or the link of the app with `inApp`. `sectionState` also reads and writes the content, with the two optional functions. The hint about the first render on the server applies to `readContentExpanded` too
    - a new example "An app that stores the layout itself": for example an app that is loaded from a file, where the browser drops cookies. It reads from `localStorage` before the first render, falls back to `DEFAULT_SIDEBAR_PREFERENCES`, and writes in `writePreferences`
    - a new section "Content below a destination" with a short example and these rules: when it unfolds; folded content is not rendered; a click in it never changes the panel, and `useAppPanelItemSelect` is for the click that chooses an item; the panel scrolls in both directions; in icons only, selecting the destination widens the panel; Escape in a field of the content calls `preventDefault()`, or a floating panel hides; an open menu has `role="menu"` and `data-state="open"`, as Radix menus do, or the click or the key that closes it also hides a floating panel; the panel itself is a Tailwind `group`, so the content names its own groups, such as `group/row`
    - "What a page looks like": the title can come from `pageTitle`
  - `AGENTS.md` of the package:
    - overview: `use-preference-store.ts`, `use-expanded.ts`, `destination-row.tsx`
    - rule 5: with `writePreferences`, no cookie is written
    - a new rule at the end of the list: no click inside the content of an app changes the panel, and the content wrapper has no `overflow` class
- Tests: `pnpm test:packages` with the new fixture.
- Acceptance:
  - `pnpm check && pnpm test:packages` pass.
  - By hand, in a browser: run `pnpm test:packages --keep`. In the `vite` folder that it prints, give "Library" a deep and wide list, set `fullWidthPage`, and start `pnpm exec vite`. Check, in light and dark: the trailing action and the toggle do not overlap each other or a long label, also below 768px; a wide list scrolls the panel sideways; the rail hides the content and a click on "Library" widens it; the page fills a window wider than 1920px. Delete the folder afterwards.
  - The diff against `origin/main`, with the commit messages, names no other app or repository.
- Parallel: no

Not a step for the implementer: the lead merges the pull request, and sets the release tag only after the user confirms it.

## Risks and edge cases

- **`panel/*` is public.** Every file there is an entry point. `onDestinationClick`, `useSectionExpanded`, the write functions of the cookies and the props of `NavItem` keep their meaning.
- **Focus.** When content folds because another destination became active, while the focus is inside it, the focus is lost. Sections do the same today. The usual case does not hit this: choosing an item keeps its destination active.
- **Icons only and folded sections.** The rail shows no icon of a folded section, as in 0.1.0.
- **`pnpm test:packages`** needs the network and has no lockfile. A failure in an unchanged part can come from a new release of Next.js or Vite.

## Deviations from the master plan

1. **Version 0.1.1 instead of 0.2.0** (tag `app-nav-v0.1.1`). All additions are optional, and the rules of the shared repository raise the middle number only for a breaking change. The user approved this on 2026-12-25.
2. **P2.2 is split** into P2.2a (content and toggle) and P2.2b (modes of the panel). One commit would be too large. The scope is the same.
3. **P2.4 is opt-in** (`brand.inApp`). The master plan lets the brand always use the app's `Link`. In 0.1.0 it is documented as always a plain link, and an app can point it at a public site outside its router, so a change without an option could break it. The user approved this on 2026-12-25.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

No blocking findings. All of these are fixed in `648ea94` (P2.fix):

- **Nit**: `defaultExpanded` of content was ignored when a destination got its `content` after the first render. It now counts until there is a choice of the person or a stored one. Sections keep the default of their first render, as in 0.1.0.
- **Nit**: without `pageTitle`, an active destination with an empty label showed the label of the profile. The title is empty again, as in 0.1.0, and the exception is out of the changelog.
- **Nit**: the README said that unfolded content stays rendered, which is true only on a wide screen. It now says that closing the sheet removes the content.
- **Manual check**: the clickable border reached 8px into the panel, over half of a classic scrollbar. It is now only outside of the panel. Checked in Chromium: expanded, icons only and floating.
