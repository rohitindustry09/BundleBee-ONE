import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { softOf } from "../lib/colour";
import { CurrencyContext } from "./currency-context";
import { BundleOfferPreview, QuantityOfferPreview } from "./OfferPreview";
import type { PreviewDevice } from "./OfferPreview";
import {
  BogoPreview,
  FbtPreview,
  GiftPreview,
  MixPreview,
  UpsellPreview,
} from "./OfferPreviewMore";
import { stepsFor } from "./offer-form/steps";
import { previewProductUrl } from "../lib/preview-link";
import type { FormApi } from "./offer-form/fields";
import { OfferWizard } from "./wizard/OfferWizard";
import { asText, checkInput } from "../lib/offer-form";
import type { FormState, OfferInput, PickedProduct } from "../lib/offer-form";
import { TYPE_LABEL } from "../lib/offer-templates";
import { cleanAppearance } from "../lib/offers";
import type { OfferType } from "../lib/offers";

const SAVE_BAR = "offer-save-bar";

interface OfferFormProps {
  type: OfferType;
  initial: FormState;
  isNew: boolean;
  /** The currency the store sells in: fixed amounts are typed in it, and the labels and preview show it. */
  currency?: string;
  /** The store's own address (name.myshopify.com): the Live preview icon opens the chosen product's page there. */
  shop?: string;
  saving: boolean;
  /** Problems the server found when saving, shown with the ones found here. */
  serverProblems: string[];
  onSave: (input: OfferInput) => void;
}

const SUBTITLE: Record<OfferType, string> = {
  quantity: "Encourage customers to buy more with tiered discounts.",
  bundle: "Sell a group of products together at a special price.",
  bogo: "Run a buy one get one style deal to move more units.",
  mix_match: "Let customers mix and match products and save.",
  fbt: "Suggest products that go well with the one on the page.",
  gift: "Give a free product when the cart reaches an amount.",
  checkbox_upsell: "Offer a second product with a single tick.",
};

/** The preview, wearing the design and colours chosen for this offer. */
export function renderPreview(
  type: OfferType,
  api: FormApi,
  device: PreviewDevice,
) {
  return (
    <PreviewScope look={cleanAppearance(api.input.appearance)} hideTitle={api.input.hideTitle === true}>
      {renderPreviewBody(type, api, device)}
    </PreviewScope>
  );
}

function PreviewScope({
  look,
  hideTitle = false,
  children,
}: {
  look: ReturnType<typeof cleanAppearance>;
  /** The merchant hides the offer's name on the product page, so the preview does not show it either. */
  hideTitle?: boolean;
  children: React.ReactNode;
}) {
  const style: Record<string, string> = {};
  if (look.accent) style["--bb-primary"] = look.accent;
  if (look.soft) style["--bb-soft"] = look.soft;
  else if (look.accent) style["--bb-soft"] = softOf(look.accent);
  if (look.radius !== null) style["--bb-radius"] = `${look.radius}px`;
  return (
    <div
      data-design={look.design}
      data-layout={look.arrangement}
      data-badge={look.badge}
      data-tag={look.tag}
      data-hide-title={hideTitle ? "true" : "false"}
      style={style}
    >
      {children}
    </div>
  );
}

