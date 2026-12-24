import "server-only";
import { ImageResponse } from "next/og";
import { artSvg, type LogoArt } from "@/lib/logo-art";

// A mark as it really comes out, on one picture (PNG, base64) for the logo agent to look at:
// large on white, at 96 and 32 pixels, and in white on black.
export async function logoSheet(art: LogoArt, colors: { primary: string; accent: string }) {
  const src = (main: string, second: string) => `data:image/svg+xml;base64,${Buffer.from(artSvg(art, { main, second })).toString("base64")}`;
  const own = src(colors.accent, colors.primary);
  const white = src("#FFFFFF", "#FFFFFF");
  const middle = { display: "flex", alignItems: "center", justifyContent: "center" } as const;
  /* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not a page */
  const sheet = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#FFFFFF" }}>
        <div style={{ ...middle, width: 560, height: 560 }}>
          <img src={own} width={500} height={500} />
        </div>
        <div style={{ ...middle, flexDirection: "column", width: 160, height: 560, gap: 80 }}>
          <img src={own} width={96} height={96} />
          <img src={own} width={32} height={32} />
        </div>
        <div style={{ ...middle, width: 280, height: 560, background: "#0B0B0C" }}>
          <img src={white} width={220} height={220} />
        </div>
      </div>
    ),
    { width: 1000, height: 560 },
  );
  /* eslint-enable */
  return Buffer.from(await sheet.arrayBuffer()).toString("base64");
}
