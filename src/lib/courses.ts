export type CourseOrProduct = {
  id: string;
  title: string;
  category: "COURSE" | "ADMISSION" | "EXAM" | "PRODUCT";
  targetClass: string;
  fee: number;
  duration: string;
  features: string[];
};

export const DEFAULT_COURSES: CourseOrProduct[] = [
  {
    id: "cadet-prep",
    title: "ক্যাডেট কলেজ ভর্তি পূর্ণাঙ্গ প্রস্তুতি ব্যাচ",
    category: "ADMISSION",
    targetClass: "৭ম / ৮ম শ্রেণি",
    fee: 6500,
    duration: "৬ মাস মেয়াদী",
    features: [
      "লাইভ জুম ক্লাস ও রেকর্ডেড ব্যাকআপ",
      "অধ্যায়ভিত্তিক লেকচার শিট ও স্পেশাল নোট",
      "বিগত ১০ বছরের ক্যাডেট প্রশ্ন সমাধান",
      "অনলাইন OMR মডেল টেস্ট ও মেরিট র‍্যাংক",
    ],
  },
  {
    id: "zilla-school",
    title: "জিলা স্কুল ও সরকারি বালিকা ভর্তি ব্যাচ",
    category: "ADMISSION",
    targetClass: "৫ম / ৬ষ্ঠ শ্রেণি",
    fee: 4500,
    duration: "৪ মাস মেয়াদী",
    features: [
      "বাংলা, ইংরেজি, গণিত ও সাধারণ জ্ঞানের মূল ধারণা",
      "প্রতি শুক্রবার সাপ্তাহিক প্রোগ্রেস টেস্ট",
      "অভিভাবকদের সাথে নিয়মিত মনিটরিং মিটিং",
    ],
  },
  {
    id: "model-test",
    title: "অনলাইন মডেল টেস্ট ও স্পেশাল প্রশ্ন সমাধান ব্যাচ",
    category: "EXAM",
    targetClass: "সকল শ্রেণি",
    fee: 2000,
    duration: "২ মাস মেয়াদী",
    features: [
      "২০টি পূর্ণাঙ্গ ক্যাডেট ও জিলা স্কুল মডেল টেস্ট",
      "স্বয়ংক্রিয় রেজাল্ট ও পারফরম্যান্স অ্যানালিটিক্স",
      "প্রতিটি পরীক্ষার পর লাইভ সলভ ক্লাস",
    ],
  },
  {
    id: "foundation-math-eng",
    title: "গণিত ও ইংরেজি বেসিক ফাউন্ডেশন কোর্স",
    category: "COURSE",
    targetClass: "৬ষ্ঠ - ৯ম শ্রেণি",
    fee: 3000,
    duration: "৩ মাস মেয়াদী",
    features: [
      "গণিতের ভয় দূর করার বেসিক টেকনিক",
      "ইংরেজি গ্রামার ও রাইটিং স্কিল ডেভেলপমেন্ট",
      "হোমওয়ার্ক ও ডাউট সলভিং সেশন",
    ],
  },
  {
    id: "cadet-guide-books",
    title: "ক্যাডেট ভর্তি গাইড ও স্পেশাল প্রশ্নব্যাংক সেট",
    category: "PRODUCT",
    targetClass: "বই ও স্টাডি মেটেরিয়াল",
    fee: 1200,
    duration: "সারা দেশে হোম ডেলিভারি",
    features: [
      "ক্যাডেট ভর্তি সম্পূর্ণ সিলেবাস গাইড",
      "বিগত বছরের ক্যাডেট প্রশ্নব্যাংক ও উত্তরমালা",
      "মডেল প্রশ্ন ও প্র্যাকটিস শিট",
    ],
  },
];
