"use client";

import { useEffect, useRef, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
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
    <div className="grid min-w-0 grid-cols-[minmax(100px,3fr)_minmax(100px,7fr)] gap-2">
      <select
        aria-label="Country calling code"
        autoComplete="tel-country-code"
        className="h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-900 shadow-sm transition-[border-color,box-shadow] duration-150 outline-none focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 sm:px-2 sm:text-sm"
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
