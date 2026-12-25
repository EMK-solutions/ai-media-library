import { useState, type FocusEvent } from "react";

export interface FocusWithin {
  focusWithin: boolean;
  focusProps: {
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
}

/** Whether the keyboard focus is inside an element. A menu that opens in a portal does not count. */
export function useFocusWithin(): FocusWithin {
  const [focusWithin, setFocusWithin] = useState(false);
  return {
    focusWithin,
    focusProps: {
      // React also sends focus events of a portal here, so ask the DOM.
      onFocus: (event) => setFocusWithin(event.currentTarget.contains(event.target)),
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusWithin(false);
      },
    },
  };
}
