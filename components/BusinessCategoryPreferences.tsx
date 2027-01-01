"use client";

import { groupTopicsByDisplayName } from "@/lib/topic-display";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { getCurrentTopicNames } from "@/lib/nuggets-api";
import type { Nugget } from "@/types/nugget";

type BusinessCategoryPreferencesProps = {
  variant?: "chips" | "cards";
  showSaveButton?: boolean;
};


export default function BusinessCategoryPreferences({
  variant = "chips",
  showSaveButton = true,
}: BusinessCategoryPreferencesProps) {
  // The topics published Nuggets use, from the API. This used to download every Nugget to list them.
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadCategoriesAndPreferences() {
      try {
        const [publishedNuggets, preferencesResponse] = await Promise.all([
          getCurrentTopicNames(),
          fetch("/api/member/proxy/users/me/preferences", {
            cache: "no-store",
          }),
        ]);

        const preferences = preferencesResponse.ok
          ? await preferencesResponse.json().catch(() => ({}))
          : {};

        setCategories(publishedNuggets);
        setSelectedCategories(
          Array.isArray(preferences.interests) ? preferences.interests : [],
        );

        if (!preferencesResponse.ok) {
          setError(true);
          setMessage("Could not load your saved categories.");
        }
      } catch (loadError) {
        setError(true);
        setMessage(
          loadError instanceof Error
            ? loadError.message
            : "Could not load the current business categories.",
        );
      } finally {
        setLoading(false);
      }
    }

    void loadCategoriesAndPreferences();
  }, []);


  // One chip per name a reader sees; choosing it covers every coded form of that topic.
  function toggleCategory(names: string[]) {
    setSelectedCategories((current) =>
      names.some((name) => current.includes(name))
        ? current.filter((item) => !names.includes(item))
        : [...current, ...names],
    );
    setMessage("");
    setError(false);
  }

  async function saveCategories() {
    setSaving(true);
    setMessage("");
    setError(false);

    try {
      const response = await fetch(
        "/api/member/proxy/users/me/preferences",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            interests: selectedCategories,
          }),
        },
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(true);
        setMessage(
          Array.isArray(data.message)
            ? data.message.join(", ")
            : data.message || "Could not save your categories.",
        );
        return;
      }

      setMessage("Business categories saved.");
      window.dispatchEvent(new Event("preferences-change"));
    } catch {
      setError(true);
      setMessage("Could not save your categories.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p className="text-[13px] text-white/40">
        Loading current business categories...
      </p>
    );
  }

  if (categories.length === 0) {
    return (
      <p className="text-[13px] text-white/40">
        No current published business categories are available yet.
      </p>
    );
  }

  return (
    <div>
      <div
        className={
          variant === "cards"
            ? "grid gap-3 sm:grid-cols-2"
            : "flex flex-wrap gap-2.5"
        }
      >
        {groupTopicsByDisplayName(categories).map(({ label, names }) => {
          const selected = names.some((name) => selectedCategories.includes(name));

          if (variant === "cards") {
            return (
              <button
                key={label}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleCategory(names)}
                className={`flex items-center justify-between rounded-lg border p-4 text-left transition ${
                  selected
                    ? "border-[#E28906]/60 bg-[#E28906]/15"
                    : "border-white/10 bg-[#141414] hover:border-white/20"
                }`}
              >
                <span className="pr-3 text-[13px] text-white/75">
                  {label}
                </span>

                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                    selected
                      ? "border-[#E28906] bg-[#E28906] text-black"
                      : "border-white/15"
                  }`}
                >
                  {selected && <Check size={12} />}
                </span>
              </button>
            );
          }

          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
                onClick={() => toggleCategory(names)}
              className={`rounded-full border px-4 py-2 text-[13px] transition ${
                selected
                  ? "border-[#E28906] bg-[#E28906]/15 text-[#E28906]"
                  : "border-white/10 text-white/45 hover:border-white/20 hover:text-white/70"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {message && (
        <p className={`mt-4 text-[13px] ${error ? "text-red-400" : "text-[#E28906]"}`}>
          {message}
        </p>
      )}

      {showSaveButton && (
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={saveCategories}
            disabled={saving}
            className="rounded-md bg-[#E28906] px-5 py-2.5 text-[13px] font-semibold text-[#080808] transition hover:bg-[#E28906] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save Categories"}
          </button>
        </div>
      )}
    </div>
  );
}
