import { describe, it, expect, beforeAll } from "vitest";
import { render } from "@testing-library/react";
import React from "react";
import { ChartContainer, ChartConfig } from "../components/ui/chart";

beforeAll(() => {
  global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("ChartContainer Style Sanitization", () => {
  it("should render safe CSS variables correctly", () => {
    const config: ChartConfig = {
      desktop: {
        label: "Desktop",
        color: "#ff0000",
      },
      mobile: {
        label: "Mobile",
        color: "rgb(0, 0, 255)",
      },
    };

    const { container } = render(
      <ChartContainer id="test-id" config={config}>
        <div>Chart Content</div>
      </ChartContainer>
    );

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).not.toBeNull();

    expect(wrapper.style.getPropertyValue("--color-desktop")).toBe("#ff0000");
    expect(wrapper.style.getPropertyValue("--color-mobile")).toBe("rgb(0, 0, 255)");
  });

  it("should sanitize malicious characters in config key", () => {
    const config: ChartConfig = {
      "desktop</style><script>": {
        label: "Desktop",
        color: "blue",
      },
    };

    const { container } = render(
      <ChartContainer id="test-id" config={config}>
        <div>Chart Content</div>
      </ChartContainer>
    );

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).not.toBeNull();

    // The script tag and angle brackets should be stripped from the key/property name
    expect(wrapper.style.getPropertyValue("--color-desktopstylescript")).toBe("blue");
    expect(wrapper.style.getPropertyValue("--color-desktop</style><script>")).toBe("");
  });

  it("should filter out unsafe color values that try to break out of style context", () => {
    const config: ChartConfig = {
      desktop: {
        label: "Desktop",
        color: "red; } </style><script>alert('XSS')</script>",
      },
      mobile: {
        label: "Mobile",
        color: "hsl(120, 100%, 50%)",
      },
    };

    const { container } = render(
      <ChartContainer id="test-id" config={config}>
        <div>Chart Content</div>
      </ChartContainer>
    );

    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).not.toBeNull();

    // The malicious color should be completely ignored/filtered out
    expect(wrapper.style.getPropertyValue("--color-desktop")).toBe("");

    // The safe color should still render
    expect(wrapper.style.getPropertyValue("--color-mobile")).toBe("hsl(120, 100%, 50%)");
  });
});
