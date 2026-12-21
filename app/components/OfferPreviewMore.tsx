import { useState } from "react";
import { useMoney } from "./currency-context";
import { ACCENT, ACCENT_SOFT, CheckMark, Frame, OptionRow, PriceField } from "./OfferPreview";
import type { PreviewDevice } from "./OfferPreview";
import { asList, asRecord, asText } from "../lib/offer-form";
import type { OfferInput, PickedProduct } from "../lib/offer-form";
import type { DiscountKind } from "../lib/offers";

interface PreviewProps {
  input: OfferInput;
  /** What is known about a product the offer names (name and picture). */
  lookup: (id: string) => PickedProduct | undefined;
  device: PreviewDevice;
}

const num = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const nameOf = (lookup: PreviewProps["lookup"], id: string) => lookup(id)?.title ?? "A product";

function Hint({ children }: { children: string }) {
  return <p style={{ margin: 0, fontSize: 13, color: "#6d7175" }}>{children}</p>;
}

/** What one reward item costs after the reward, in cents, for an item priced `unit`. */
function rewardEach(reward: Record<string, unknown>, unit: number): number {
  const value = num(reward.value);
  switch (reward.kind) {
    case "free":
      return 0;
    case "percent":
      return Math.round(unit * (1 - value / 100));
    case "amount":
      return unit - Math.min(Math.round(value * 100), unit);
    default:
      return Math.min(Math.round(value * 100), unit);
  }
}

function rewardWords(reward: Record<string, unknown>, money: (cents: number) => string): string {
  switch (reward.kind) {
    case "free":
      return "free";
    case "percent":
      return `${num(reward.value)}% off`;
    case "amount":
      return `${money(Math.round(num(reward.value) * 100))} off`;
    default:
      return `for ${money(Math.round(num(reward.value) * 100))}`;
  }
}

