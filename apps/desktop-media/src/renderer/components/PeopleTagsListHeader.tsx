import { type ReactElement } from "react";
import { UserPlus } from "lucide-react";
import { buttonClass } from "./ui/button-class";
import { HelpButton } from "./ui/help-button";
import { PageActions } from "./ui/page-actions";
import { RefreshButton } from "./ui/refresh-button";

const UI_TEXT = {
  description:
    "Assigning a person tag to faces detected in images helps group photos in albums, narrow search results, and more.",
  helpAria: "People & faces overview",
  addPersonAria: "Add person",
  refreshAriaLabel:
    "Refresh people list and recompute similar face counts for the current page",
} as const;

export function PeopleTagsListHeader({
  isLoading,
  onRefresh,
  onAddPerson,
  onOpenPeopleModuleHelp,
}: {
  isLoading: boolean;
  onRefresh: () => void;
  onAddPerson: () => void;
  onOpenPeopleModuleHelp: () => void;
}): ReactElement {
  return (
    <>
      <PageActions>
        <HelpButton label={UI_TEXT.helpAria} size="icon" onClick={onOpenPeopleModuleHelp} />
        <button
          type="button"
          onClick={onAddPerson}
          className={buttonClass({ variant: "ghost", size: "icon" })}
          aria-label={UI_TEXT.addPersonAria}
          title={UI_TEXT.addPersonAria}
        >
          <UserPlus className="size-4" aria-hidden />
        </button>
        <RefreshButton label={UI_TEXT.refreshAriaLabel} busy={isLoading} onClick={onRefresh} />
      </PageActions>
      <p className="text-sm text-muted-foreground">{UI_TEXT.description}</p>
    </>
  );
}
