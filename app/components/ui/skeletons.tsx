import type { CSSProperties, ReactNode } from "react";
import { DEFAULT_ICON } from "../../lib/offer-icons";
import { TEMPLATES, TYPE_LABEL } from "../../lib/offer-templates";
import { Icon } from "./icons";
import { SInput, SSelect, STabs } from "./controls";
import { Button } from "./ui";

/**
 * Loading screens drawn like the pages they stand in for. Whatever never changes from one visit to the next
 * (page titles, headings, labels, buttons, template names) is shown as it really is; only what depends on the
 * store (numbers, offers, product pictures) is a shimmering bar.
 */

/** One shimmering bar. */
export function Bone({
  w = "100%",
  h = 14,
  r = 8,
  style,
}: {
  w?: number | string;
  h?: number | string;
  r?: number;
  style?: CSSProperties;
}) {
  return (
    <span
      className={r >= 99 ? "bx-skel bx-skel--white" : "bx-skel"}
      aria-hidden="true"
      style={{
        display: "block",
        width: w,
        height: h,
        borderRadius: r,
        flex: "none",
        ...style,
      }}
    />
  );
}

const Lines = ({ rows, last = "60%" }: { rows: number; last?: string }) => (
  <div style={{ display: "grid", gap: 8 }}>
    {Array.from({ length: rows }, (_, index) => (
      <Bone key={index} w={index === rows - 1 ? last : "100%"} h={12} />
    ))}
  </div>
);

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="bx-page bx-skeleton" aria-busy="true" aria-label="Loading">
      {children}
    </main>
  );
}

/** The page header: the real title and subtitle when the page has fixed ones, bars when it does not. */
function Header({
  title,
  subtitle,
  actions,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="bx-head">
      <div>
        {title ? (
          <h1 className="bx-title">{title}</h1>
        ) : (
          <Bone w={190} h={28} r={10} />
        )}
        {subtitle ? (
          <p className="bx-sub">{subtitle}</p>
        ) : (
          <Bone w={320} h={13} style={{ marginTop: 10 }} />
        )}
      </div>
      {actions && <div className="bx-actions">{actions}</div>}
    </header>
  );
}

function Tile({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <section className={`bx-card ${className}`} style={style}>
      {children}
    </section>
  );
}

const Row = () => (
  <div className="bx-offer" style={{ animation: "none" }}>
    <Bone w={36} h={36} r={12} />
    <div style={{ flex: 1, display: "grid", gap: 7 }}>
      <Bone w="42%" h={14} />
      <Bone w="62%" h={11} />
    </div>
    <Bone w={64} h={22} r={999} />
    <Bone w={36} h={20} r={999} />
  </div>
);

const noop = () => undefined;

export function DashboardSkeleton() {
  return (
    <Shell>
      <Header title="Hive" subtitle="Your offers and your store at a glance" />
      <section className="bx-hero" style={{ animation: "none" }}>
        <div className="bx-hero-main" style={{ alignItems: "flex-start" }}>
          <Bone w={86} h={24} r={999} />
          <Bone w={340} h={34} r={12} style={{ margin: "16px 0 10px" }} />
          <Bone w={420} h={13} style={{ marginBottom: 8 }} />
          <Bone w={280} h={13} style={{ marginBottom: 22 }} />
          <div className="bx-actions">
            <Button variant="primary" to="/app/templates">
              Create offer
            </Button>
            <Button to="/app/offers">All offers</Button>
          </div>
        </div>
        <dl className="bx-hero-facts">
          {["Active offers", "Total offers", "Need attention"].map((label) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Bone w={34} h={26} r={8} style={{ marginTop: 4 }} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="bx-bento">
        <Tile className="bx-span-7">
          <h2 style={{ marginBottom: 14 }}>Your offers</h2>
          <div className="bx-offers bx-offers--rows">
            {[0, 1, 2].map((n) => (
              <Row key={n} />
            ))}
          </div>
        </Tile>
        <Tile className="bx-span-5">
          <h2>Setup</h2>
          <Bone w={140} h={12} style={{ margin: "4px 0 16px" }} />
          <div style={{ display: "grid", gap: 8 }}>
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className="bx-step" style={{ animation: "none" }}>
                <Bone w={24} h={24} r={999} />
                <div style={{ flex: 1, display: "grid", gap: 6 }}>
                  <Bone w="60%" h={13} />
                  <Bone w="80%" h={11} />
                </div>
              </div>
            ))}
          </div>
        </Tile>
      </div>
    </Shell>
  );
}

