import { useState } from "react";
import { readableOn } from "../lib/colour";
import type { DiscountKind } from "../lib/offers";
import { badgedTier, cleanTiers } from "../lib/offers";
import { useMoney } from "./currency-context";

/** A tier as the form holds it: numbers may still be text. */
export interface TierInput {
  quantity: unknown;
  kind: unknown;
  value: unknown;
  label?: unknown;
  badge?: unknown;
  badgeColor?: unknown;
}

export interface PreviewProduct {
  id: string;
  title: string;
  image?: string;
}

export interface PreviewPartner extends PreviewProduct {
  quantity: string;
}

/**
 * A rough look-alike of the real storefront picker, built from the same numbers the storefront
 * would use. It never affects what gets saved — the price typed here is only for this preview,
 * so a merchant can see roughly what shoppers will see without needing real product prices. Amounts are
 * written in the store's currency (see `useMoney`).
 */

/** The default storefront look (the "Default" theme in the design settings). */
/** The chosen colours reach the preview as CSS variables (see renderPreview); these are the defaults. */
export const ACCENT = "var(--bb-primary, #b87400)";
export const ACCENT_SOFT = "var(--bb-soft, #fff3d1)";
export const INK = "#111827";

export type PreviewDevice = "desktop" | "mobile";

/** The storefront card the offer sits in; narrower on "mobile". */
export function Frame({ device, title, children }: { device: PreviewDevice; title?: string; children: React.ReactNode }) {
  return (
    <div
      className="bxp-frame"
      style={{
        containerType: "inline-size",
        width: "100%",
        maxWidth: device === "mobile" ? 340 : "100%",
        margin: "0 auto",
        padding: device === "mobile" ? 14 : 20,
        border: "1px solid #E5E7EB",
        borderRadius: 14,
        background: "#fff",
        color: INK,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      {title && (
        <p className="bxp-title" style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>
          {title}
        </p>
      )}
      {children}
      <div
        className="bxp-cart"
        style={{
          padding: "11px 14px",
          borderRadius: 10,
          background: "#F3F4F6",
          color: "#6B7280",
          textAlign: "center",
          fontSize: 13,
        }}
      >
        Your theme&apos;s Add to cart button
      </div>
    </div>
  );
}

export function PriceField({ cents, onChange }: { cents: number; onChange: (cents: number) => void }) {
  return (
    <div className="bxp-price" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 13, color: "#6d7175" }}>
      <span>Preview with each product priced at</span>
      <div style={{ width: 120 }}>
        <s-number-field
          label="Price of each product in the preview"
          labelAccessibilityVisibility="exclusive"
          min={0}
          step={0.01}
          value={(cents / 100).toFixed(2)}
          onInput={(event) => {
            const value = Number(event.currentTarget.value);
            if (Number.isFinite(value) && value >= 0) onChange(Math.round(value * 100));
          }}
        />
      </div>
    </div>
  );
}

/** A round product picture, or nothing when the product has none (the text carries on alone). */
function Avatar({ src, size }: { src?: string; size: number }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      style={{ flex: "none", width: size, height: size, borderRadius: "50%", objectFit: "cover", background: "#e3e5e7" }}
    />
  );
}

interface Chip {
  label: string;
  image?: string;
}

interface OptionRowProps {
  title: string;
  sub?: string;
  save?: string;
  image?: string;
  badge?: string;
  /** The pill's colour as #rrggbb; the dark default when left out. */
  badgeColor?: string;
  chips?: Chip[];
  priceCents: number;
  wasCents?: number;
  selected?: boolean;
}

