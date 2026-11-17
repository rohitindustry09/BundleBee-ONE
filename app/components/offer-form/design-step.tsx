import { Icon } from "../ui/icons";
import type { FormApi } from "./fields";
import { cleanIcon, DEFAULT_ICON, OFFER_ICONS } from "../../lib/offer-icons";
import type { WizardStep } from "../wizard/OfferWizard";
import { ARRANGEMENTS, BADGE_STYLES, cleanAppearance, DESIGNS, TAG_LOOKS } from "../../lib/offers";
import type { Arrangement, BadgeStyle, Design, OfferType, TagLook } from "../../lib/offers";

/** The offers whose options can be laid side by side. */
const ARRANGEABLE: readonly OfferType[] = ["quantity", "bogo", "bundle"];

const ARRANGEMENT_INFO: Record<Arrangement, { label: string; note: string }> = {
  list: { label: "List", note: "One option under another" },
  grid: { label: "Side by side", note: "Options next to each other, like cards" },
};

/** Ready-made colour schemes: one click sets the accent and the selected-row background. */
const SCHEMES = [
  { name: "Violet", accent: "#7a3dff", soft: "#f3eeff" },
  { name: "Ink", accent: "#111827", soft: "#f1f2f4" },
  { name: "Emerald", accent: "#0f9d6b", soft: "#e6f7f0" },
  { name: "Amber", accent: "#d98e00", soft: "#fff4d4" },
  { name: "Rose", accent: "#e11d63", soft: "#fde8ef" },
  { name: "Ocean", accent: "#1d6fe0", soft: "#e8f0ff" },
] as const;

const BADGE_INFO: Record<BadgeStyle, { label: string; note: string }> = {
  inline: { label: "Beside the title", note: "The tag follows the option's name" },
  corner: { label: "Corner", note: "Pinned to the top right inside the option" },
  edge: { label: "On the edge", note: "Sits on the top border, half outside" },
  below: { label: "Under the title", note: "On its own line below the name" },
};

const TAG_INFO: Record<TagLook, { label: string; note: string }> = {
  solid: { label: "Solid", note: "Filled with the accent colour" },
  soft: { label: "Soft", note: "A light tint with accent text" },
  outline: { label: "Outline", note: "A thin accent border, no fill" },
  flag: { label: "Flag", note: "A pointed ribbon end" },
};

/** One sample tag drawn in the chosen look. */
function TagSample({ look }: { look: TagLook }) {
  const base = { display: "inline-block", padding: "2px 12px 2px 9px", fontSize: 11, fontWeight: 700 } as const;
  const style =
    look === "soft"
      ? { ...base, borderRadius: 999, background: "#f3eeff", color: "#7a3dff" }
      : look === "outline"
        ? { ...base, borderRadius: 999, background: "#fff", color: "#7a3dff", boxShadow: "inset 0 0 0 1.5px #7a3dff" }
        : look === "flag"
          ? { ...base, borderRadius: 3, paddingRight: 16, background: "#7a3dff", color: "#fff", clipPath: "polygon(0 0, 100% 0, calc(100% - 7px) 50%, 100% 100%, 0 100%)" }
          : { ...base, borderRadius: 999, background: "#7a3dff", color: "#fff" };
  return (
    <span aria-hidden="true" style={style}>
      Save 15%
    </span>
  );
}

const DESIGN_INFO: Record<Design, { label: string; note: string }> = {
  cards: { label: "Cards", note: "Outlined cards, the chosen one highlighted" },
  soft: { label: "Soft", note: "Tinted rows with no outlines" },
  minimal: { label: "Minimal", note: "Flat lines with an accent bar" },
};

/** A tiny drawing of a design: three rows, the middle one chosen. */
function Sketch({ design }: { design: Design }) {
  const row = (chosen: boolean) => {
    const base = { height: 14, borderRadius: 5, display: "block" } as const;
    if (design === "soft") return { ...base, background: chosen ? "#e3dcff" : "#f1f1f4", boxShadow: chosen ? "inset 0 0 0 1.5px #7a3dff" : "none" };
    if (design === "minimal") return { ...base, borderRadius: 0, background: "transparent", borderBottom: `1.5px solid ${chosen ? "#7a3dff" : "#e3e3e8"}`, boxShadow: chosen ? "inset 2px 0 0 #7a3dff" : "none" };
    return { ...base, background: chosen ? "#f3eeff" : "#fff", border: `1.5px solid ${chosen ? "#7a3dff" : "#e3e3e8"}` };
  };
  return (
    <span aria-hidden="true" style={{ display: "grid", gap: 4, width: "100%" }}>
      <span style={row(false)} />
      <span style={row(true)} />
      <span style={row(false)} />
    </span>
  );
}

