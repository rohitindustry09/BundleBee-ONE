import type { ReactNode } from "react";

interface ProductCardProps {
  title: string;
  image?: string;
  /** A short note under the name, such as "Main product". */
  note?: string;
  /** Controls on the right: a quantity field, a remove button. */
  children?: ReactNode;
}

/** A chosen product: its picture, name and any controls, as one card. */
export function ProductCard({ title, image, note, children }: ProductCardProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: 10,
        border: "1px solid #E5E7EB",
        borderRadius: 12,
        background: "#fff",
      }}
    >
      <span
        aria-hidden="true"
        style={{ flex: "none", width: 48, height: 48, borderRadius: 10, overflow: "hidden", background: "#F3F4F6", display: "block" }}
      >
        {image && <img src={image} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "cover" }} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {title}
        </span>
        {note && <span style={{ display: "block", fontSize: 12, color: "#6B7280" }}>{note}</span>}
      </span>
      {children}
    </div>
  );
}
