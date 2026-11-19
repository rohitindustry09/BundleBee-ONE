import type { CSSProperties, ReactNode } from "react";

/**
 * Loading screens drawn like the pages they stand in for: the same header, the same glass tiles in the
 * same places, with soft shimmering bars where the text and controls will be. They show while a page is
 * on its way, so the layout does not jump when it arrives.
 */

/** One shimmering bar. */
export function Bone({ w = "100%", h = 14, r = 8, style }: { w?: number | string; h?: number | string; r?: number; style?: CSSProperties }) {
  return <span className={r >= 99 ? "bx-skel bx-skel--white" : "bx-skel"} aria-hidden="true" style={{ display: "block", width: w, height: h, borderRadius: r, flex: "none", ...style }} />;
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

function Header({ withAction = true }: { withAction?: boolean }) {
  return (
    <header className="bx-head">
      <div style={{ display: "grid", gap: 10 }}>
        <Bone w={190} h={28} r={10} />
        <Bone w={320} h={13} />
      </div>
      {withAction && <Bone w={110} h={36} r={999} />}
    </header>
  );
}

function Tile({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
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

export function DashboardSkeleton() {
  return (
    <Shell>
      <Header withAction={false} />
      <section className="bx-hero" style={{ animation: "none" }}>
        <div className="bx-hero-main" style={{ alignItems: "flex-start" }}>
          <Bone w={86} h={24} r={999} />
          <Bone w={340} h={34} r={12} style={{ margin: "16px 0 10px" }} />
          <Bone w={420} h={13} style={{ marginBottom: 8 }} />
          <Bone w={280} h={13} style={{ marginBottom: 22 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <Bone w={112} h={36} r={999} />
            <Bone w={100} h={36} r={999} />
          </div>
        </div>
        <div className="bx-hero-facts">
          {[0, 1, 2].map((n) => (
            <div key={n} style={{ display: "grid", gap: 8 }}>
              <Bone w={70} h={11} />
              <Bone w={36} h={26} r={8} />
            </div>
          ))}
        </div>
      </section>
      <div className="bx-bento">
        <Tile className="bx-span-7">
          <Bone w={110} h={16} style={{ marginBottom: 16 }} />
          <div className="bx-offers bx-offers--rows">
            {[0, 1, 2].map((n) => (
              <Row key={n} />
            ))}
          </div>
        </Tile>
        <Tile className="bx-span-5">
          <Bone w={80} h={16} style={{ marginBottom: 8 }} />
          <Bone w={140} h={12} style={{ marginBottom: 16 }} />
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
      <Header />
      <div className="bx-toolbar">
        <Bone w={300} h={36} r={14} />
        <Bone w={170} h={36} r={14} />
        <div className="bx-toolbar-end">
          <Bone w={190} h={38} r={999} />
          <Bone w={210} h={38} r={999} />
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
  return (
    <Shell>
      <Header />
      <Bone w={150} h={38} r={999} />
      <div className="bx-grid bx-tpl-grid" style={{ ["--min" as string]: "320px" }}>
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <Tile key={n} className="bx-tpl">
            <div className="bx-tpl-tags">
              <Bone w={132} h={26} r={999} />
            </div>
            <div className="bx-tpl-stage" style={{ display: "block" }}>
              <Bone w="100%" h="100%" r={14} />
            </div>
            <div className="bx-tpl-body">
              <Bone w="55%" h={16} style={{ marginBottom: 6 }} />
              <Lines rows={2} />
            </div>
            <div className="bx-tpl-foot">
              <Bone w="100%" h={34} r={999} />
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
      <Header />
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
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {[0, 1, 2].map((n) => (
                <Bone key={n} w="100%" h={96} r={16} />
              ))}
            </div>
          </Tile>
        </div>
        <div className="bx-sticky">
          <Tile>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
              <Bone w={100} h={16} />
              <Bone w={150} h={32} r={999} />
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
      <Header withAction={false} />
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