function renderPreviewBody(
  type: OfferType,
  api: FormApi,
  device: PreviewDevice,
) {
  const lookup = (id: string): PickedProduct | undefined => api.products[id];
  const input = api.input;
  const props = { input, lookup, device };

  switch (type) {
    case "quantity":
      return (
        <QuantityOfferPreview
          tiers={(Array.isArray(input.tiers) ? input.tiers : []) as never}
          badge={asText(input.badge)}
          badgeQuantity={Number(input.badgeQuantity) || 0}
          badgeColor={asText(input.badgeColor)}
          title={asText(input.title)}
          device={device}
        />
      );
    case "bundle": {
      const main = asText(input.anchorProductId);
      const items = (Array.isArray(input.items) ? input.items : []) as {
        productId: string;
        quantity: unknown;
      }[];
      return (
        <BundleOfferPreview
          title={asText(input.title)}
          main={
            main
              ? {
                  id: main,
                  title: lookup(main)?.title ?? "Main product",
                  image: lookup(main)?.image,
                }
              : null
          }
          partners={items
            .filter((item) => item.productId !== main)
            .map((item) => ({
              id: item.productId,
              title: lookup(item.productId)?.title ?? "A product",
              image: lookup(item.productId)?.image,
              quantity: asText(item.quantity),
            }))}
          kind={(asText(input.kind) || "percent") as never}
          value={asText(input.value)}
          device={device}
        />
      );
    }
    case "bogo":
      return <BogoPreview {...props} />;
    case "mix_match":
      return <MixPreview {...props} />;
    case "fbt":
      return <FbtPreview {...props} />;
    case "gift":
      return <GiftPreview {...props} />;
    case "checkbox_upsell":
      return <UpsellPreview {...props} />;
  }
}

/** The step-by-step form for any offer type, with the live preview beside it. */
export function OfferForm({
  type,
  initial,
  isNew,
  currency = "USD",
  shop,
  saving,
  serverProblems,
  onSave,
}: OfferFormProps) {
  const shopify = useAppBridge();
  const [state, setState] = useState<FormState>(initial);
  const [shownProblems, setShownProblems] = useState<string[]>([]);

  // Unsaved changes: Shopify's save bar appears at the top once something is edited, and leaving the page asks first.
  const savedJson = useRef(JSON.stringify(initial.input));
  const dirty = !saving && JSON.stringify(state.input) !== savedJson.current;
  useEffect(() => {
    void (dirty
      ? shopify.saveBar.show(SAVE_BAR)
      : shopify.saveBar.hide(SAVE_BAR));
  }, [dirty, shopify]);
  useEffect(
    () => () => {
      void shopify.saveBar.hide(SAVE_BAR);
    },
    [shopify],
  );
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    shopify.saveBar.leaveConfirmation().then(
      () => blocker.proceed(),
      () => blocker.reset(),
    );
  }, [blocker, shopify]);

  const api: FormApi = {
    input: state.input,
    products: state.products,
    set: (patch) =>
      setState((current) => ({
        ...current,
        input: { ...current.input, ...patch },
      })),
    remember: (picked) =>
      setState((current) => ({
        ...current,
        products: {
          ...current.products,
          ...Object.fromEntries(picked.map((item) => [item.id, item])),
        },
      })),
  };

  const submit = (input: OfferInput) => {
    const result = checkInput(input);
    const problems = "problems" in result ? result.problems : [];
    setShownProblems(problems);
    if (problems.length === 0) onSave(input);
  };

  const problems = [
    ...shownProblems,
    ...serverProblems.filter((text) => !shownProblems.includes(text)),
  ];
  const title = asText(state.input.title);

  const discard = () => {
    setState(initial);
    setShownProblems([]);
  };

  return (
    <>
      <ui-save-bar id={SAVE_BAR} discardConfirmation>
        <button variant="primary" onClick={() => submit(state.input)}>
          Save
        </button>
        <button onClick={discard}>Discard</button>
      </ui-save-bar>
      <CurrencyContext.Provider value={currency}>
        <OfferWizard
          key={asText(state.input.id)}
          heading={
            isNew ? `Create offer: ${TYPE_LABEL[type]}` : title || "Edit offer"
          }
          subtitle={SUBTITLE[type]}
          backHref="/app/offers"
          steps={stepsFor(type, api)}
          preview={(device) => renderPreview(type, api, device)}
          saving={saving}
          problems={problems}
          previewUrl={previewProductUrl(state.input, state.products, shop)}
          onSaveDraft={() => submit({ ...state.input, enabled: false })}
          onSave={() => submit(state.input)}
        />
      </CurrencyContext.Provider>
    </>
  );
}
