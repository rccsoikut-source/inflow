import "server-only";
import { cookies } from "next/headers";
import {
  DEFAULT_CUSTOMER_TAGS,
  DEFAULT_INBOX_TABS,
  type CustomerTagConfig,
  type InboxTabConfig,
  type Language,
} from "./i18n";

/** Get the user's active language from cookies. Defaults strictly to 'en'. */
export async function getLanguage(): Promise<Language> {
  const c = await cookies();
  const val = c.get("inflow_lang")?.value;
  return val === "bn" ? "bn" : "en";
}

/** Get the configured tabs & tags from cookies or default */
export async function getTabsConfig(): Promise<{
  inboxTabs: InboxTabConfig[];
  customerTags: CustomerTagConfig[];
}> {
  const c = await cookies();
  const raw = c.get("inflow_tabs_config")?.value;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.inboxTabs) && Array.isArray(parsed.customerTags)) {
        return parsed;
      }
    } catch {
      // ignore
    }
  }
  return {
    inboxTabs: DEFAULT_INBOX_TABS,
    customerTags: DEFAULT_CUSTOMER_TAGS,
  };
}
