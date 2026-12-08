"use client";

import { useEffect, useId, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { GAZIANTEP_PRESET_LOCATIONS } from "@/lib/types";

interface LocationOption {
  name: string;
  lat: string | null;
  lng: string | null;
}

interface LocationPickerProps {
  locationName: string;
  onChange: (loc: LocationOption) => void;
}

export function LocationPicker({
  locationName,
  onChange,
}: LocationPickerProps) {
  const inputId = useId();
  const [searchResults, setSearchResults] = useState<LocationOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const q = locationName.trim();
    if (q.length < 3) {
      setSearchResults([]);
      return;
    }

    // Skip network search if exact match to a preset
    if (
      GAZIANTEP_PRESET_LOCATIONS.some(
        (p) => p.name.toLowerCase() === q.toLowerCase()
      )
    ) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/locations?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.locations)) {
            setSearchResults(data.locations);
          }
        })
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 350);

    return () => clearTimeout(timer);
  }, [locationName]);

  return (
    <div className="space-y-2.5">
      <label
        htmlFor={inputId}
        className="block text-xs font-medium text-zinc-700"
      >
        Konum Seçimi
      </label>

      <div className="relative">
        <MapPin
          className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          name="location_name"
          type="text"
          value={locationName}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
          onChange={(e) => {
            onChange({ name: e.target.value, lat: null, lng: null });
            setShowSuggestions(true);
          }}
          placeholder="Kurum veya mekan ara / yaz (Örn: Gaziantep Teknopark)"
          className="w-full min-h-10 rounded-lg border border-zinc-200 bg-white pl-9 pr-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 transition-colors"
        />
        {locationName && (
          <button
            type="button"
            onClick={() => onChange({ name: "", lat: null, lng: null })}
            aria-label="Konumu temizle"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        {showSuggestions && searchResults.length > 0 && (
          <ul
            aria-label="Konum önerileri"
            className="absolute z-20 left-0 right-0 mt-1 rounded-lg border border-zinc-200 bg-white shadow-lg py-1 max-h-52 overflow-y-auto"
          >
            {searchResults.map((item) => (
              <li key={`${item.name}-${item.lat}`}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(item);
                    setShowSuggestions(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50 flex items-center gap-2"
                >
                  <Search
                    className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {searching && (
        <p className="text-[11px] text-zinc-400" role="status">
          Konumlar aranıyor…
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {GAZIANTEP_PRESET_LOCATIONS.map((preset) => {
          const active = locationName === preset.name;
          return (
            <button
              key={preset.name}
              type="button"
              onClick={() =>
                onChange({
                  name: preset.name,
                  lat: preset.lat,
                  lng: preset.lng,
                })
              }
              className={`px-2.5 py-1 rounded-md text-xs transition-colors border ${
                active
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300 hover:text-zinc-900"
              }`}
            >
              {preset.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
