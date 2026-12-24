// Structured data for search engines. The JSON is serialised by ldJson, which escapes "<", ">" and "&", so no value
// (a title, an answer) can end the script element or open another tag.
import { ldJson } from "@/lib/learn/seo";
export default function JsonLd({ data }: { data: unknown[] }) {
  return <>{data.filter(Boolean).map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(d) }} />)}</>;
}
