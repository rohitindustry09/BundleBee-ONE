import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { Brand } from "../../lib/brand";

const EMPTY: Brand = { accent: "", soft: "", radius: null };
const BrandContext = createContext<Brand>(EMPTY);

/** The brand colours from Settings, for every preview in the app to wear. */
export function BrandProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}

export const useBrand = () => useContext(BrandContext);
