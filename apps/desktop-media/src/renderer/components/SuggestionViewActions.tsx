import type { ReactElement } from "react";
import { CloseViewButton } from "./ui/close-view-button";
import { PageActions } from "./ui/page-actions";

/** Top bar of the image edit suggestions and of the review of wrongly rotated images. */
export function SuggestionViewActions({
  rotationReview,
  onClose,
}: {
  rotationReview: boolean;
  onClose: () => void;
}): ReactElement {
  return (
    <PageActions>
      <CloseViewButton label={rotationReview ? "Close wrongly rotated images" : "Back to photos"} onClick={onClose} />
    </PageActions>
  );
}