export function BogoPreview({ input, lookup, device }: PreviewProps) {
  const money = useMoney();
  const [unit, setUnit] = useState(2000);
  const buyIds = asList(input.buyProductIds);
  const getIds = asList(input.getProductIds);
  if (buyIds.length === 0 && asList(input.buyCollectionIds).length === 0) return <Hint>Choose the products or collections shoppers buy to see a preview.</Hint>;

  const same = getIds.length === 0;
  const first = { buy: Math.max(1, num(input.buyQuantity, 1)), get: Math.max(1, num(input.getQuantity, 1)), reward: asRecord(input.reward) };
  const extra = same && Array.isArray(input.deals) ? (input.deals as Record<string, unknown>[]).map((deal) => ({ buy: Math.max(1, num(deal.buyQuantity, 1)), get: Math.max(1, num(deal.getQuantity, 1)), reward: asRecord(deal.reward) })) : [];
  const deals = [first, ...extra];
  const title = asText(input.title) || `Buy ${first.buy}, get ${first.get} ${rewardWords(first.reward, money)}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <PriceField cents={unit} onChange={setUnit} />
      <Frame device={device} title={title}>
        <div className="bxp-list" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <OptionRow title={`Buy ${first.buy}`} sub="Standard price" image={buyIds[0] ? lookup(buyIds[0])?.image : undefined} priceCents={unit * first.buy} />
          {deals.map((deal, index) => {
            const each = rewardEach(deal.reward, unit);
            const words = rewardWords(deal.reward, money);
            const gross = same ? unit * (deal.buy + deal.get) : unit * deal.buy;
            const dealTotal = same ? unit * deal.buy + each * deal.get : unit * deal.buy;
            return same ? (
              <OptionRow key={index} title={`Buy ${deal.buy}, get ${deal.get} ${words}`} save={gross > dealTotal ? `Save ${money(gross - dealTotal)}` : undefined} priceCents={dealTotal} wasCents={gross} selected={index === 0} />
            ) : (
              <OptionRow key={index} title={`Get ${deal.get} × ${nameOf(lookup, getIds[0]!)} ${words}`} sub={`When you buy ${deal.buy}`} image={lookup(getIds[0]!)?.image} priceCents={each * deal.get} wasCents={unit * deal.get} selected />
            );
          })}
        </div>
      </Frame>
    </div>
  );
}

export function MixPreview({ input, lookup, device }: PreviewProps) {
  const money = useMoney();
  const pool = asList(input.productIds);
  const choose = Math.max(2, num(input.choose, 3));
  if (pool.length < 2) return <Hint>Choose at least two products to mix from to see a preview.</Hint>;
  const kind = asText(input.kind);
  const deal = kind === "percent" ? `Save ${num(input.value)}%` : kind === "none" ? "" : "Save";
  const chosen = Math.min(choose - 1, 1);
  const stepper = (count: number) => (
    <span style={{ display: "inline-flex", alignItems: "center", border: `1.5px solid ${count > 0 ? ACCENT : "#E5E7EB"}`, borderRadius: 10, background: "#fff", overflow: "hidden" }}>
      <span style={{ width: 30, textAlign: "center", color: count > 0 ? "#111827" : "#B6BCC6", fontWeight: 700 }}>−</span>
      <span style={{ minWidth: 24, textAlign: "center", fontWeight: 800, fontSize: 13 }}>{count}</span>
      <span style={{ width: 30, textAlign: "center", fontWeight: 700 }}>+</span>
    </span>
  );
  return (
    <Frame device={device} title={asText(input.title) || `Mix any ${choose}`}>
      <div className="bxp-row" data-selected="true" style={{ display: "grid", gap: 8, padding: "12px 14px", border: `1.5px solid ${ACCENT}`, borderRadius: "var(--bb-radius, 12px)", background: ACCENT_SOFT }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span>
            <strong style={{ display: "block" }}>Mix any {choose}</strong>
            <span style={{ fontSize: 12, opacity: 0.7 }}>Choose any {choose} and the discount applies at checkout.</span>
          </span>
          {deal && <span style={{ padding: "1px 8px", borderRadius: 999, background: ACCENT, color: "#fff", fontSize: 11, fontWeight: 700 }}>{deal}</span>}
        </div>
        <span style={{ height: 8, borderRadius: 999, background: "rgba(0,0,0,0.1)", overflow: "hidden", display: "block" }}>
          <span style={{ display: "block", width: `${Math.round((chosen / choose) * 100)}%`, height: "100%", background: ACCENT }} />
        </span>
        <span style={{ fontSize: 13, fontWeight: 600 }}>
          {chosen} of {choose} in your mix. Add {choose - chosen} more to save.
        </span>
      </div>
      <div className="bxp-list" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {pool.slice(0, 4).map((id, index) => (
          <div key={id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", border: "1.5px solid #E5E7EB", borderRadius: 12, background: "#fff" }}>
            <Thumb src={lookup(id)?.image} size={44} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(lookup, id)}</span>
            <strong style={{ fontSize: 13 }}>{money(2000)}</strong>
            {stepper(index === 0 ? chosen : 0)}
          </div>
        ))}
        {pool.length > 4 && <Hint>{`and ${pool.length - 4} more`}</Hint>}
      </div>
    </Frame>
  );
}

function setPrice(kind: DiscountKind, value: number, total: number): number {
  if (kind === "percent") return Math.round(total * (1 - value / 100));
  if (kind === "amount") return Math.max(0, total - Math.round(value * 100));
  if (kind === "fixed_price") return Math.min(total, Math.round(value * 100));
  return total;
}

/** One picture in a frequently-bought-together preview. */
function Thumb({ src, size, radius = 10 }: { src?: string; size: number; radius?: number }) {
  return (
    <span style={{ flex: "none", width: size, height: size, borderRadius: radius, background: "#F3F4F6", overflow: "hidden", display: "block" }}>
      {src && <img src={src} alt="" width={size} height={size} style={{ objectFit: "cover", width: size, height: size }} />}
    </span>
  );
}

const CARD_BORDER = "1.5px solid #E5E7EB";

function FbtItems({ layout, ids, lookup, columns }: { layout: string; ids: string[]; lookup: PreviewProps["lookup"]; columns: number }) {
  const money = useMoney();
  // Columns turn the classic row into a grid of that many columns (no plus signs); a number that already fits every product in one row changes nothing.
  const wrapped = columns > 0 && columns < ids.length;
  if (layout === "classic" && wrapped) layout = "grid";
  const price = money(2000);
  const tick = (on: boolean) => (
    <span aria-hidden="true" style={{ flex: "none", width: 18, height: 18, borderRadius: 5, background: on ? ACCENT : "#fff", border: `1.5px solid ${on ? ACCENT : "#D1D5DB"}`, color: "#fff", fontSize: 12, lineHeight: "15px", textAlign: "center" }}>
      {on ? "✓" : ""}
    </span>
  );

  if (layout === "stacked") {
    return (
      <div style={{ display: "grid", gap: 8 }}>
        {ids.map((id, index) => (
          <div key={id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 10, border: CARD_BORDER, borderRadius: 12, background: index === 0 ? ACCENT_SOFT : "#fff" }}>
            {tick(true)}
            <Thumb src={lookup(id)?.image} size={52} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
              {index === 0 && <strong>This item </strong>}
              {nameOf(lookup, id)}
            </span>
            <strong style={{ fontSize: 13 }}>{price}</strong>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "compact") {
    return (
      <div style={{ display: "grid", gap: 2 }}>
        {ids.map((id, index) => (
          <div key={id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 2px", borderTop: index ? "1px solid #F3F4F6" : undefined, fontSize: 13 }}>
            {tick(true)}
            <Thumb src={lookup(id)?.image} size={28} radius={6} />
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(lookup, id)}</span>
            <span style={{ color: "#4B5563" }}>{price}</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "grid" || layout === "carousel") {
    const scroll = layout === "carousel";
    return (
      <div
        style={
          scroll
            ? { display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }
            : { display: "grid", gridTemplateColumns: wrapped ? `repeat(${columns}, minmax(0, 1fr))` : "repeat(auto-fill, minmax(104px, 1fr))", gap: 10 }
        }
      >
        {ids.map((id, index) => (
          <div key={id} style={{ position: "relative", flex: scroll ? "0 0 120px" : undefined, display: "grid", gap: 6, padding: 10, border: `1.5px solid ${index === 0 ? ACCENT : "#E5E7EB"}`, borderRadius: 12, background: index === 0 ? ACCENT_SOFT : "#fff", textAlign: "center", fontSize: 12 }}>
            <span style={{ position: "absolute", top: 8, left: 8 }}>{tick(true)}</span>
            <span style={{ display: "grid", justifyItems: "center" }}>
              <Thumb src={lookup(id)?.image} size={64} />
            </span>
            <span style={{ lineHeight: 1.3 }}>{nameOf(lookup, id)}</span>
            <strong>{price}</strong>
          </div>
        ))}
      </div>
    );
  }

  // classic: pictures joined by plus signs
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
      {ids.map((id, index) => (
        <span key={id} style={{ display: "contents" }}>
          {index > 0 && (
            <strong aria-hidden="true" style={{ flex: "none", marginTop: 16 }}>
              +
            </strong>
          )}
          <span style={{ display: "grid", justifyItems: "center", gap: 4, flex: "1 1 0", minWidth: 0, textAlign: "center", fontSize: 11 }}>
            <Thumb src={lookup(id)?.image} size={52} />
            <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nameOf(lookup, id)}</span>
          </span>
        </span>
      ))}
    </div>
  );
}

export function FbtPreview({ input, lookup, device }: PreviewProps) {
  const money = useMoney();
  const main = asText(input.mainProductId);
  const rest = asList(input.productIds);
  if (!main || rest.length === 0) return <Hint>Choose the main product and its suggestions to see a preview.</Hint>;
  const ids = [main, ...rest];
  const gross = ids.length * 2000;
  const total = setPrice(asText(input.kind) as DiscountKind, num(input.value), gross);
  const layout = asText(input.layout) || "classic";
  return (
    <Frame device={device} title={asText(input.title) || "Frequently bought together"}>
      <FbtItems layout={layout} ids={ids} lookup={lookup} columns={Math.max(0, Math.round(num(input.columns)))} />
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span>Total:</span>
        <strong>{money(total)}</strong>
        {total < gross && <s style={{ color: "#6B7280", fontSize: 12 }}>{money(gross)}</s>}
        {total < gross && (
          <span style={{ padding: "1px 8px", borderRadius: 999, background: ACCENT, color: "#fff", fontSize: 11, fontWeight: 700 }}>
            Save {money(gross - total)}
          </span>
        )}
      </div>
    </Frame>
  );
}

export function GiftPreview({ input, lookup, device }: PreviewProps) {
  const money = useMoney();
  const gift = asText(input.giftProductId);
  if (!gift) return <Hint>Choose the gift product to see a preview.</Hint>;
  const trigger = asRecord(input.trigger);
  const extra = Array.isArray(input.tiers) ? (input.tiers as Record<string, unknown>[]).filter((tier) => asText(tier.giftProductId)) : [];
  const ruleOf = (when: Record<string, unknown>) => {
    const isAny = when.kind !== "subtotal" && num(when.value) <= 1;
    if (isAny) return "Added to your cart automatically with any purchase";
    return when.kind === "quantity" ? `Free when you buy ${num(when.value)} items` : `Free when your cart reaches ${money(Math.round(num(when.value) * 100))}`;
  };
  const card = (id: string, when: Record<string, unknown>, key: string) => (
    <div key={key} className="bxp-row" data-selected="true" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: `1.5px solid ${ACCENT}`, borderRadius: "var(--bb-radius, 12px)", background: ACCENT_SOFT }}>
      {lookup(id)?.image && <img src={lookup(id)?.image} alt="" width={48} height={48} style={{ borderRadius: 10, objectFit: "cover" }} />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>{nameOf(lookup, id)}</strong>
        <span style={{ fontSize: 12, opacity: 0.7 }}>{ruleOf(when)}</span>
      </span>
      <span style={{ padding: "2px 9px", borderRadius: 999, background: ACCENT, color: "#fff", fontSize: 11, fontWeight: 700 }}>FREE</span>
    </div>
  );
  const isAny = trigger.kind !== "subtotal" && num(trigger.value) <= 1;
  const amount = trigger.kind === "quantity" ? `${num(trigger.value)} items` : money(Math.round(num(trigger.value) * 100));
  const name = nameOf(lookup, gift);
  return (
    <Frame device={device} title={asText(input.title) || "Free gift with your order"}>
      {card(gift, trigger, "first")}
      {extra.map((tier, index) => card(asText(tier.giftProductId), asRecord(tier.trigger), `tier${index}`))}
      <div style={{ padding: "8px 12px", borderRadius: 8, background: "#111827", color: "#fff", fontSize: 13, textAlign: "center", fontWeight: 600 }}>
        {isAny ? `Add anything to get a free ${name}` : `Add ${amount} more to get a free ${name}`}
      </div>
    </Frame>
  );
}

export function UpsellPreview({ input, lookup, device }: PreviewProps) {
  const money = useMoney();
  const product = asText(input.productId);
  if (!product) return <Hint>Choose the product to offer to see a preview.</Hint>;
  const reward = asRecord(input.reward);
  const price = rewardEach(reward, 2000);
  return (
    <Frame device={device} title={asText(input.title) || "Add-on"}>
      <div
        className="bxp-row"
        data-selected="true"
        style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: `1px dashed ${ACCENT}`, borderRadius: "var(--bb-radius, 12px)", background: ACCENT_SOFT }}
      >
        <CheckMark />
        {lookup(product)?.image && <img src={lookup(product)!.image} alt="" width={48} height={48} style={{ borderRadius: 10, objectFit: "cover" }} />}
        <span style={{ flex: 1 }}>
          <strong style={{ display: "block" }}>{asText(input.label) || "Add this to your order"}</strong>
          <span style={{ fontSize: 12, color: "#6B7280" }}>{nameOf(lookup, product)}</span>
        </span>
        <strong>{money(price)}</strong>
      </div>
    </Frame>
  );
}

