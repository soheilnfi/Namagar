import { GLOSSARY } from "@/lib/learn/content";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/learn/glossary");
export default function Page() {
  const items = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "fa"));
  return (
    <>
      <h1 className="page-title">واژه‌نامه‌ی بازار</h1>
      <p className="page-sub">اصطلاح‌هایی که در نماگر و تحلیل‌ها می‌بینید، به زبان ساده.</p>
      <div className="panel" style={{ maxWidth: 900 }}>
        <dl className="glossary">{items.map((g) => <div key={g.term} id={g.term}><dt>{g.term}{g.en && <span className="muted ltr"> {g.en}</span>}</dt><dd>{g.def}</dd></div>)}</dl>
      </div>
    </>
  );
}
