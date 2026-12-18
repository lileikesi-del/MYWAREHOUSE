import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SenderFlow } from "@/components/flow/SenderFlow";
import { WriteGate } from "@/components/flow/WriteGate";
import { templateFromParam } from "@/lib/editor/editorLinks";
import { gateConfig, GATE_COOKIE, verifyGateToken } from "@/lib/writeGate";

export const metadata: Metadata = { title: "制作贺卡 · 圣诞信" };

// Reads the pass cookie and env at request time, so the gated shell is never
// prerendered or shared between visitors.
export const dynamic = "force-dynamic";

export default async function EditorPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const templateId = templateFromParam(template);
  const gate = gateConfig();
  if (gate.enabled) {
    const token = (await cookies()).get(GATE_COOKIE)?.value;
    if (!(await verifyGateToken(token, gate))) {
      return <WriteGate question={gate.question} days={gate.days} />;
    }
  }
  // Keyed by template so choosing another card in the gallery starts afresh.
  return <SenderFlow key={templateId} initialTemplate={templateId} />;
}
