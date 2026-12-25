import type { ReactElement } from "react";
import { buttonClass } from "../ui/button-class";
import type { GuidedContentBlock as GuidedContentBlockModel } from "./guided-slide-types";

export function GuidedContentBlockView({
  title,
  body,
  listItems,
  actionLinks,
  externalUrl,
  onActionLink,
}: GuidedContentBlockModel & {
  onActionLink?: (actionId: string) => void;
}): ReactElement {
  const showTitle = title.trim().length > 0;
  const showBody = body.trim().length > 0;
  const trimmedUrl = externalUrl?.trim() ?? "";
  const showUrl = trimmedUrl.length > 0;

  return (
    <section className="flex flex-col gap-2">
      {showTitle ? (
        <h2 className="m-0 text-lg font-semibold text-foreground">{title}</h2>
      ) : null}
      {showBody ? (
        <p className="m-0 whitespace-pre-line text-base leading-7 text-muted-foreground">
          {body}
        </p>
      ) : null}
      {showUrl ? (
        <p className="m-0 text-base">
          <a
            href={trimmedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all font-mono text-primary underline-offset-2 hover:underline"
          >
            {trimmedUrl}
          </a>
        </p>
      ) : null}
      {listItems != null && listItems.length > 0 ? (
        <ul className="m-0 list-none space-y-2 pl-0 text-base leading-7 text-foreground">
          {listItems.map((item) => (
            <li
              key={item}
              className="relative pl-5 before:absolute before:left-0 before:top-[9px] before:size-1.5 before:rounded-full before:bg-highlight"
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      {actionLinks != null && actionLinks.length > 0 && onActionLink ? (
        <div className="flex flex-wrap gap-2">
          {actionLinks.map((link) => (
            <button
              key={link.actionId}
              type="button"
              className={buttonClass()}
              onClick={() => onActionLink(link.actionId)}
            >
              {link.label}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
