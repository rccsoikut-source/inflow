"use client";

import { useState, useTransition } from "react";
import { Check, GraduationCap, Loader2, ShoppingBag } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Button, Field, Input, Select, cx } from "@/components/ui";
import { DEFAULT_COURSES, type CourseOrProduct } from "@/lib/courses";
import type { Language } from "@/lib/i18n";
import { saveEnrollmentOrder } from "../actions";

export function EnrollmentDialog({
  conversationId,
  contactId,
  contactName,
  contactPhone,
  leadId,
  lang = "en",
}: {
  conversationId: string;
  contactId: string;
  contactName: string;
  contactPhone?: string | null;
  leadId?: string;
  lang?: Language;
}) {
  const [open, setOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState(DEFAULT_COURSES[0]?.id ?? "custom");
  const [customTitle, setCustomTitle] = useState("");
  const [category, setCategory] = useState<string>("ADMISSION");

  const [studentName, setStudentName] = useState(contactName);
  const [grade, setGrade] = useState("৭ম শ্রেণি");
  const [guardianName, setGuardianName] = useState("");
  const [phone, setPhone] = useState(contactPhone ?? "");

  const [totalFee, setTotalFee] = useState<number>(DEFAULT_COURSES[0]?.fee ?? 5000);
  const [discount, setDiscount] = useState<number>(0);
  const [paidAmount, setPaidAmount] = useState<number>(DEFAULT_COURSES[0]?.fee ?? 5000);
  const [paymentMethod, setPaymentMethod] = useState("bKash");
  const [trxId, setTrxId] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [sendReceipt, setSendReceipt] = useState(true);

  const [pending, start] = useTransition();
  const [success, setSuccess] = useState(false);

  const handleCourseChange = (courseId: string) => {
    setSelectedCourseId(courseId);
    if (courseId === "custom") {
      setTotalFee(0);
      setPaidAmount(0);
    } else {
      const found = DEFAULT_COURSES.find((c) => c.id === courseId);
      if (found) {
        setCategory(found.category);
        setTotalFee(found.fee);
        setPaidAmount(found.fee - discount);
      }
    }
  };

  const handleDiscountChange = (val: number) => {
    setDiscount(val);
    setPaidAmount(Math.max(0, totalFee - val));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle =
      selectedCourseId === "custom"
        ? customTitle.trim() || "Course Admission"
        : DEFAULT_COURSES.find((c) => c.id === selectedCourseId)?.title || "Course Admission";

    start(async () => {
      await saveEnrollmentOrder({
        conversationId,
        contactId,
        leadId,
        programTitle: finalTitle,
        category,
        studentName,
        grade,
        guardianName,
        phone,
        totalFee,
        discount,
        paidAmount,
        paymentMethod,
        trxId,
        deliveryAddress,
        sendReceipt,
      });
      setSuccess(true);
      setTimeout(() => {
        setOpen(false);
        setSuccess(false);
      }, 1500);
    });
  };

  const isBn = lang === "bn";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-jade px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-jade-deep transition"
      >
        <GraduationCap size={16} />
        <span>{isBn ? "ভর্তি / অর্ডার কনফার্ম করুন" : "Enroll / Confirm Order"}</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "🎓 ভর্তি ও অর্ডার ফর্ম (Enrollment Form)" : "🎓 Admission & Order Enrollment"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Program / Course selection */}
          <div className="rounded-[10px] bg-sunk/50 p-3 border border-line-soft space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "কোর্স / প্রোগ্রাম নির্বাচন করুন:" : "Select Course / Program:"}
              </label>
              <Select
                value={selectedCourseId}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="h-8 text-xs bg-surface"
              >
                {DEFAULT_COURSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} — ৳{c.fee.toLocaleString()} ({c.targetClass})
                  </option>
                ))}
                <option value="custom">{isBn ? "➕ কাস্টম কোর্স / অন্য পণ্য" : "➕ Custom Course / Other Product"}</option>
              </Select>
            </div>

            {selectedCourseId === "custom" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-muted mb-0.5">{isBn ? "কোর্সের নাম:" : "Item Title:"}</label>
                  <Input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. স্পেশাল ক্যাডেট ব্যাচ"
                    className="h-8 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted mb-0.5">{isBn ? "ধরন:" : "Category:"}</label>
                  <Select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-8 text-xs"
                  >
                    <option value="ADMISSION">Admission (ভর্তি)</option>
                    <option value="COURSE">Course (অনলাইন কোর্স)</option>
                    <option value="EXAM">Exam / Model Test (মডেল টেস্ট)</option>
                    <option value="PRODUCT">Book / Merchandise (বই ও মেটেরিয়াল)</option>
                  </Select>
                </div>
              </div>
            )}
          </div>

          {/* Student & Guardian Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "শিক্ষার্থীর নাম / গ্রাহক:" : "Student / Customer Name:"}
              </label>
              <Input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                required
                className="h-8 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "শ্রেণি / গ্রেড:" : "Class / Grade:"}
              </label>
              <Input
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="যেমন: ৭ম শ্রেণি / ক্যাডেট ব্যাচ"
                className="h-8 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "অভিভাবকের নাম (ঐচ্ছিক):" : "Guardian Name (optional):"}
              </label>
              <Input
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="বাবার বা মায়ের নাম"
                className="h-8 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "মোবাইল নাম্বার:" : "Mobile Number:"}
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017xxxxxxxx"
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Payment & Financials */}
          <div className="rounded-[10px] bg-canvas/70 p-3 border border-line-soft space-y-2.5">
            <h4 className="text-xs font-semibold text-ink-2">{isBn ? "পেমেন্ট ও ফি বিবরণী:" : "Payment & Financials:"}</h4>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-muted mb-0.5">{isBn ? "মোট ফি (৳):" : "Total Fee (৳):"}</label>
                <Input
                  type="number"
                  value={totalFee}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTotalFee(v);
                    setPaidAmount(Math.max(0, v - discount));
                  }}
                  required
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] text-muted mb-0.5">{isBn ? "ছাড় / ডিসকাউন্ট:" : "Discount (৳):"}</label>
                <Input
                  type="number"
                  value={discount}
                  onChange={(e) => handleDiscountChange(Number(e.target.value))}
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] text-muted mb-0.5">{isBn ? "পরিশোধিত টাকা:" : "Paid Amount (৳):"}</label>
                <Input
                  type="number"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  required
                  className="h-8 text-xs font-semibold text-jade"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] text-muted mb-0.5">{isBn ? "পেমেন্ট মাধ্যম:" : "Payment Method:"}</label>
                <Select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="bKash">বিকাশ (bKash)</option>
                  <option value="Nagad">নগদ (Nagad)</option>
                  <option value="Rocket">রকেট (Rocket)</option>
                  <option value="Bank">ব্যাংক ট্রান্সফার (Bank)</option>
                  <option value="Cash">ক্যাশ (Cash)</option>
                </Select>
              </div>

              <div>
                <label className="block text-[10px] text-muted mb-0.5">{isBn ? "TrxID / রেফারেন্স:" : "TrxID / Reference:"}</label>
                <Input
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="যেমন: 9X7AB2..."
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-line-soft/60 text-xs">
              <span className="text-muted">{isBn ? "বকেয়া টাকা (Due):" : "Due Amount:"}</span>
              <span className="font-bold text-coral">
                ৳{Math.max(0, totalFee - discount - paidAmount).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Delivery address (if books or materials) */}
          {category === "PRODUCT" && (
            <div>
              <label className="block text-[11px] font-semibold text-ink-2 mb-1">
                {isBn ? "কুরিয়ার / ডেলিভারি ঠিকানা:" : "Courier / Delivery Address:"}
              </label>
              <Input
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="থানা, জেলা ও পূর্ণ ঠিকানা..."
                className="h-8 text-xs"
              />
            </div>
          )}

          {/* Send Receipt Checkbox */}
          <label className="flex items-center gap-2 text-xs text-ink-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={sendReceipt}
              onChange={(e) => setSendReceipt(e.target.checked)}
              className="rounded text-jade focus:ring-jade/20"
            />
            <span>{isBn ? "চ্যাটে তাৎক্ষণিক রসিদ ও কনফার্মেশন পাঠান" : "Send confirmation receipt to chat automatically"}</span>
          </label>

          {success && (
            <div className="p-2.5 rounded bg-jade/10 text-jade-deep text-xs font-semibold flex items-center gap-1.5 border border-jade/30">
              <Check size={14} />
              <span>{isBn ? "ভর্তি সফলভাবে কনফার্ম হয়েছে এবং রসিদ পাঠানো হয়েছে!" : "Enrollment confirmed and receipt sent to chat!"}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-8 rounded-[var(--radius-control)] border border-line px-3 text-xs font-medium text-ink-2 hover:bg-canvas"
            >
              {isBn ? "বাতিল" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={pending}
              className="h-8 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-jade px-4 text-xs font-semibold text-white shadow hover:bg-jade-deep disabled:opacity-50 transition"
            >
              {pending ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>{isBn ? "সংরক্ষণ হচ্ছে…" : "Saving…"}</span>
                </>
              ) : (
                <span>{isBn ? "ভর্তি নিশ্চিত ও রসিদ তৈরি করুন" : "Confirm Enrollment & Save"}</span>
              )}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
