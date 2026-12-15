"use client";

import { usePathname } from "next/navigation";

/**
 * Mainland ICP filing number.
 *
 * 工信部 requires every filed site to show its 备案号 in the footer of the
 * homepage, linked to beian.miit.gov.cn. The number is injected at build time
 * (NEXT_PUBLIC_ICP_BEIAN="豫ICP备2026000000号-1"), so the repo stays clean for
 * the Cloudflare deployment, which has no filing.
 *
 * Fixed to the bottom-right instead of a flow-level <footer>: the card and
 * editor pages are full-viewport scenes, and a block-level footer would add a
 * scrollbar under the 3D canvas.
 */
const ICP_BEIAN = process.env.NEXT_PUBLIC_ICP_BEIAN?.trim();

export function SiteFooter() {
  const pathname = usePathname();

  if (!ICP_BEIAN) return null;
  // The editor is a single-screen canvas; a badge there would sit on the toolbar.
  if (pathname?.startsWith("/editor")) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pb-1.5">
      <a
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noreferrer noopener"
        className="pointer-events-auto rounded-full bg-white/70 px-2.5 py-0.5 text-[11px] leading-4 text-stone-500 backdrop-blur-sm transition-colors hover:text-stone-700"
      >
        {ICP_BEIAN}
      </a>
    </div>
  );
}
