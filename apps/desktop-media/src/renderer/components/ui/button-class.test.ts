import { describe, expect, it } from "vitest";
import { buttonClass } from "./button-class";

function classes(options?: Parameters<typeof buttonClass>[0]): string[] {
  return buttonClass(options).split(" ");
}

describe("buttonClass", () => {
  it("is a secondary button of the default size without options", () => {
    expect(classes()).toEqual(expect.arrayContaining(["border-border", "bg-transparent", "h-8", "px-3"]));
    expect(buttonClass()).toBe(buttonClass({ variant: "secondary", size: "default" }));
  });

  it("has a look for each variant", () => {
    expect(classes({ variant: "primary" })).toEqual(
      expect.arrayContaining(["bg-primary", "text-primary-foreground", "border-transparent"]),
    );
    expect(classes({ variant: "ghost" })).toEqual(
      expect.arrayContaining(["border-transparent", "text-muted-foreground", "hover:bg-accent"]),
    );
    expect(classes({ variant: "danger" })).toEqual(expect.arrayContaining(["border-destructive", "text-destructive"]));
  });

  it("replaces the colors when selected", () => {
    const selected = classes({ variant: "ghost", size: "icon", selected: true });
    expect(selected).toEqual(expect.arrayContaining(["bg-tint", "text-primary", "hover:bg-tint", "size-8"]));
    expect(selected).not.toContain("bg-transparent");
    expect(selected).not.toContain("text-muted-foreground");
    expect(selected).not.toContain("hover:bg-accent");
  });

  it("lets className win", () => {
    const result = classes({ size: "sm", className: "h-5 justify-start" });
    expect(result).toEqual(expect.arrayContaining(["h-5", "justify-start", "text-xs"]));
    expect(result).not.toContain("h-7");
    expect(result).not.toContain("justify-center");
    expect(result).not.toContain("text-sm");
  });
});
