/**
 * The text of BundleBee's public privacy policy and terms of use, and the company details they carry.
 * This is a draft written from what the app really stores: have it read by a lawyer before the app is
 * submitted, and keep it in step with the app when what it stores changes.
 */

export interface LegalContext {
  appName: string;
  company: string;
  /** The support address, or an empty string when none is set. */
  email: string;
  /** The law the terms are under, for example "India". */
  law: string;
  /** The public address of the app. */
  appUrl: string;
  updated: string;
}

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

const APP = {
  name: "BundleBee",
  summary:
    "BundleBee lets you show bundle offers on your product pages (quantity breaks, fixed bundles, buy X get Y, mix and match, frequently bought together, free gifts and add-ons) and applies the discount to the cart at checkout.",
  collected: [
    "The offers you create (their names, products, rules and discount settings). These are saved in your own store as private app data, not on our servers.",
    "Your plan with us: whether you are on the free, Performance or Unlimited plan, and the date your current billing cycle started.",
    "For billing, a record of each paid order that carried a bundle offer: Shopify's order number, the order total, the bundle amount, the fee, any refund credit, the currency and exchange rate used, and which offers applied. It holds no customer name, email, address or payment detail.",
    "Monthly totals of bundle sales, fees and orders, so we can apply the free orders and the monthly limit.",
    "Anonymous daily counts for each offer: how many times it was seen, used and added to the cart on your storefront.",
  ],
  third: [
    "Charges are made through Shopify's own billing, so Shopify handles the payment details. We never see or store any card or bank detail.",
    "To turn an order in another currency into US dollars we ask public exchange-rate services (the European Central Bank's daily rates and ExchangeRate-API) for the rate. We send only the three-letter currency code, never your store, your orders or any customer detail.",
  ],
  retention_extra:
    "Order and fee records are also deleted automatically 24 months after they were made, and the daily offer counts after 24 months, even if you stay installed.",
  content_terms: [
    "You are responsible for your offers and the discounts they give. Check the preview and test an offer before you turn it on, and make sure it follows the law and your store's policies.",
    "Fees are worked out from the bundle items in paid orders that carried one of your offers. Prices are set in US dollars whatever currency your store sells in. Shopify shows them to you in your billing currency where it supports one, and converts each charge when it issues it. To work out a fee, an order in another currency is turned into dollars at that day's exchange rate, and the rate is kept with the order so a refund is credited at the same rate. Test orders are not counted or charged.",
  ],
  storefront:
    "The part of BundleBee that shoppers see on your storefront does not use cookies, does not store any identifier for a shopper and does not collect personal information. It only reports that an offer was seen, used or added to the cart, as a count with no link to a person, through your store's own address.",
  fees: "BundleBee is free to install and has three plans. Free: the first 10 bundle orders each month cost nothing. Performance: you pay only when bundles sell, 1% of bundle sales up to $2,000 a month and 0.5% above that, never more than $5 on one order and never more than $49 in a 30-day billing period, and the first 10 bundle orders each month are free. Unlimited: a flat $49 a month with every bundle order included and no fee per order. Only the bundle items of an order count, not the whole cart. Charges are added to your Shopify invoice, and the fee on a refunded or cancelled order is taken off. You choose, change or cancel your plan on Shopify's own plan page, and no fee or monthly charge applies until you do; until then you stay on the free plan, and when its free orders are used up your offers pause until you choose a plan. Uninstalling ends your plan and charges stop at once.",
} as const;

export const LEGAL_UPDATED = "21 December 2026";

/** The company details come from the environment, so they are set once on the server. */
export function legalContext(env: Record<string, string | undefined> = process.env): LegalContext {
  return {
    appName: APP.name,
    company: env.LEGAL_COMPANY?.trim() || "Tech Monkies",
    email: env.SUPPORT_EMAIL?.trim() || "",
    law: env.LEGAL_LAW?.trim() || "India",
    appUrl: (env.SHOPIFY_APP_URL ?? "").replace(/\/+$/, ""),
    updated: LEGAL_UPDATED,
  };
}

const contactLine = (c: LegalContext): string =>
  c.email ? `Write to us at ${c.email}.` : "Contact us through the support link on the app's Shopify App Store listing.";

