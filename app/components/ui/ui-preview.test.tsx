// Renders the app's own components with sample data into .preview/app.html, so the look can be checked
// in a browser without a Shopify store. It only writes the file when PREVIEW=1; otherwise it just
// checks that the components render.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { TemplateGallery } from "../TemplateGallery";
import { IconTile } from "./icons";
import { Badge, Button, Card, Empty, Notice, Page, Section, Stat } from "./ui";

const noop = () => undefined;
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

const OFFERS: [string, string, string, boolean, boolean][] = [
  ["trending-up", "Buy more, save more", "Quantity breaks", true, false],
  ["gift", "Free gift", "Free gift", true, true],
  ["package", "Complete the set", "Fixed bundle", false, false],
];

function Sample() {
  return (
    <div className="bx">
      <Page title="Dashboard" actions={<Button small>Refresh</Button>}>
        <section className="bx-hero">
          <div className="bx-hero-main">
            <span className="bx-live">
              <i aria-hidden="true" />
              Live
            </span>
            <h1>Your offers are live</h1>
            <p>Everything is set up. Create another offer, or see how shoppers use the ones you have.</p>
            <div className="bx-actions">
              <Button variant="primary">Create offer</Button>
              <Button>All offers</Button>
            </div>
          </div>
          <dl className="bx-hero-facts">
            <div>
              <dt>Active offers</dt>
              <dd>2</dd>
            </div>
            <div>
              <dt>Total offers</dt>
              <dd>8</dd>
            </div>
            <div>
              <dt>Need attention</dt>
              <dd className="is-warn">1</dd>
            </div>
          </dl>
        </section>
        <Notice tone="warn" title="1 offer needs attention" action={<Button small>See which</Button>}>
          A product in it is out of stock or deleted, so it shows less than you set up.
        </Notice>
        <Section title="Results" note="How your offers did over the last 30 days" action={<Badge tone="ok">Discount live</Badge>} />
        <div className="bx-grid">
          <Stat index={0} icon="bag" label="Orders with an offer" value={42} note="of 120 orders" />
          <Stat index={1} icon="trending-up" label="Revenue from those orders" value={8420} format={money} />
          <Stat index={2} icon="tag" label="Discounts given" value={610} format={money} />
          <Stat index={3} icon="layers" label="Average order value" value={96} format={money} note={<span className="bx-trend-up">▲ +18% vs $81 without</span>} />
        </div>
        <Card index={1}>
          <h2>Top offers</h2>
          <ol className="bx-rank">
            {[
              ["Buy more, save more", "18 orders · $240 off"],
              ["Free gift", "9 orders · $90 off"],
            ].map(([title, sum], index) => (
              <li key={title}>
                <span className="bx-rank-n">{index + 1}</span>
                <a className="bx-rank-title">{title}</a>
                <span className="bx-muted">{sum}</span>
              </li>
            ))}
          </ol>
        </Card>
        <div className="bx-bento">
        <Card index={2} className="bx-span-7">
          <div className="bx-spread" style={{ marginBottom: 14 }}>
            <h2>Your offers</h2>
            <Button variant="ghost" small>
              See all 8 →
            </Button>
          </div>
          <div className="bx-offers bx-offers--rows">
            {OFFERS.map(([icon, title, sum, on, warn], index) => (
              <div key={title} className={`bx-offer${on ? "" : " bx-offer--off"}`} style={{ ["--i" as string]: index }}>
                <IconTile name={icon} />
                <div className="bx-offer-main">
                  <a className="bx-offer-title">{title}</a>
                  <span className="bx-offer-sum">{sum}</span>
                </div>
                <Badge tone={warn ? "warn" : on ? "ok" : "plain"}>{warn ? "Needs attention" : on ? "Active" : "Paused"}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card index={3} className="bx-span-5">
          <h2>Setup</h2>
          <p className="bx-muted" style={{ margin: "0 0 14px" }}>
            2 of 4 steps done
          </p>
          <ol className="bx-steps">
            {[
              ["Create your first offer", "You have 3 offers", true],
              ["Turn on BundleBee in your theme", "One switch in the theme editor", true],
              ["Check an offer on your store", "Open a product page", false],
              ["Remove other bundle apps' discounts", "They can double a discount", false],
            ].map(([title, detail, done], index) => (
              <li key={String(title)} className={`bx-step${done ? " bx-step--done" : ""}`} style={{ ["--i" as string]: index }}>
                <span className="bx-step-mark">{done ? "✓" : index + 1}</span>
                <div className="bx-step-body">
                  <div className="bx-step-title">{String(title)}</div>
                  <div className="bx-step-detail">{String(detail)}</div>
                </div>
                {!done && <Button small>Open</Button>}
              </li>
            ))}
          </ol>
        </Card>
        </div>
        <Card>
          <Empty icon="percent" title="Create your first offer" action={<Button variant="primary">Browse templates</Button>}>
            Start from a template.
          </Empty>
        </Card>
        <TemplateGallery />
      </Page>
    </div>
  );
}

describe("the app's own look", () => {
  test("renders the dashboard pieces and the template gallery", () => {
    noop();
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Sample />
      </MemoryRouter>,
    );
    expect(html).toContain("bx-hero");
    expect(html).toContain("bx-tpl");
    if (process.env.PREVIEW === "1") {
      const css = readFileSync(resolve(__dirname, "../../styles/ui.css"), "utf8");
      const gift = readFileSync(resolve(__dirname, "../../../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
      mkdirSync(resolve(__dirname, "../../../.preview"), { recursive: true });
      writeFileSync(resolve(__dirname, "../../../.preview/app.html"), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>App preview</title><script src="https://cdn.shopify.com/shopifycloud/polaris.js"></script><link rel="stylesheet" href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"><style>${css}</style><style>${gift}</style></head><body>${html}</body></html>`);
    }
  });
});
