import { Link } from "react-router";
import type { LegalContext, LegalSection } from "../lib/legal";
import styles from "./LegalDocument.module.css";

/** A public page of plain text: the privacy policy or the terms. It needs no login. */
export function LegalDocument({
  title,
  context,
  sections,
  current,
}: {
  title: string;
  context: LegalContext;
  sections: LegalSection[];
  current: "privacy" | "terms";
}) {
  return (
    <main className={styles.page}>
      <article className={styles.doc}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meta}>
          {context.appName} by {context.company} · Last updated {context.updated}
        </p>
        {sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs?.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.items && (
              <ul>
                {section.items.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <nav className={styles.nav} aria-label="Legal pages">
          <Link to="/">About BundleBee</Link>
          {current === "privacy" ? <Link to="/terms">Terms of use</Link> : <Link to="/privacy">Privacy policy</Link>}
        </nav>
      </article>
    </main>
  );
}