export function privacySections(c: LegalContext): LegalSection[] {
  const n = c.appName;
  return [
    {
      title: "Who we are",
      paragraphs: [`${n} is a Shopify app made by ${c.company}. This policy explains what ${n} stores when you install it, why, and how to have it deleted.`],
    },
    { title: `What ${n} does`, paragraphs: [APP.summary] },
    {
      title: "Information we collect",
      items: [
        "Your store's address (the myshopify.com domain), and the access token Shopify gives the app when you install it. This lets the app act in your store.",
        "The name, email address and Shopify user id of the staff member who opens the app, as Shopify supplies them with the login, so the app can keep that person signed in.",
        ...APP.collected,
      ],
    },
    {
      title: "Your customers' information",
      paragraphs: [
        `${n} does not collect, store or use personal information about your store's customers or shoppers. When an order is paid, the app reads the amounts and the discounts on it to work out the bundle total and the fee, and keeps only those numbers and the order number.`,
        APP.storefront,
      ],
    },
    {
      title: "How we use it",
      paragraphs: [
        `We use the information only to run ${n} for your store: to show your offers, to work out and bill fees, to show you the results, and to keep the app working. We do not sell it and we do not use it for advertising.`,
      ],
    },
    {
      title: "Who we share it with",
      paragraphs: [
        `Your information is stored on servers that ${c.company} runs with its hosting provider. We share it with no one else, except as the law requires.`,
        ...APP.third,
      ],
    },
    {
      title: "How long we keep it, and deletion",
      items: [
        "When you uninstall the app, the saved login for your store is removed at once, and billing stops.",
        "About 48 hours after you uninstall, Shopify tells us to erase the store's data, and we delete everything we hold about it: the login, the plan record, the order and fee records, the monthly totals and the daily offer counts.",
        APP.retention_extra,
        "You can also ask us to delete your data at any time.",
      ],
    },
    {
      title: "Security",
      paragraphs: [
        "All traffic to the app uses HTTPS. Access tokens and other credentials are kept on private servers and in a database that only the app can reach. Every request from Shopify, and every report from your storefront, is checked against Shopify's signature before it is accepted. No system is perfectly secure, and we cannot promise it, but we work to protect your data and fix problems quickly.",
      ],
    },
    {
      title: "Your rights",
      paragraphs: [
        "You can ask what we hold about your store, ask us to correct it, or ask us to delete it. If privacy law where you live gives you more rights, we will respect them. " + contactLine(c),
      ],
    },
    {
      title: "Changes to this policy",
      paragraphs: ["When we change this policy we change the date at the top. If a change is significant, we will tell merchants in the app."],
    },
    { title: "Contact", paragraphs: [`${c.company}. ${contactLine(c)}`] },
  ];
}

export function termsSections(c: LegalContext): LegalSection[] {
  const n = c.appName;
  return [
    {
      title: "Agreement",
      paragraphs: [`These terms are between you (the store owner who installs ${n}) and ${c.company}. By installing or using ${n} you agree to them. If you do not agree, do not install the app.`],
    },
    { title: "The service", paragraphs: [APP.summary] },
    {
      title: "Your store and your responsibilities",
      items: [
        "You must have the right to install apps in the store, and keep your Shopify account secure.",
        "Use the app lawfully. Do not misuse it, try to break or overload it, or use it to harm anyone.",
        ...APP.content_terms,
      ],
    },
    { title: "Fees", paragraphs: [APP.fees] },
    {
      title: "Availability and changes",
      paragraphs: [`We work to keep ${n} running, but we do not promise it will always be available or free of errors. We may change or stop features, and will give notice of changes that matter. We will not raise the fees for a store that has approved the plan without asking it to approve the new terms.`],
    },
    {
      title: "No warranty",
      paragraphs: [`${n} is provided as it is. To the fullest extent the law allows, we give no warranties, whether stated or implied, including about fitness for a particular purpose, or that an offer will increase your sales.`],
    },
    {
      title: "Limit of liability",
      paragraphs: [`To the fullest extent the law allows, ${c.company} is not liable for indirect or consequential loss, or for lost profit, sales or data, arising from the use of ${n}. Our total liability for any claim is limited to the fees you paid for ${n} in the three months before the claim.`],
    },
    {
      title: "Ending these terms",
      paragraphs: [`You can stop at any time by cancelling the plan in the app or uninstalling ${n}. We may suspend or end access if these terms are broken or the law requires it. What happens to your data is described in our privacy policy.`],
    },
    {
      title: "Governing law",
      paragraphs: [`These terms are governed by the laws of ${c.law}, and the courts there have jurisdiction, except where the law of your country gives you rights that cannot be waived.`],
    },
    {
      title: "Changes and contact",
      paragraphs: [`We may update these terms, and will change the date at the top when we do. Continued use after a change means you accept it. ${contactLine(c)}`],
    },
  ];
}
