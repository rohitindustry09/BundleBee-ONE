// Renders the app's own components with sample data into .preview/app.html, so the look can be checked
// in a browser without a Shopify store. It only writes the file when PREVIEW=1; otherwise it just
// checks that the components render.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { TemplateGallery } from "../TemplateGallery";
import { Badge, Button, Card, Empty, Notice, Page, Progress, Stat, Switch, Tabs } from "./ui";

const noop = () => undefined;

function Sample() {
  return (
    <div className="bx">
      <Page title="Dashboard" actions={<Button variant="ghost" small>Refresh</Button>}>
        <section className="bx-status">
          <div className="bx-stack" style={{ gap: 18 }}>
            <div>
              <h1>Your offers are live</h1>
              <p>Everything is set up. Create another offer, or watch how shoppers use the ones you have.</p>
            </div>
            <div className="bx-actions">
              <Button variant="amber">Create offer</Button>
              <Button variant="light">All offers</Button>
            </div>
          </div>
          <Progress done={2} total={3} label="Setup" />
        </section>
        <Notice tone="warn" title="1 offer needs attention" action={<Button small>See which</Button>}>
          A product in it is out of stock or deleted, so it shows less than you set up.
        </Notice>
        <div className="bx-spread">
          <h2 className="bx-h2">Results, last 30 days</h2>
          <Badge tone="ok">Discount live</Badge>
        </div>
        <div className="bx-grid">
          <Stat index={0} label="Orders with an offer" value={42} note="of 120 orders" />
          <Stat index={1} label="Revenue from those orders" value={8420} format={(n) => `$${Math.round(n)}`} />
          <Stat index={2} label="Discounts given" value={610} format={(n) => `$${Math.round(n)}`} />
          <Stat index={3} label="Average order value" value={96} format={(n) => `$${Math.round(n)}`} note={<span className="bx-trend-up">▲ +18%</span>} />
        </div>
        <Card index={1}>
          <h2>Your offers</h2>
          <div className="bx-stack" style={{ gap: 10, marginTop: 12 }}>
            {[
              ["📈", "Buy more, save more", "Quantity breaks · 1 product · 2+ 10%", true, false],
              ["🎁", "Free gift", "Gift · Free gift with any purchase", true, true],
              ["📦", "Complete the set", "Fixed bundle · Main product + 2 more · 15% off", false, false],
            ].map(([icon, title, sum, on, warn], index) => (
              <article key={String(title)} className={`bx-offer${on ? "" : " bx-offer--off"}`} style={{ ["--i" as string]: index }}>
                <span className="bx-offer-icon">{icon}</span>
                <div className="bx-offer-main">
                  <a className="bx-offer-title">{String(title)}</a>
                  <span className="bx-offer-sum">{String(sum)}</span>
                  {warn && <div className="bx-offer-warn">⚠ Gift Card is out of stock, so shoppers will not get the gift.</div>}
                </div>
                <Badge tone={warn ? "warn" : on ? "ok" : "plain"}>{warn ? "Needs attention" : on ? "Active" : "Paused"}</Badge>
                <div className="bx-offer-actions">
                  <Button variant="ghost" small>Edit</Button>
                  <Button variant="ghost" small>Duplicate</Button>
                </div>
                <Switch checked={Boolean(on)} label="toggle" onChange={noop} />
              </article>
            ))}
          </div>
        </Card>
        <Card index={2}>
          <h2>Setup</h2>
          <ol className="bx-steps" style={{ marginTop: 12 }}>
            {[["Create your first offer", "Done", true], ["Turn on BundleBee in your theme", "One switch", false]].map(([title, detail, done], index) => (
              <li key={String(title)} className={`bx-step${done ? " bx-step--done" : ""}`} style={{ ["--i" as string]: index }}>
                <span className="bx-step-mark">{done ? "✓" : index + 1}</span>
                <div className="bx-step-body">
                  <div className="bx-step-title">{String(title)}</div>
                  <div className="bx-step-detail">{String(detail)}</div>
                </div>
                {!done && <Button small>Turn on</Button>}
              </li>
            ))}
          </ol>
        </Card>
        <Tabs label="x" value="all" onChange={noop} options={[{ value: "all", label: "All" }, { value: "on", label: "Active" }]} />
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
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Sample />
      </MemoryRouter>,
    );
    expect(html).toContain("bx-status");
    expect(html).toContain("bx-tpl");
    if (process.env.PREVIEW === "1") {
      const css = readFileSync(resolve(__dirname, "../../styles/ui.css"), "utf8");
      const gift = readFileSync(resolve(__dirname, "../../../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
      mkdirSync(resolve(__dirname, "../../../.preview"), { recursive: true });
      writeFileSync(resolve(__dirname, "../../../.preview/app.html"), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>App preview</title><link rel="stylesheet" href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"><style>${css}</style><style>${gift}</style></head><body>${html}</body></html>`);
    }
  });
});
