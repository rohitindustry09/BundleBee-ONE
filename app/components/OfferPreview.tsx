import { useState } from "react";
import type { PartnerDraft, PickedProduct } from "../lib/bundle-group-draft";
import type { TierDraft } from "../lib/offer-draft";
import type { DiscountKind } from "../lib/offers";
import { cleanTiers } from "../lib/offers";

/**
 * A rough look-alike of the real storefront picker, built from the same numbers the storefront
 * would use. It never affects what gets saved — the price typed here is only for this preview,
 * so a merchant can see roughly what shoppers will see without needing real product prices.
 */
const money = (cents: number) => `$${(Math.max(0, cents) / 100).toFixed(2)}`;

function PriceField({ cents, onChange }: { cents: number; onChange: (cents: number) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#6d7175" }}>
      Preview with each product priced at
      <input
        type="number"
        min={0}
        step="0.01"
        value={(cents / 100).toFixed(2)}
        onChange={(event) => {
          const value = Number(event.currentTarget.value);
          if (Number.isFinite(value) && value >= 0) onChange(Math.round(value * 100));
        }}
        style={{ width: 84, padding: "5px 7px", border: "1px solid #c9cccf", borderRadius: 4, font: "inherit" }}
      />
    </label>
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
  chips?: Chip[];
  priceCents: number;
  wasCents?: number;
  selected?: boolean;
}

function OptionRow({ title, sub, save, image, badge, chips, priceCents, wasCents, selected }: OptionRowProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "11px 13px",
        border: selected ? "2px solid #111" : "1px solid rgba(0, 0, 0, 0.14)",
        borderRadius: 8,
        background: selected ? "rgba(0, 0, 0, 0.02)" : "transparent",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flex: "none",
          width: 18,
          height: 18,
          borderRadius: "50%",
          border: `2px solid ${selected ? "#111" : "#8a8f94"}`,
          display: "grid",
          placeItems: "center",
        }}
      >
        {selected && <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#111" }} />}
      </span>
      <Avatar src={image} size={36} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 600, display: "block" }}>
          {title}
          {badge && (
            <span style={{ marginLeft: 8, padding: "1px 8px", borderRadius: 999, background: "#111", color: "#fff", fontSize: 11 }}>
              {badge}
            </span>
          )}
        </span>
        {sub && <span style={{ fontSize: 12, color: "#6d7175" }}>{sub}</span>}
        {save && <span style={{ fontSize: 12, color: "#1a7f37", fontWeight: 600, display: "block" }}>{save}</span>}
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
    </div>
  );
}

function tierTotal(unitCents: number, quantity: number, kind: DiscountKind, value: number): number {
  if (kind === "percent") return Math.round(unitCents * quantity * (1 - value / 100));
  const offEach = Math.min(Math.round(value * 100), unitCents);
  return (unitCents - offEach) * quantity;
}

/** How the quantity-break tiers look as a ladder of choices, cheapest-per-unit last. */
export function QuantityOfferPreview({
  tiers,
  compact = false,
  badge = "",
}: {
  tiers: TierDraft[];
  compact?: boolean;
  badge?: string;
}) {
  const [unitCents, setUnitCents] = useState(2000);
  const clean = cleanTiers(tiers.map((tier) => ({ quantity: tier.quantity, kind: tier.kind, value: tier.value })));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {!compact && <PriceField cents={unitCents} onChange={setUnitCents} />}
      {clean.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>Add a valid tier (quantity 2 or more) to see a preview.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <OptionRow title="1 pack" sub="Standard price" priceCents={unitCents} />
          {clean.map((tier, index) => {
            const total = tierTotal(unitCents, tier.quantity, tier.kind, tier.value);
            const wasCents = unitCents * tier.quantity;
            const save =
              tier.kind === "percent" ? `Save ${tier.value}%` : `Save ${money(Math.min(tier.value, unitCents / 100) * 100)} each`;
            return (
              <OptionRow
                key={index}
                title={`${tier.quantity} pack`}
                sub={`Buy ${tier.quantity} or more`}
                save={save}
                priceCents={total}
                wasCents={wasCents}
                selected={index === clean.length - 1}
                badge={index === clean.length - 1 ? badge : undefined}
              />
            );
          })}
        </div>
      )}
      {!compact && (
        <p style={{ margin: 0, fontSize: 12, color: "#6d7175" }}>
          This is only a preview. Quantity breaks apply automatically at checkout — there is no picker like this on
          your storefront; a shopper simply gets the best tier for how many they buy.
        </p>
      )}
    </div>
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
}: {
  compact?: boolean;
  title: string;
  main: PickedProduct | null;
  partners: PartnerDraft[];
  kind: DiscountKind;
  value: string;
}) {
  const [unitCents, setUnitCents] = useState(2000);
  const amount = Number(value);
  const validAmount = Number.isFinite(amount) && amount > 0;

  if (!main || partners.length === 0) {
    return <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>Choose the main product and its partners to see a preview.</p>;
  }

  const partnerQuantity = partners.reduce((sum, partner) => sum + (Number(partner.quantity) || 0), 0);
  const totalUnits = 1 + partnerQuantity;
  const originalCents = unitCents * totalUnits;
  const offCents = validAmount
    ? kind === "percent"
      ? Math.round((originalCents * amount) / 100)
      : Math.min(Math.round(amount * 100), originalCents)
    : 0;
  const bundlePriceCents = originalCents - offCents;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {!compact && <PriceField cents={unitCents} onChange={setUnitCents} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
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
        <p style={{ margin: 0, fontSize: 12, color: "#6d7175" }}>
          This is what shows on {main.title}&apos;s product page, with real product prices and pictures.
        </p>
      )}
    </div>
  );
}
