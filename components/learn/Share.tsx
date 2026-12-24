// Share links built as plain anchors to each service's own share address: no third-party script, widget or logo.
import CopyLink from "./CopyLink";
export default function Share({ url, title }: { url: string; title: string }) {
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const to: [string, string][] = [["تلگرام", `https://t.me/share/url?url=${u}&text=${t}`], ["واتساپ", `https://wa.me/?text=${t}%20${u}`], ["ایکس", `https://x.com/intent/post?url=${u}&text=${t}`], ["لینکدین", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`]];
  return <div className="art-share" role="group" aria-label="هم‌رسانی این مقاله"><span className="muted">هم‌رسانی:</span>
    {to.map(([fa, href]) => <a key={fa} className="btn sm" href={href} target="_blank" rel="noopener noreferrer nofollow">{fa}</a>)}
    <CopyLink url={decodeURI(url)} /></div>;
}
