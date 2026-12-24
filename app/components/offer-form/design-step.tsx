import { Link } from "react-router";
import { Icon } from "../ui/icons";
import type { FormApi } from "./fields";
import { cleanIcon, DEFAULT_ICON, OFFER_ICONS } from "../../lib/offer-icons";
import type { ReactNode } from "react";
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
  { name: "Honey", accent: "#b87400", soft: "#fff3d1" },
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
      ? { ...base, borderRadius: 999, background: "#fff3d1", color: "#b87400" }
      : look === "outline"
        ? { ...base, borderRadius: 999, background: "#fff", color: "#b87400", boxShadow: "inset 0 0 0 1.5px #b87400" }
        : look === "flag"
          ? { ...base, borderRadius: 3, paddingRight: 16, background: "#b87400", color: "#fff", clipPath: "polygon(0 0, 100% 0, calc(100% - 7px) 50%, 100% 100%, 0 100%)" }
          : { ...base, borderRadius: 999, background: "#b87400", color: "#fff" };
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
    if (design === "soft") return { ...base, background: chosen ? "#ffe7a3" : "#f1f1f4", boxShadow: chosen ? "inset 0 0 0 1.5px #b87400" : "none" };
    if (design === "minimal") return { ...base, borderRadius: 0, background: "transparent", borderBottom: `1.5px solid ${chosen ? "#b87400" : "#e3e3e8"}`, boxShadow: chosen ? "inset 2px 0 0 #b87400" : "none" };
    return { ...base, background: chosen ? "#fff3d1" : "#fff", border: `1.5px solid ${chosen ? "#b87400" : "#e3e3e8"}` };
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
  const tag = { height: 8, width: 26, borderRadius: 999, background: "#b87400", display: "block" } as const;
  const place = badge === "corner" ? { position: "absolute", top: 4, right: 6 } : badge === "edge" ? { position: "absolute", top: -4, right: 8, boxShadow: "0 0 0 2px #fff" } : {};
  return (
    <span aria-hidden="true" style={{ position: "relative", display: "block", width: "100%", height: 34, border: "1.5px solid #e3e3e8", borderRadius: 7, padding: "7px 8px" }}>
      <span style={{ display: badge === "below" ? "block" : "flex", alignItems: "center", gap: 5 }}>
        <span style={{ display: "block", height: 8, width: 38, borderRadius: 4, background: "#d9d9e0", marginBottom: badge === "below" ? 4 : 0 }} />
        <span style={{ ...tag, ...(place as object) }} />
      </span>
    </span>
  );
}

/** One option in a set of choices: a small drawing, a name and a line of help. */
function Choice({ chosen, onPick, label, note, children }: { chosen: boolean; onPick: () => void; label: string; note: string; children: ReactNode }) {
  return (
    <button type="button" className="bx-choice" aria-pressed={chosen} onClick={onPick}>
      {children}
      <strong>{label}</strong>
      <span>{note}</span>
    </button>
  );
}