/** The storefront's checkbox, drawn the same way: a rounded square, filled with the accent and a white tick when on. */
export function CheckMark({ checked = true }: { checked?: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-bx-check=""
      data-checked={checked ? "true" : "false"}
      style={{
        flex: "none",
        width: 20,
        height: 20,
        borderRadius: 6,
        border: `1.5px solid ${checked ? ACCENT : "#C4CAD3"}`,
        background: checked ? ACCENT : "#fff",
        display: "grid",
        placeItems: "center",
      }}
    >
      {checked && (
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2.5 6.2l2.4 2.4 4.6-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

export function OptionRow({ title, sub, save, image, badge, badgeColor, chips, priceCents, wasCents, selected }: OptionRowProps) {
  const money = useMoney();
  return (
    <div
      className="bxp-row"
      data-selected={selected ? "true" : "false"}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "11px 13px",
        border: selected ? `2px solid ${ACCENT}` : "1px solid #E5E7EB",
        borderRadius: "var(--bb-radius, 12px)",
        background: selected ? ACCENT_SOFT : "#fff",
        marginTop: badge ? 8 : undefined,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flex: "none",
          width: 18,
          height: 18,
          borderRadius: "50%",
          border: `2px solid ${selected ? ACCENT : "#9CA3AF"}`,
          display: "grid",
          placeItems: "center",
        }}
      >
        {selected && <span style={{ width: 9, height: 9, borderRadius: "50%", background: ACCENT }} />}
      </span>
      <Avatar src={image} size={36} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 600, display: "block" }}>{title}</span>
        {sub && <span style={{ display: "block", fontSize: 12, color: "#6d7175" }}>{sub}</span>}
        {save && (
          <span
            className="bxp-save"
            style={{
              display: "inline-block",
              whiteSpace: "nowrap",
              marginTop: 3,
              padding: "1px 9px",
              borderRadius: 999,
              background: ACCENT,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            {save}
          </span>
        )}
        {chips && chips.length > 0 && (
          <span style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {chips.map((chip, index) => (
              <span
                key={`${chip.label}-${index}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: chip.image ? "2px 9px 2px 3px" : "2px 9px",
                  borderRadius: 999,
                  background: "rgba(0,0,0,0.06)",
                  fontSize: 11,
                }}
              >
                <Avatar src={chip.image} size={20} />
                {chip.label}
              </span>
            ))}
          </span>
        )}
      </span>
      <span style={{ flex: "none", textAlign: "right", fontWeight: 600 }}>
        {money(priceCents)}
        {wasCents !== undefined && wasCents > priceCents && (
          <span style={{ display: "block", fontWeight: 400, fontSize: 12, color: "rgba(0,0,0,0.45)", textDecoration: "line-through" }}>
            {money(wasCents)}
          </span>
        )}
      </span>
      {badge && (
        <span
          className="bxp-badge"
          style={{
            position: "absolute",
            top: -10,
            left: 12,
            zIndex: 1,
            whiteSpace: "nowrap",
            padding: "2px 10px",
            borderRadius: 999,
            background: badgeColor || INK,
            color: badgeColor ? readableOn(badgeColor) : "#fff",
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1.2,
            boxShadow: "0 0 0 2px #fff",
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

/** The price of `quantity` items at a tier, the same way the storefront and checkout work it out. */
export function tierTotal(unitCents: number, quantity: number, kind: DiscountKind, value: number): number {
  if (kind === "percent") return Math.round(unitCents * quantity * (1 - value / 100));
  if (kind === "amount") return (unitCents - Math.min(Math.round(value * 100), unitCents)) * quantity;
  if (kind === "fixed_price") return Math.min(Math.round(value * 100), unitCents * quantity);
  return unitCents * quantity;
}

/** How the quantity-break tiers look as a ladder of choices, cheapest-per-unit last. */
export function QuantityOfferPreview({
  tiers,
  compact = false,
  badge = "",
  badgeQuantity,
  badgeColor = "",
  title = "",
  device,
}: {
  tiers: TierInput[];
  compact?: boolean;
  badge?: string;
  /** The pack (its quantity) that carries the badge; the best, last pack when unset or not one of the packs. */
  badgeQuantity?: number;
  /** The main badge's pill colour as #rrggbb; the dark default when empty. */
  badgeColor?: string;
  /** The offer's name, shown as the heading when the preview is framed as a storefront card. */
  title?: string;
  /** Set to show the preview inside a storefront-style card, at desktop or mobile width. */
  device?: PreviewDevice;
}) {
  const money = useMoney();
  const [unitCents, setUnitCents] = useState(2000);
  const clean = cleanTiers(tiers.map((tier) => ({ quantity: tier.quantity, kind: tier.kind, value: tier.value, label: tier.label, badge: tier.badge, badgeColor: tier.badgeColor })));
  const badged = badgedTier(clean, badgeQuantity);

  const body = (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {!compact && <PriceField cents={unitCents} onChange={setUnitCents} />}
      {clean.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>Add a valid tier (quantity 2 or more) to see a preview.</p>
      ) : (
        <div className="bxp-list" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <OptionRow title="1 pack" sub="Standard price" priceCents={unitCents} />
          {clean.map((tier, index) => {
            const total = tierTotal(unitCents, tier.quantity, tier.kind, tier.value);
            const wasCents = unitCents * tier.quantity;
            const savedCents = wasCents - total;
            const save =
              savedCents <= 0 ? undefined : tier.kind === "percent" ? `Save ${tier.value}%` : `Save ${money(savedCents)}`;
            // A pack's own badge, with its own colour, wins; otherwise the main badge, with the main colour, on its pack.
            const own = tier.badge !== "";
            const shownBadge = own ? tier.badge : index === badged ? badge : "";
            const shownColor = own ? tier.badgeColor : index === badged ? badgeColor : "";
            return (
              <OptionRow
                key={index}
                title={tier.label || `${tier.quantity} pack`}
                sub={`Buy ${tier.quantity} or more`}
                save={save}
                priceCents={total}
                wasCents={wasCents}
                selected={index === badged}
                badge={shownBadge || undefined}
                badgeColor={shownColor || undefined}
              />
            );
          })}
        </div>
      )}
      {!compact && (
        <p className="bxp-note" style={{ margin: 0, fontSize: 12, color: "#6d7175" }}>
          This is only a preview. Quantity breaks apply automatically at checkout — there is no picker like this on
          your storefront; a shopper simply gets the best tier for how many they buy.
        </p>
      )}
    </div>
  );

  return device ? (
    <Frame device={device} title={title || "Buy more, save more"}>
      {body}
    </Frame>
  ) : (
    body
  );
}

/** How a bundle looks as the real storefront's two-option picker: this product alone, or the bundle. */
export function BundleOfferPreview({
  title,
  main,
  partners,
  kind,
  value,
  compact = false,
  device,
}: {
  compact?: boolean;
  /** Set to show the preview inside a storefront-style card, at desktop or mobile width. */
  device?: PreviewDevice;
  title: string;
  main: PreviewProduct | null;
  partners: PreviewPartner[];
  kind: DiscountKind;
  value: string;
}) {
  const money = useMoney();
  const [unitCents, setUnitCents] = useState(2000);
  const amount = Number(value);
  const validAmount = Number.isFinite(amount) && amount > 0;

  if (!main) {
    return <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>Choose the main product to start the preview.</p>;
  }
  if (partners.length === 0) {
    return <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>Add at least one product under &quot;Bundled with&quot; to see a preview.</p>;
  }

  const partnerQuantity = partners.reduce((sum, partner) => sum + (Number(partner.quantity) || 0), 0);
  const totalUnits = 1 + partnerQuantity;
  const originalCents = unitCents * totalUnits;
  const offCents =
    kind === "none"
      ? 0
      : kind === "percent"
        ? validAmount ? Math.round((originalCents * amount) / 100) : 0
        : kind === "amount"
          ? validAmount ? Math.min(Math.round(amount * 100), originalCents) : 0
          : validAmount ? Math.max(0, originalCents - Math.round(amount * 100)) : 0;
  const bundlePriceCents = originalCents - offCents;

  const body = (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {!compact && <PriceField cents={unitCents} onChange={setUnitCents} />}
      <div className="bxp-list" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <OptionRow title={main.title} sub="Standard price" image={main.image} priceCents={unitCents} />
        <OptionRow
          title={title || "Complete the bundle"}
          save={offCents > 0 ? `Save ${money(offCents)}` : undefined}
          chips={partners.map((partner) => ({
            label: Number(partner.quantity) > 1 ? `${partner.quantity} × ${partner.title}` : partner.title,
            image: partner.image,
          }))}
          priceCents={bundlePriceCents}
          wasCents={originalCents}
          selected
        />
      </div>
      {!compact && (
        <p className="bxp-note" style={{ margin: 0, fontSize: 12, color: "#6d7175" }}>
          This is what shows on {main.title}&apos;s product page, with real product prices and pictures.
        </p>
      )}
    </div>
  );

  return device ? (
    <Frame device={device} title={title || "Complete the bundle"}>
      {body}
    </Frame>
  ) : (
    body
  );
}
