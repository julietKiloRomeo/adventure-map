import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import App from "../App";

describe("App quick help access", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
      localStorage.setItem("adventure-map/first-run-ack", "1");
    } catch {
      /* jsdom localStorage always present */
    }
  });

  it("shows the quick help overlay when the ? button is tapped", () => {
    render(<App />);

    expect(screen.queryByTestId("first-run-tips")).not.toBeInTheDocument();

    const helpButton = screen.getByRole("button", { name: /help/i });
    fireEvent.click(helpButton);

    expect(screen.getByTestId("first-run-tips")).toBeInTheDocument();
    const closeButton = screen.getByRole("button", { name: /close help/i });
    fireEvent.click(closeButton);

    expect(screen.queryByTestId("first-run-tips")).not.toBeInTheDocument();
  });
});