/** A titled group of settings inside the Design step. */
function Group({ title, help, columns, children }: { title: string; help?: string; columns?: number; children: ReactNode }) {
  return (
    <section className="bx-group">
      <div className="bx-group-head">
        <strong>{title}</strong>
        {help && <span>{help}</span>}
      </div>
      {columns ? (
        <div className="bx-choices" style={{ ["--cols" as string]: columns }}>
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

export function designStep(api: FormApi, type: OfferType): WizardStep {
  const look = cleanAppearance(api.input.appearance);
  const set = (patch: Record<string, unknown>) => api.set({ appearance: { ...look, ...patch } });
  const custom = look.accent !== "" || look.soft !== "" || look.radius !== null;
  const icon = cleanIcon(api.input.icon);
  const standard = DEFAULT_ICON[type];
  const rows = ARRANGEABLE.includes(type);

  return {
    key: "design",
    label: "Design",
    content: (
      <div className="bx-groups">
        <Group title="Layout style" help="How the options look on the product page." columns={3}>
          {DESIGNS.map((design) => (
            <Choice key={design} chosen={look.design === design} onPick={() => set({ design })} label={DESIGN_INFO[design].label} note={DESIGN_INFO[design].note}>
              <Sketch design={design} />
            </Choice>
          ))}
        </Group>

        {rows && (
          <Group title="Arrangement" columns={2}>
            {ARRANGEMENTS.map((arrangement) => (
              <Choice key={arrangement} chosen={look.arrangement === arrangement} onPick={() => set({ arrangement })} label={ARRANGEMENT_INFO[arrangement].label} note={ARRANGEMENT_INFO[arrangement].note}>
                <span aria-hidden="true" style={arrangement === "grid" ? { display: "grid", width: "100%", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 } : { display: "grid", width: "100%", gap: 4 }}>
                  {[0, 1, 2].map((n) => (
                    <span key={n} style={{ height: arrangement === "grid" ? 30 : 12, borderRadius: 5, background: n === 1 ? "#ffe7a3" : "#f1f1f4", boxShadow: n === 1 ? "inset 0 0 0 1.5px #b87400" : "none" }} />
                  ))}
                </span>
              </Choice>
            ))}
          </Group>
        )}

        {rows && (
          <Group title="Savings tag position" help="Where the tag, such as Save 15%, sits on an option." columns={2}>
            {BADGE_STYLES.map((badge) => (
              <Choice key={badge} chosen={look.badge === badge} onPick={() => set({ badge })} label={BADGE_INFO[badge].label} note={BADGE_INFO[badge].note}>
                <TagSketch badge={badge} />
              </Choice>
            ))}
          </Group>
        )}

        {rows && (
          <Group title="Savings tag style" columns={2}>
            {TAG_LOOKS.map((tag) => (
              <Choice key={tag} chosen={look.tag === tag} onPick={() => set({ tag })} label={TAG_INFO[tag].label} note={TAG_INFO[tag].note}>
                <TagSample look={tag} />
              </Choice>
            ))}
          </Group>
        )}

        <Group title="Colours" help="One click sets the accent and the chosen row's background.">
          <div className="bx-schemes">
            {SCHEMES.map((scheme) => {
              const chosen = look.accent === scheme.accent;
              return (
                <button
                  key={scheme.name}
                  type="button"
                  aria-pressed={chosen}
                  className="bx-scheme"
                  style={{ ["--scheme" as string]: scheme.accent, ["--scheme-soft" as string]: scheme.soft }}
                  onClick={() => set({ accent: scheme.accent, soft: scheme.soft })}
                >
                  <span aria-hidden="true" />
                  {scheme.name}
                </button>
              );
            })}
          </div>
          <s-grid gridTemplateColumns="1fr 1fr" gap="base">
            <s-color-field label="Accent colour" value={look.accent || "#b87400"} onChange={(event) => set({ accent: event.currentTarget.value })} />
            <s-color-field label="Chosen row background" value={look.soft || "#fff3d1"} onChange={(event) => set({ soft: event.currentTarget.value })} />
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
          <s-text color="subdued">{custom ? "These colours and corners apply to this offer only." : "Colours and corners follow your theme's BundleBee settings until you change them here."}</s-text>
          {custom && (
            <s-stack direction="inline">
              <s-button onClick={() => set({ accent: "", soft: "", radius: null })}>Use the theme settings</s-button>
            </s-stack>
          )}
        </Group>

        {type === "gift" && (
          <Group title="Gift progress bar" help="The bar that shows shoppers how close they are to this gift. Its colours, position and shape are the same for every gift offer.">
            <Link to="/app/offers?gift-bar=open">Change the gift bar</Link>
          </Group>
        )}

        <Group title="Icon in your offers list" help="Only you see it, in the offers list. Shoppers do not.">
          <div className="bx-icons">
            {OFFER_ICONS.map((name) => {
              const chosen = (icon || standard) === name;
              return (
                <button key={name} type="button" className="bx-icon-pick" aria-pressed={chosen} aria-label={name.replace("-", " ")} title={name.replace("-", " ")} onClick={() => api.set({ icon: name === standard ? "" : name })}>
                  <Icon name={name} size={18} />
                </button>
              );
            })}
          </div>
        </Group>
      </div>
    ),
  };
}
