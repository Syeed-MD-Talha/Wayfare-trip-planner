import "@openuidev/react-ui/styles/index.css";

import CloudChat from "@/components/cloud-chat";
import { getCustomModelName, getProviderMode } from "@/lib/provider";

export const dynamic = "force-dynamic";

export default function Page() {
  // Only the mode and model name reach the browser, never a key.
  return <CloudChat mode={getProviderMode()} customModel={getCustomModelName()} />;
}
