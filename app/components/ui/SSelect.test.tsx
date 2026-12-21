import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SSelect } from "./controls";

vi.mock("@shopify/app-bridge-react", () => ({ useAppBridge: () => ({ toast: { show: vi.fn() } }) }));

const OPTIONS = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Bravo" },
  { value: "c", label: "Charlie" },
];

const setup = (props: Partial<Parameters<typeof SSelect<string>>[0]> = {}) => {
  const onChange = vi.fn();
  render(<SSelect label="Letter" value="b" options={OPTIONS} onChange={onChange} {...props} />);
  return { onChange, button: screen.getByRole("button", { name: "Letter" }) };
};

describe("SSelect, as a form field", () => {
  test("shows the field's title above and its details below, with the chosen option on the button", () => {
    setup({ title: "Pack with the badge", details: "Sits under the pack's name.", block: true });
    expect(screen.getByText("Pack with the badge")).toBeInTheDocument();
    expect(screen.getByText("Sits under the pack's name.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Letter" })).toHaveTextContent("Bravo");
  });

  test("a click opens the list, marks the chosen option, and picking one reports it and closes the list", () => {
    const { onChange, button } = setup();
    fireEvent.click(button);
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(options[2]!);
    expect(onChange).toHaveBeenCalledWith("c");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  test("the arrow keys open it on the chosen option and walk the list; Escape closes it and goes back to the button", () => {
    const { button } = setup();
    button.focus();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    const options = screen.getAllByRole("option");
    expect(options[1]).toHaveFocus();
    fireEvent.keyDown(options[1]!, { key: "ArrowDown" });
    expect(options[2]).toHaveFocus();
    fireEvent.keyDown(options[2]!, { key: "ArrowDown" });
    expect(options[2]).toHaveFocus();
    fireEvent.keyDown(options[2]!, { key: "Home" });
    expect(options[0]).toHaveFocus();
    fireEvent.keyDown(options[0]!, { key: "End" });
    expect(options[2]).toHaveFocus();
    fireEvent.keyDown(options[2]!, { key: "ArrowUp" });
    expect(options[1]).toHaveFocus();
    fireEvent.keyDown(options[1]!, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(button).toHaveFocus();
  });

  test("a press outside closes it without changing anything", () => {
    const { onChange, button } = setup();
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  test("as a form field its list is placed on the screen, not inside the card, so a card's edge can never cut it off", () => {
    const { button } = setup({ block: true, title: "Letter" });
    fireEvent.click(button);
    expect(screen.getByRole("listbox").style.position).toBe("fixed");
  });

  test("as a form field its list is drawn outside every card, because a card's blur would otherwise move a fixed list away from its field", () => {
    render(
      <div className="bx">
        <div className="bx-card">
          <SSelect block title="Letter" label="Letter" value="b" options={OPTIONS} onChange={vi.fn()} />
        </div>
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Letter" }));
    const list = screen.getByRole("listbox");
    expect(list.closest(".bx-card")).toBeNull();
    expect(list.closest(".bx")).not.toBeNull();
  });

  test("a press on an option of that list does not count as a press outside, so the pick still lands", () => {
    const onChange = vi.fn();
    render(
      <div className="bx">
        <div className="bx-card">
          <SSelect block title="Letter" label="Letter" value="b" options={OPTIONS} onChange={onChange} />
        </div>
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Letter" }));
    const option = screen.getAllByRole("option")[2]!;
    fireEvent.pointerDown(option);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith("c");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  test("the toolbar version keeps its list beside the button", () => {
    const { button } = setup();
    fireEvent.click(button);
    expect(screen.getByRole("listbox").style.position).toBe("");
  });
});
