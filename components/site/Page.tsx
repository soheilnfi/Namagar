// Building blocks for company pages: dark hero band, light content band, feature cards.
import { Icon } from "@/components/icons";
import HeroArt, { type ArtName } from "./HeroArt";

export function Hero({ art, eyebrow, a, b, lead, children }: { art?: ArtName; eyebrow?: string; a: string; b?: string; lead?: React.ReactNode; children?: React.ReactNode }) {
  return <section className="st-band dark st-page-hero" data-tone="dark"><div className={`st-wrap ${art ? "with-art" : ""}`}><div>
    {eyebrow && <div className="st-eyebrow" style={{ padding: 0, marginBottom: 14 }} data-reveal>{eyebrow}</div>}
    <h1 className="st-h1" data-reveal><span>{a}</span>{b && <span className="dim">{b}</span>}</h1>
    {lead && <p className="st-lead" data-reveal>{lead}</p>}{children && <div data-reveal>{children}</div>}
  </div>{art && <HeroArt name={art} />}</div></section>;
}
export function Band({ tone = "light", alt, title, sub, children, id }: { tone?: "light" | "dark"; alt?: boolean; title?: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; id?: string }) {
  return <section id={id} className={`st-band ${tone} ${alt ? "alt" : ""}`} data-tone={tone}><div className="st-wrap">
    {title && <h2 className="st-h2" data-reveal>{title}</h2>}{sub && <p className="st-p" data-reveal>{sub}</p>}{children}
  </div></section>;
}
export function Cards({ items, cols = 3 }: { items: { t: string; d: React.ReactNode; chip?: string; href?: string }[]; cols?: 2 | 3 }) {
  return <div className={cols === 2 ? "st-grid2" : "st-grid3"}>{items.map((x) => {
    const inner = <>{x.chip && <span className="st-chip">{x.chip}</span>}<h3>{x.t}</h3><p>{x.d}</p>{x.href && <span className="st-more">بیشتر <Icon n="left" size={15} /></span>}</>;
    return x.href ? <a key={x.t} href={x.href} className="st-card" data-reveal>{inner}</a> : <div key={x.t} className="st-card" data-reveal>{inner}</div>;
  })}</div>;
}
