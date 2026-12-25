"use client";

import { useId, useMemo, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { focusTabByKey } from "./tab-keyboard";
import { IconX } from "./viewer-icons";

export interface PhotoWithInfoTab {
  id: string;
  label: string;
  badgeCount?: number;
  content: ReactNode;
}

export interface PhotoWithInfoPanelProps {
  imageUrl?: string;
  imageAlt?: string;
  tabs: PhotoWithInfoTab[];
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
  renderPhotoPane?: () => ReactNode;
  /** When set, an icon button is shown at the end of the tab row to dismiss the panel. */
  onClosePanel?: () => void;
}

const styles: Record<string, CSSProperties> = {
  root: {
    width: "100%",
    height: "100%",
    display: "flex",
    background: "hsl(var(--sidebar-background, 0 0% 3.9%) / 1)",
    color: "hsl(var(--foreground, 0 0% 98%) / 1)",
  },
  photoPane: {
    width: "60%",
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "hsl(var(--sidebar-background, 0 0% 3.9%) / 1)",
  },
  image: {
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
  },
  sidePane: {
    width: "40%",
    borderLeft: "1px solid hsl(var(--border, 0 0% 14.9%) / 1)",
    background: "hsl(var(--card, 0 0% 3.9%))",
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  tabsHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: "0 12px 0 16px",
    borderBottom: "1px solid hsl(var(--border, 0 0% 14.9%) / 1)",
  },
  tabs: {
    display: "flex",
    gap: 20,
    minWidth: 0,
    // The line of the active tab lies on the line of the header.
    marginBottom: -1,
  },
  closePanelButton: {
    flexShrink: 0,
    width: 32,
    height: 32,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "none",
    borderRadius: 6,
    background: "transparent",
    color: "hsl(var(--muted-foreground, 0 0% 63.9%) / 1)",
    padding: 0,
    cursor: "pointer",
  },
  tabButton: {
    border: "none",
    borderBottom: "2px solid transparent",
    borderRadius: 0,
    background: "transparent",
    color: "hsl(var(--muted-foreground, 0 0% 63.9%) / 1)",
    height: 48,
    padding: 0,
    fontSize: 14,
    whiteSpace: "nowrap",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    cursor: "pointer",
  },
  tabButtonActive: {
    borderBottom: "2px solid hsl(var(--highlight, 214 100% 50%))",
    color: "hsl(var(--foreground, 0 0% 98%))",
    fontWeight: 600,
  },
  tabBadge: {
    color: "hsl(var(--muted-foreground, 0 0% 63.9%))",
    fontSize: 12,
    fontWeight: 400,
  },
  content: {
    padding: 16,
    overflow: "auto",
    flex: 1,
  },
};

export function PhotoWithInfoPanel({
  imageUrl,
  imageAlt,
  tabs,
  activeTabId,
  onTabChange,
  renderPhotoPane,
  onClosePanel,
}: PhotoWithInfoPanelProps): ReactElement {
  const panelId = useId();
  const firstTabId = tabs[0]?.id ?? "info";
  const [internalActive, setInternalActive] = useState<string>(firstTabId);
  const resolvedActiveTab = activeTabId ?? internalActive;

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === resolvedActiveTab) ?? tabs[0] ?? null,
    [tabs, resolvedActiveTab],
  );

  const selectTab = (nextTabId: string) => {
    if (!activeTabId) {
      setInternalActive(nextTabId);
    }
    onTabChange?.(nextTabId);
  };

  return (
    <div style={styles.root}>
      <div style={styles.photoPane}>
        {renderPhotoPane ? (
          renderPhotoPane()
        ) : imageUrl ? (
          <img src={imageUrl} alt={imageAlt ?? "Photo"} style={styles.image} />
        ) : (
          <div />
        )}
      </div>
      <div style={styles.sidePane}>
        <div style={styles.tabsHeader}>
          <div
            role="tablist"
            aria-label="Info panel"
            style={styles.tabs}
            onKeyDown={(event) => {
              const next = tabs[focusTabByKey(event) ?? -1];
              if (next) selectTab(next.id);
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`${panelId}-${tab.id}`}
                aria-selected={activeTab === tab}
                aria-controls={activeTab === tab ? panelId : undefined}
                tabIndex={activeTab === tab ? 0 : -1}
                className="hover:!text-foreground"
                onClick={(event) => {
                  selectTab(tab.id);
                  // After a mouse click the arrow keys keep moving between photos, not tabs.
                  if (event.detail > 0) event.currentTarget.blur();
                }}
                style={{
                  ...styles.tabButton,
                  ...(activeTab === tab ? styles.tabButtonActive : {}),
                }}
              >
                <span>{tab.label}</span>
                {typeof tab.badgeCount === "number" ? (
                  <span style={styles.tabBadge}>{tab.badgeCount}</span>
                ) : null}
              </button>
            ))}
          </div>
          {onClosePanel ? (
            <button
              type="button"
              style={styles.closePanelButton}
              className="hover:!bg-accent hover:!text-foreground"
              onClick={onClosePanel}
              title="Close info panel"
              aria-label="Close info panel"
            >
              <IconX />
            </button>
          ) : null}
        </div>
        <div
          role="tabpanel"
          id={panelId}
          aria-labelledby={activeTab ? `${panelId}-${activeTab.id}` : undefined}
          style={styles.content}
        >
          {activeTab?.content ?? null}
        </div>
      </div>
    </div>
  );
}
