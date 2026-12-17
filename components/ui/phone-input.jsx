"use client";

import { useEffect, useRef, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
import { ChevronDown } from "lucide-react";
import { countryFromTimezone } from "@/lib/core/geo";

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countries = getCountries()
  .map((country) => ({
    code: country,
    name: countryNames.of(country) || country,
    callingCode: getCountryCallingCode(country),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export function PhoneInput({
  value = "",
  onChange,
  disabled = false,
  required = false,
  autoComplete = "tel",
  className = "",
  id,
  name,
  onKeyDown,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}) {
  const [country, setCountry] = useState("IN");
  const [nationalNumber, setNationalNumber] = useState("");
  const [countryTouched, setCountryTouched] = useState(false);
  const [countriesReady, setCountriesReady] = useState(false);
  const lastEmittedValue = useRef(null);

  useEffect(() => {
    setCountriesReady(true);
  }, []);

  useEffect(() => {
    let active = true;

    if (!value) {
      fetch("/api/geo/country")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          const timezoneCountry = countryFromTimezone(timezone);
          const inferredCountry = countries.find(
            (item) => item.name === timezoneCountry,
          )?.code;
          const countryCode = data?.countryCode || inferredCountry;

          if (
            active &&
            !countryTouched &&
            countryCode &&
            getCountries().includes(countryCode)
          ) {
            setCountry(countryCode);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [countryTouched, value]);

  useEffect(() => {
    if (value === lastEmittedValue.current) {
      lastEmittedValue.current = null;
      return;
    }

    if (!value) {
      setNationalNumber("");
      return;
    }

    const raw = String(value).trim();
    const legacyNational = !raw.startsWith("+");
    const parsed = parsePhoneNumberFromString(
      raw,
      legacyNational ? "IN" : undefined,
    );

    if (parsed) {
      setNationalNumber(parsed.nationalNumber);
      if (
        parsed.country &&
        getCountryCallingCode(parsed.country) !== getCountryCallingCode(country)
      ) {
        setCountry(parsed.country);
      } else if (legacyNational) {
        setCountry("IN");
      }
    } else {
      setNationalNumber(raw.replace(/\D/g, ""));
    }
  }, [value]);

  function updateNationalNumber(input) {
    setCountryTouched(true);
    const raw = String(input || "").trim();
    const parsed = parsePhoneNumberFromString(
      raw,
      raw.startsWith("+") ? undefined : country,
    );

    if (parsed) {
      if (parsed.country) setCountry(parsed.country);
      setNationalNumber(parsed.nationalNumber);
      emitValue(parsed.number);
      return;
    }

    const digits = raw.replace(/\D/g, "");
    setNationalNumber(digits);
    emitValue(digits ? `+${getCountryCallingCode(country)}${digits}` : "");
  }

  function emitValue(nextValue) {
    lastEmittedValue.current = nextValue;
    onChange?.(nextValue);
  }

  function updateCountry(nextCountry) {
    setCountry(nextCountry);
    setCountryTouched(true);
    emitValue(
      nationalNumber
        ? `+${getCountryCallingCode(nextCountry)}${nationalNumber}`
        : "",
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-2">
      {/* The closed control shows a short "IN +91"; the invisible native select on top opens the full country list. */}
      <div className="relative h-10 min-w-[5.5rem]">
        <select
          aria-label="Country calling code"
          autoComplete="tel-country-code"
          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          disabled={disabled}
          onChange={(event) => updateCountry(event.target.value)}
          value={country}
        >
          {countriesReady ? (
            countries.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name} (+{item.callingCode})
              </option>
            ))
          ) : (
            <option value="IN">India (+91)</option>
          )}
        </select>
        <div
          aria-hidden="true"
          className={`flex h-full items-center justify-between gap-1.5 rounded-md border border-slate-200 bg-white pl-2.5 pr-2 text-sm text-slate-900 shadow-sm transition-[border-color,box-shadow] duration-150 peer-focus:border-[#111827] peer-focus:ring-2 peer-focus:ring-[#111827]/15 ${disabled ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""}`}
        >
          <span className="whitespace-nowrap">
            {country} +{getCountryCallingCode(country)}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </div>
      </div>
      <input
        autoComplete={autoComplete}
        className={`h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-slate-400 focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100 read-only:cursor-default read-only:bg-slate-50 ${className}`}
        disabled={disabled}
        id={id}
        inputMode="tel"
        name={name}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onChange={(event) => updateNationalNumber(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Phone number"
        required={required}
        type="tel"
        value={nationalNumber}
      />
    </div>
  );
}