/** A tiny drawing of one option with its tag in the chosen place. */
function TagSketch({ badge }: { badge: BadgeStyle }) {
  const tag = { height: 8, width: 26, borderRadius: 999, background: "#7a3dff", display: "block" } as const;
  const place = badge === "corner" ? { position: "absolute", top: 4, right: 6 } : badge === "edge" ? { position: "absolute", top: -4, right: 8, boxShadow: "0 0 0 2px #fff" } : {};
  return (
    <span aria-hidden="true" style={{ position: "relative", display: "block", height: 34, border: "1.5px solid #e3e3e8", borderRadius: 7, padding: "7px 8px" }}>
      <span style={{ display: badge === "below" ? "block" : "flex", alignItems: "center", gap: 5 }}>
        <span style={{ display: "block", height: 8, width: 38, borderRadius: 4, background: "#d9d9e0", marginBottom: badge === "below" ? 4 : 0 }} />
        <span style={{ ...tag, ...(place as object) }} />
      </span>
    </span>
  );
}

export function designStep(api: FormApi, type: OfferType): WizardStep {
  const look = cleanAppearance(api.input.appearance);
  const set = (patch: Record<string, unknown>) => api.set({ appearance: { ...look, ...patch } });
  const custom = look.accent !== "" || look.soft !== "" || look.radius !== null;
  const icon = cleanIcon(api.input.icon);
  const standard = DEFAULT_ICON[type];

  return {
    key: "design",
    label: "Design",
    content: (
      <s-stack gap="base">
        <s-stack gap="small-200">
          <s-text type="strong">Icon</s-text>
          <s-text color="subdued">Marks this offer in your offers list. It is for you: shoppers do not see it.</s-text>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {OFFER_ICONS.map((name) => {
              const chosen = (icon || standard) === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={chosen}
                  aria-label={name.replace("-", " ")}
                  title={name.replace("-", " ")}
                  onClick={() => api.set({ icon: name === standard ? "" : name })}
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: 40,
                    height: 40,
                    cursor: "pointer",
                    color: chosen ? "#4f46e5" : "#344054",
                    background: chosen ? "#eef2ff" : "#fff",
                    border: `1.5px solid ${chosen ? "#4f46e5" : "#e4e7ec"}`,
                    borderRadius: 10,
                    transition: "border-color 0.2s, background 0.2s, color 0.2s",
                  }}
                >
                  <Icon name={name} size={18} />
                </button>
              );
            })}
          </div>
        </s-stack>

        <s-stack gap="small-200">
          <s-text type="strong">Layout style</s-text>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
            {DESIGNS.map((design) => {
              const chosen = look.design === design;
              return (
                <button
                  key={design}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => set({ design })}
                  style={{
                    display: "grid",
                    gap: 8,
                    padding: 12,
                    textAlign: "left",
                    font: "inherit",
                    cursor: "pointer",
                    background: chosen ? "#f6f1ff" : "#fff",
                    border: `2px solid ${chosen ? "#7a3dff" : "#e5e7eb"}`,
                    borderRadius: 12,
                    transition: "border-color 0.25s, background 0.25s",
                  }}
                >
                  <Sketch design={design} />
                  <strong style={{ fontSize: 13 }}>{DESIGN_INFO[design].label}</strong>
                  <span style={{ fontSize: 12, color: "#6b7280" }}>{DESIGN_INFO[design].note}</span>
                </button>
              );
            })}
          </div>
        </s-stack>

        {ARRANGEABLE.includes(type) && (
          <s-stack gap="small-200">
            <s-text type="strong">Arrangement</s-text>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              {ARRANGEMENTS.map((arrangement) => {
                const chosen = look.arrangement === arrangement;
                return (
                  <button
                    key={arrangement}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => set({ arrangement })}
                    style={{
                      display: "grid",
                      gap: 8,
                      padding: 12,
                      textAlign: "left",
                      font: "inherit",
                      cursor: "pointer",
                      background: chosen ? "#f6f1ff" : "#fff",
                      border: `2px solid ${chosen ? "#7a3dff" : "#e5e7eb"}`,
                      borderRadius: 12,
                      transition: "border-color 0.25s, background 0.25s",
                    }}
                  >
                    <span aria-hidden="true" style={arrangement === "grid" ? { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 } : { display: "grid", gap: 4 }}>
                      {[0, 1, 2].map((n) => (
                        <span key={n} style={{ height: arrangement === "grid" ? 30 : 12, borderRadius: 5, background: n === 1 ? "#e3dcff" : "#f1f1f4", boxShadow: n === 1 ? "inset 0 0 0 1.5px #7a3dff" : "none" }} />
                      ))}
                    </span>
                    <strong style={{ fontSize: 13 }}>{ARRANGEMENT_INFO[arrangement].label}</strong>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{ARRANGEMENT_INFO[arrangement].note}</span>
                  </button>
                );
              })}
            </div>
          </s-stack>
        )}

        {ARRANGEABLE.includes(type) && (
          <s-stack gap="small-200">
            <s-text type="strong">Savings tag position</s-text>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              {BADGE_STYLES.map((badge) => {
                const chosen = look.badge === badge;
                return (
                  <button
                    key={badge}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => set({ badge })}
                    style={{ display: "grid", gap: 8, padding: 12, textAlign: "left", font: "inherit", cursor: "pointer", background: chosen ? "#f6f1ff" : "#fff", border: `2px solid ${chosen ? "#7a3dff" : "#e5e7eb"}`, borderRadius: 12, transition: "border-color 0.25s, background 0.25s" }}
                  >
                    <TagSketch badge={badge} />
                    <strong style={{ fontSize: 13 }}>{BADGE_INFO[badge].label}</strong>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{BADGE_INFO[badge].note}</span>
                  </button>
                );
              })}
            </div>
          </s-stack>
        )}

        {ARRANGEABLE.includes(type) && (
          <s-stack gap="small-200">
            <s-text type="strong">Savings tag style</s-text>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
              {TAG_LOOKS.map((tag) => {
                const chosen = look.tag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => set({ tag })}
                    style={{ display: "grid", gap: 8, justifyItems: "start", padding: 12, textAlign: "left", font: "inherit", cursor: "pointer", background: chosen ? "#f6f1ff" : "#fff", border: `2px solid ${chosen ? "#7a3dff" : "#e5e7eb"}`, borderRadius: 12, transition: "border-color 0.25s, background 0.25s" }}
                  >
                    <TagSample look={tag} />
                    <strong style={{ fontSize: 13 }}>{TAG_INFO[tag].label}</strong>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{TAG_INFO[tag].note}</span>
                  </button>
                );
              })}
            </div>
          </s-stack>
        )}

        <s-stack gap="small-200">
          <s-text type="strong">Colour scheme</s-text>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {SCHEMES.map((scheme) => {
              const chosen = look.accent === scheme.accent;
              return (
                <button
                  key={scheme.name}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => set({ accent: scheme.accent, soft: scheme.soft })}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 12px 6px 8px",
                    font: "inherit",
                    fontSize: 13,
                    cursor: "pointer",
                    background: chosen ? scheme.soft : "#fff",
                    border: `2px solid ${chosen ? scheme.accent : "#e5e7eb"}`,
                    borderRadius: 999,
                    transition: "border-color 0.25s, background 0.25s",
                  }}
                >
                  <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: "50%", background: scheme.accent, display: "block" }} />
                  {scheme.name}
                </button>
              );
            })}
          </div>
        </s-stack>

        <s-grid gridTemplateColumns="1fr 1fr" gap="base">
          <s-color-field label="Accent colour" value={look.accent || "#7a3dff"} onChange={(event) => set({ accent: event.currentTarget.value })} />
          <s-color-field label="Chosen row background" value={look.soft || "#f3eeff"} onChange={(event) => set({ soft: event.currentTarget.value })} />
        </s-grid>
        <s-number-field
          label="Corner roundness (pixels)"
          min={0}
          max={28}
          step={1}
          value={look.radius === null ? "" : String(look.radius)}
          placeholder="Use the theme setting"
          onInput={(event) => set({ radius: event.currentTarget.value === "" ? null : event.currentTarget.value })}
        />
        <s-text color="subdued">
          {custom ? "These colours and corners apply to this offer only." : "Colours and corners follow your theme's BundleBee settings until you change them here."}
        </s-text>
        {custom && (
          <s-stack direction="inline">
            <s-button onClick={() => set({ accent: "", soft: "", radius: null })}>Use the theme settings</s-button>
          </s-stack>
        )}
      </s-stack>
    ),
  };
}