export function OffersSkeleton() {
  return (
    <Shell>
      <Header
        title="Offers"
        actions={
          <Button variant="primary" to="/app/templates">
            Create offer
          </Button>
        }
      />
      <div className="bx-toolbar">
        <SInput
          label="Search offers"
          placeholder="Search offers"
          value=""
          onChange={noop}
        />
        <SSelect
          label="Type"
          value="all"
          onChange={noop}
          options={[
            { value: "all", label: "All types" },
            ...Object.entries(TYPE_LABEL).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
        <div className="bx-toolbar-end">
          <STabs
            label="Status"
            value="all"
            onChange={noop}
            options={[
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "paused", label: "Paused" },
            ]}
          />
          <STabs
            label="Layout"
            value="list"
            onChange={noop}
            options={[
              { value: "list", label: "List" },
              { value: "cards", label: "Cards" },
              { value: "compact", label: "Compact" },
            ]}
          />
        </div>
      </div>
      <div className="bx-offers bx-offers--list">
        {[0, 1, 2, 3, 4].map((n) => (
          <Row key={n} />
        ))}
      </div>
    </Shell>
  );
}

export function TemplatesSkeleton() {
  const featured = TEMPLATES.filter((template) => template.featured);
  return (
    <Shell>
      <Header
        title="Honeycomb"
        subtitle="Pick a ready-made offer to start from. Each card shows what shoppers will see, and you can change everything after."
        actions={<Button to="/app/offers">My offers</Button>}
      />
      <div className="bx-tpl-tabs">
        <STabs
          label="Templates to show"
          value="popular"
          onChange={noop}
          options={[
            { value: "popular", label: "Popular" },
            { value: "all", label: `All ${TEMPLATES.length}` },
          ]}
        />
      </div>
      <div
        className="bx-grid bx-tpl-grid"
        style={{ ["--min" as string]: "320px" }}
      >
        {featured.map((template) => (
          <Tile key={template.id} className={`bx-tpl bx-tpl--${template.type}`}>
            <div className="bx-tpl-tags">
              <span className="bx-type-pill" data-type={template.type}>
                <span className="bx-type-ico">
                  <Icon name={DEFAULT_ICON[template.type]} size={11} />
                </span>
                {TYPE_LABEL[template.type]}
              </span>
            </div>
            <div className="bx-tpl-stage" style={{ display: "block" }}>
              <Bone w="100%" h="100%" r={14} />
            </div>
            <div className="bx-tpl-body">
              <h2 className="bx-tpl-name">{template.name}</h2>
              <p className="bx-tpl-desc">{template.description}</p>
            </div>
            <div className="bx-tpl-foot">
              <Button
                full
                variant="primary"
                to={`/app/offers/new?template=${template.id}`}
              >
                Use this template
              </Button>
            </div>
          </Tile>
        ))}
      </div>
    </Shell>
  );
}

export function EditorSkeleton() {
  const field = (label: number) => (
    <div style={{ display: "grid", gap: 8 }}>
      <Bone w={label} h={12} />
      <Bone w="100%" h={38} r={14} />
    </div>
  );
  return (
    <Shell>
      <Header
        actions={
          <>
            <Button variant="ghost">Save as draft</Button>
            <Button variant="primary">Save offer</Button>
          </>
        }
      />
      <div className="bx-editor">
        <div className="bx-editor-main">
          <Tile>
            <Bone w={90} h={16} style={{ marginBottom: 16 }} />
            <div style={{ display: "grid", gap: 16 }}>
              {field(80)}
              {field(120)}
              <Bone w="100%" h={64} r={14} />
            </div>
          </Tile>
          <Tile>
            <Bone w={90} h={16} style={{ marginBottom: 16 }} />
            <div style={{ display: "grid", gap: 16 }}>
              {field(100)}
              {field(70)}
            </div>
          </Tile>
          <Tile>
            <Bone w={70} h={16} style={{ marginBottom: 16 }} />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 10,
              }}
            >
              {[0, 1, 2].map((n) => (
                <Bone key={n} w="100%" h={96} r={16} />
              ))}
            </div>
          </Tile>
        </div>
        <div className="bx-sticky">
          <Tile>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <h2 style={{ margin: 0 }}>Live preview</h2>
              <STabs
                label="Preview size"
                value="desktop"
                onChange={noop}
                options={[
                  { value: "desktop", label: "Desktop" },
                  { value: "mobile", label: "Mobile" },
                ]}
              />
            </div>
            <Bone w="100%" h={260} r={16} />
          </Tile>
        </div>
      </div>
    </Shell>
  );
}

export function PlainSkeleton() {
  return (
    <Shell>
      <Header />
      {[0, 1, 2].map((n) => (
        <Tile key={n}>
          <Bone w={160} h={16} style={{ marginBottom: 14 }} />
          <Lines rows={3} />
        </Tile>
      ))}
    </Shell>
  );
}

/** The loading screen for the page at this address. */
export function skeletonFor(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/app") return <DashboardSkeleton />;
  if (path === "/app/offers") return <OffersSkeleton />;
  if (path.startsWith("/app/offers/")) return <EditorSkeleton />;
  if (path === "/app/templates") return <TemplatesSkeleton />;
  return <PlainSkeleton />;
}
