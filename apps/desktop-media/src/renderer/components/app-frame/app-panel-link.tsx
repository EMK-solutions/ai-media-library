import type { ReactElement } from "react";
import type { AppPanelLink, AppPanelLinkProps } from "@emk/app-nav";
import { parseNavigationPath } from "../../lib/navigation-path";
import type { NavigationDestination } from "../../types/navigation-types";

/**
 * The link of the panel. The app has no addresses, so a click never leaves the page or opens a window.
 * Create it once: with a new component, React replaces every link and the focus is lost.
 */
export function createAppPanelLink(openDestination: (destination: NavigationDestination) => void): AppPanelLink {
  return function AppPanelRouterLink({ href, onClick, ...props }: AppPanelLinkProps): ReactElement {
    return (
      <a
        {...props}
        href={href}
        draggable={false}
        onClick={(event) => {
          event.preventDefault();
          onClick?.(event);
          const destination = parseNavigationPath(href);
          if (destination) openDestination(destination);
        }}
        onAuxClick={(event) => event.preventDefault()}
      />
    );
  };
}
