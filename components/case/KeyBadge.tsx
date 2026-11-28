import { Badge } from "@/components/ui/Badge";
import type { ProviderFlags } from "@/lib/providers";

/** Keyless operation is a feature — badge says so (plan.md §6). */
export function KeyBadge({ flags }: { flags: ProviderFlags }) {
  const offline = flags.stt === "browser" && flags.llm === "local";
  if (offline) {
    return (
      <Badge tone="good">
        <span lang="hi">ऑफ़लाइन मोड · कोई key नहीं चाहिए</span>
      </Badge>
    );
  }
  return (
    <Badge tone="neutral">
      stt:{flags.stt} · llm:{flags.llm}
    </Badge>
  );
}
