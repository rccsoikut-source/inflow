export type Language = "en" | "bn";

export type InboxTabConfig = {
  id: string;
  labelEn: string;
  labelBn: string;
  visible: boolean;
};

export type TagColor = "jade" | "amber" | "sky" | "coral" | "violet" | "slate";

export type CustomerTagConfig = {
  id: string;
  labelEn: string;
  labelBn: string;
  color: TagColor;
  visible: boolean;
};

export const DEFAULT_INBOX_TABS: InboxTabConfig[] = [
  { id: "waiting", labelEn: "Needs reply", labelBn: "উত্তর প্রয়োজন", visible: true },
  { id: "mine", labelEn: "Mine", labelBn: "আমার মেসেজ", visible: true },
  { id: "open", labelEn: "All open", labelBn: "সকল ওপেন", visible: true },
  { id: "closed", labelEn: "Closed", labelBn: "ক্লোজড", visible: true },
];

export const DEFAULT_CUSTOMER_TAGS: CustomerTagConfig[] = [
  { id: "Potential", labelEn: "Potential", labelBn: "পটেনশিয়াল", color: "jade", visible: true },
  { id: "Interested", labelEn: "Interested", labelBn: "আগ্রহী", color: "amber", visible: true },
  { id: "Customer", labelEn: "Customer", labelBn: "কাস্টমার", color: "sky", visible: true },
  { id: "Spam", labelEn: "Spam", labelBn: "স্প্যাম", color: "coral", visible: true },
];

export const TAG_COLOR_CLASSES: Record<
  TagColor,
  {
    badge: string;
    pill: string;
    activeBorder: string;
  }
> = {
  jade: {
    badge: "bg-jade/15 text-jade-deep font-semibold",
    pill: "text-jade border-jade/40 bg-jade/10",
    activeBorder: "bg-jade text-white border-jade",
  },
  amber: {
    badge: "bg-amber/15 text-amber-deep font-semibold",
    pill: "text-amber border-amber/40 bg-amber/10",
    activeBorder: "bg-amber text-white border-amber",
  },
  sky: {
    badge: "bg-sky-100 text-sky-700 font-semibold",
    pill: "text-sky-700 border-sky-300 bg-sky-50",
    activeBorder: "bg-sky-600 text-white border-sky-600",
  },
  coral: {
    badge: "bg-coral/15 text-coral font-semibold",
    pill: "text-coral border-coral/40 bg-coral/10",
    activeBorder: "bg-coral text-white border-coral",
  },
  violet: {
    badge: "bg-purple-100 text-purple-700 font-semibold",
    pill: "text-purple-700 border-purple-300 bg-purple-50",
    activeBorder: "bg-purple-600 text-white border-purple-600",
  },
  slate: {
    badge: "bg-slate-100 text-slate-700 font-semibold",
    pill: "text-slate-700 border-slate-300 bg-slate-50",
    activeBorder: "bg-slate-600 text-white border-slate-600",
  },
};

