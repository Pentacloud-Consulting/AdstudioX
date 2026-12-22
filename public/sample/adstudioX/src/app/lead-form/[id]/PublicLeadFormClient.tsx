"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

interface FormField {
  key: string;
  label: string;
  type: "text" | "email" | "tel";
  required: boolean;
}

interface PublicFormData {
  id: string;
  name: string;
  headline: string;
  subtitle?: string;
  description: string;
  campaignName?: string;
  mediaPreviewUrl?: string;
  mediaKind?: "image" | "video" | "gif";
  fields: FormField[];
  ctaLabel: string;
  privacyPolicyUrl?: string;
  thankYouMessage: string;
}

export default function PublicLeadFormClient({ formId }: { formId: string }) {
  const [form, setForm] = useState<PublicFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [thankYou, setThankYou] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/lead-forms/${encodeURIComponent(formId)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { ok?: boolean; form?: PublicFormData } | null) => {
        if (!active) return;
        if (json?.ok && json.form) {
          setForm(json.form);
        } else {
          setNotFoundError(true);
        }
      })
      .catch(() => {
        if (active) setNotFoundError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(
        `/api/public/lead-forms/${encodeURIComponent(formId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: answers.full_name,
            email: answers.email,
            phone: answers.phone,
            answers,
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        thankYouMessage?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not submit form.");
      }
      setThankYou(
        data.thankYouMessage || "Thanks! Your details have been submitted."
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not submit form."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFDF9] flex items-center justify-center p-4">
        <Loader2 className="w-6 h-6 animate-spin text-[#EA580C]" />
      </div>
    );
  }

  if (notFoundError || !form) {
    return (
      <div className="min-h-screen bg-[#FFFDF9] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[24px] bg-white border border-orange-200 p-8 text-center space-y-2 shadow-sm">
          <h1 className="text-lg font-semibold text-[#141210]">
            Form Unavailable
          </h1>
          <p className="text-xs text-stone-500">
            This campaign lead form is no longer active.
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#FFFDF9] py-8 px-4 flex items-center justify-center">
      <div className="max-w-lg w-full rounded-[24px] bg-white border border-orange-200/80 overflow-hidden shadow-[0_18px_48px_-24px_rgba(234,88,12,0.22)]">
        {form.mediaPreviewUrl && (
          <div className="bg-[#141210] max-h-80 overflow-hidden flex items-center justify-center">
            {form.mediaKind === "video" ? (
              <video
                src={form.mediaPreviewUrl}
                controls
                playsInline
                className="w-full max-h-80 object-contain"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.mediaPreviewUrl}
                alt={form.headline}
                className="w-full max-h-80 h-auto object-contain"
              />
            )}
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-5">
          {thankYou ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h1 className="text-xl font-semibold text-[#141210]">
                Submitted Successfully
              </h1>
              <p className="text-sm text-stone-600">{thankYou}</p>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                {form.campaignName && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C]">
                    {form.campaignName}
                  </span>
                )}
                <h1 className="text-2xl font-semibold text-[#141210]">
                  {form.headline}
                </h1>
                {form.subtitle && (
                  <p className="text-xs font-semibold text-[#EA580C]">
                    {form.subtitle}
                  </p>
                )}
                {form.description && (
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {form.description}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                {form.fields.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`lead-field-${field.key}`}
                      className="block font-semibold text-[#141210] mb-1"
                    >
                      {field.label} {field.required ? "*" : ""}
                    </label>
                    <input
                      id={`lead-field-${field.key}`}
                      type={field.type}
                      required={field.required}
                      value={answers[field.key] ?? ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3.5 py-2.5 text-sm text-[#141210] outline-none focus:border-[#EA580C] focus:bg-white"
                    />
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-sm font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{form.ctaLabel || "Submit"}</span>
                </button>
              </form>

              <div className="flex items-center justify-between pt-2 border-t border-orange-100 text-[11px] text-stone-400">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#EA580C]" />
                  Powered by adstudioX
                </span>
                {form.privacyPolicyUrl && (
                  <a
                    href={form.privacyPolicyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#EA580C]"
                  >
                    Privacy Policy
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

