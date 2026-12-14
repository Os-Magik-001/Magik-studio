import { ImageResponse } from "next/og";
import { accentInk, brandInitials } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";

// The app's icon on a phone's home screen (and in its app switcher), at the sizes phones ask for:
// /icons/180.png for an iPhone, 192 and 512 for the web app manifest. The studio's own icon when
// it gave one, else its initials on its accent colour, like the browser tab's (/brand-icon.svg).
const SIZES = new Set([180, 192, 512]);

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const size = Number(file.replace(/\.png$/, ""));
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const brand = await getBrand();
  const own = brand.appleIcon ?? brand.icon;
  const letters = brandInitials(brand).replace(/[^A-Z0-9]/g, "") || "•";
  // The studio's icon, fetched here and handed over as data (the image renderer won't fetch it).
  const picture = own && /\.(png|jpe?g|webp)(\?|$)/i.test(own) ? await asData(own.startsWith("/") ? new URL(own, _request.url).toString() : own) : null;
  return new ImageResponse(
    picture ? (
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
      <img src={picture} width={size} height={size} style={{ width: size, height: size, objectFit: "cover" }} />
    ) : (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: brand.accent, color: accentInk(brand), fontSize: Math.round(size * (letters.length > 1 ? 0.42 : 0.52)), fontWeight: 700, letterSpacing: -size * 0.01 }}>{letters}</div>
    ),
    { width: size, height: size, headers: { "cache-control": "public, max-age=3600" } },
  );
}

async function asData(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpeg|webp)/.test(type)) return null;
    return `data:${type.split(";")[0]};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}