export const translations = {
  en: {
    // Navigation
    nav_today: "Today",
    nav_inbox: "Inbox",
    nav_leads: "Leads",
    nav_calendar: "Calendar",
    nav_analytics: "Analytics",
    nav_settings: "Settings",

    // Inbox
    inbox_title: "Inbox",
    pick_conversation: "Pick a conversation",
    pick_conversation_desc:
      "Messenger, Instagram and WhatsApp messages and comments all land here. The longest wait is at the top.",
    bulk_message: "Bulk Message",
    page_filter_label: "Filter by Page / Channel:",
    all_pages: "All Pages",
    customer_tags_label: "Customer Category:",
    all_customers: "All Customers",
    nobody_waiting: "Nobody is waiting on a reply.",
    no_conversations: "No conversations here.",
    no_conversations_filter: "No conversations found for this page or filter.",
    assigned_to: "Assigned to",
    unassigned: "Unassigned",
    close_conv: "Close",
    snooze_conv: "Snooze",
    reopen_conv: "Reopen",
    customer_tags_title: "Customer Tags & Segment",
    add_custom_tag: "+ Add custom tag…",
    saving: "Saving…",
    customize_tabs: "Customize Tabs",

    // Bulk Message Modal
    bulk_title: "📢 Bulk Announcement",
    select_page_channel: "Select Page / Channel:",
    all_pages_channels: "All Pages & Channels",
    customer_segment_filter: "Filter by Customer Segment:",
    exclude_spam: "Exclude Spam customers",
    customers_found: "Recipients found:",
    select_all: "Select All",
    uncheck_all: "Uncheck all",
    no_recipients_found: "No customers match this filter.",
    quick_templates: "Quick Templates:",
    tpl_offer_title: "🎁 Special Offer",
    tpl_offer_text:
      "Hello! We have an exclusive limited-time offer for our valued customers. Reply to this message to learn more!",
    tpl_new_title: "✨ New Collection",
    tpl_new_text:
      "Our brand new collection has just arrived! Browse our latest items or message us here for details.",
    tpl_followup_title: "📞 Follow-up",
    tpl_followup_text:
      "Hope you're having a great day! Would you like to confirm your order or need any assistance? We're here to help.",
    write_message_label: "Write your message or announcement:",
    chars_count: "chars",
    message_placeholder: "Type your announcement or broadcast message here…",
    target_customers: "Target:",
    cancel: "Cancel",
    send_now: "Send Announcement",
    sending: "Sending…",
    bulk_success: "Successfully sent message to {count} customers!",

    // Settings
    settings_title: "Settings",
    tab_channels: "Channels",
    tab_team: "Team",
    tab_pipeline: "Pipeline",
    tab_replies: "Saved replies",
    tab_account: "Your account",
    tab_tabs: "Custom Tabs & Tags",
    tab_preferences: "Preferences & Language",
    language_label: "Interface Language",
    language_desc: "Choose your preferred interface language. Changes apply across the entire application.",
    save_preferences: "Save Preferences",
    custom_tabs_title: "Customize Inbox Tabs & Customer Tags",
    custom_tabs_desc: "Reorder, rename, or add custom tabs and customer categories according to your workflow.",
    inbox_tabs_header: "Inbox View Tabs",
    customer_tags_header: "Customer Category & Segment Tags",
    add_new_tag: "Add New Category Tag",
    tag_name: "Tag Name",
    tag_color: "Color",
    tag_preview: "Preview",
    actions: "Actions",
    saved_successfully: "Settings saved successfully!",
  },
  bn: {
    // Navigation
    nav_today: "আজকের কাজ",
    nav_inbox: "ইনবক্স",
    nav_leads: "লিডস",
    nav_calendar: "ক্যালেন্ডার",
    nav_analytics: "অ্যানালিটিক্স",
    nav_settings: "সেটিংস",

    // Inbox
    inbox_title: "ইনবক্স",
    pick_conversation: "একটি কনভারসেশন নির্বাচন করুন",
    pick_conversation_desc:
      "মেসেঞ্জার, ইনস্টাগ্রাম এবং হোয়াটসঅ্যাপের সব মেসেজ ও কমেন্ট এখানে আসে।",
    bulk_message: "বাল্ক মেসেজ",
    page_filter_label: "পেজ বা চ্যানেল ফিল্টার:",
    all_pages: "সব পেজ",
    customer_tags_label: "কাস্টমার ক্যাটাগরি:",
    all_customers: "সব কাস্টমার",
    nobody_waiting: "কারো কোনো রিপ্লাই বাকি নেই।",
    no_conversations: "এখানে কোনো কনভারসেশন নেই।",
    no_conversations_filter: "এই পেজ বা ফিল্টারে কোনো কনভারসেশন পাওয়া যায়নি।",
    assigned_to: "অ্যাসাইন করা হয়েছে",
    unassigned: "আনঅ্যাসাইনড",
    close_conv: "ক্লোজ করুন",
    snooze_conv: "স্নুজ করুন",
    reopen_conv: "রিওপেন করুন",
    customer_tags_title: "কাস্টমার ট্যাগ ও সেগমেন্ট",
    add_custom_tag: "+ কাস্টম ট্যাগ যোগ করুন…",
    saving: "সংরক্ষণ হচ্ছে…",
    customize_tabs: "ট্যাব কাস্টমাইজেশন",

    // Bulk Message Modal
    bulk_title: "📢 বাল্ক মেসেজ ও এনাউন্সমেন্ট",
    select_page_channel: "পেজ বা চ্যানেল নির্বাচন করুন:",
    all_pages_channels: "সবগুলো পেজ ও চ্যানেল",
    customer_segment_filter: "কাস্টমার সেগমেন্ট ফিল্টার:",
    exclude_spam: "স্প্যাম কাস্টমার বাদ দিন",
    customers_found: "পাওয়া গেছে:",
    select_all: "সবাইকে সিলেক্ট করুন",
    uncheck_all: "সব আনচেক করুন",
    no_recipients_found: "এই ফিল্টারে কোনো কাস্টমার পাওয়া যায়নি।",
    quick_templates: "কুইক টেমপ্লেট:",
    tpl_offer_title: "🎁 বিশেষ অফার",
    tpl_offer_text:
      "আসসালামু আলাইকুম! আমাদের সম্মানিত কাস্টমারদের জন্য সীমিত সময়ের বিশেষ অফার চলছে। বিস্তারিত জানতে রিপ্লাই দিন।",
    tpl_new_title: "✨ নতুন কালেকশন",
    tpl_new_text:
      "আমাদের নতুন স্টক চলে এসেছে! এক্সক্লুসিভ কালেকশন দেখতে এখনই আমাদের পেজ ভিজিট করুন অথবা মেসেজে জানান।",
    tpl_followup_title: "📞 ফলোআপ",
    tpl_followup_text:
      "আশা করি ভালো আছেন! আপনার পছন্দের আইটেমটি কি কনফার্ম করতে চান? আমরা আপনাকে সাহায্য করতে প্রস্তুত।",
    write_message_label: "মেসেজ বা এনাউন্সমেন্ট লিখুন:",
    chars_count: "অক্ষর",
    message_placeholder: "এখানে আপনার মেসেজ বা এনাউন্সমেন্ট লিখুন…",
    target_customers: "টার্গেট:",
    cancel: "বাতিল করুন",
    send_now: "এক ক্লিকে পাঠান",
    sending: "পাঠানো হচ্ছে…",
    bulk_success: "সফলভাবে {count} জন কাস্টমারকে মেসেজ পাঠানো হয়েছে!",

    // Settings
    settings_title: "সেটিংস",
    tab_channels: "চ্যানেল সমূহ",
    tab_team: "টিম মেম্বার",
    tab_pipeline: "সেলস পাইপলাইন",
    tab_replies: "সেভ করা রিপ্লাই",
    tab_account: "ইউজার একাউন্ট",
    tab_tabs: "ট্যাব ও ট্যাগ কাস্টমাইজেশন",
    tab_preferences: "ভাষা ও পছন্দসমূহ",
    language_label: "ইন্টারফেস ভাষা",
    language_desc: "আপনার পছন্দের ভাষা নির্বাচন করুন। পুরো অ্যাপ্লিকেশন এই ভাষায় প্রদর্শিত হবে।",
    save_preferences: "পছন্দ সংরক্ষণ করুন",
    custom_tabs_title: "ইনবক্স ট্যাব এবং কাস্টমার ট্যাগ কাস্টমাইজ করুন",
    custom_tabs_desc: "আপনার কাজের সুবিধার জন্য যেকোনো ট্যাব বা কাস্টমার ক্যাটাগরি নিজের মত তৈরি ও পরিবর্তন করুন।",
    inbox_tabs_header: "ইনবক্স ভিউ ট্যাব সমূহ",
    customer_tags_header: "কাস্টমার ক্যাটাগরি ও সেগমেন্ট ট্যাগ",
    add_new_tag: "নতুন ক্যাটাগরি ট্যাগ যোগ করুন",
    tag_name: "ট্যাগের নাম",
    tag_color: "রং",
    tag_preview: "প্রিভিউ",
    actions: "অ্যাকশন",
    saved_successfully: "সেটিংস সফলভাবে সংরক্ষিত হয়েছে!",
  },
};

