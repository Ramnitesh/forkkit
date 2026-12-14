"use client";

import ClassicTemplate from "./classic-template";
import MenuMode from "@/components/slug/modes/menu-mode";
import ThaliMode from "@/components/slug/modes/thali-mode";
import { toDisplayName } from "@/lib/core/display-name";
import { PREMIUM_STOREFRONT_KEY } from "@/lib/business/modules";
import { getStorefrontTemplate } from "./industry-layouts";

export default function TemplateRenderer({
  data,
  slug,
  storefrontMode,
  previewTemplate,
  ...props
}) {
  /*
   * Tenant name and tagline are shown throughout the storefront. Casing them
   * for display (rather than editing stored data) keeps a store typed in
   * lowercase reading as a proper noun, matching the business dashboard.
   */
  const sourceTenant = data?.tenant;

  const displayTenant = sourceTenant
    ? {
        ...sourceTenant,
        name: sourceTenant.name
          ? toDisplayName(sourceTenant.name)
          : sourceTenant.name,
        tagline: sourceTenant.tagline
          ? toDisplayName(sourceTenant.tagline)
          : sourceTenant.tagline,
      }
    : sourceTenant;

  const displayData = data ? { ...data, tenant: displayTenant } : data;

  if (storefrontMode === "menu") {
    return (
      <MenuMode
        data={displayData}
        slug={slug}
        storefrontMode={storefrontMode}
        {...props}
        t={displayTenant}
      />
    );
  }

  if (storefrontMode === "thali") {
    return (
      <ThaliMode
        data={displayData}
        slug={slug}
        storefrontMode={storefrontMode}
        {...props}
      />
    );
  }

  const tenant = displayTenant || {};

  const storedTemplate = tenant.template || "restaurant";

  /*
   * `previewTemplate` is the read-only template preview the dashboard
   * opens (`?preview=<template>`). It only changes what this browser
   * renders - nothing is written - so a business can look at a layout
   * before committing to it, and existing data is untouched.
   */
  const isPreview = Boolean(
    previewTemplate && previewTemplate !== storedTemplate,
  );

  const requestedTemplate = previewTemplate || storedTemplate;

  /*
   * Storefront Pro (the paid base plan) owns the full layout. A preview is
   * allowed to show a paid layout to a free tenant on purpose: it is the
   * upgrade pitch, and the layout degrades to WhatsApp enquiry where a
   * plan-gated feature (bookings) is not entitled.
   */
  const premiumStorefront =
    tenant.enabledModules?.includes(PREMIUM_STOREFRONT_KEY) ||
    tenant.storefrontPro === true ||
    isPreview;

  const { Component, businessType } = getStorefrontTemplate({
    template: requestedTemplate,
    industry: isPreview ? null : tenant.industry,
    premiumStorefront,
  });

  return (
    <Component
      data={displayData}
      slug={slug}
      businessType={businessType}
      storefrontMode={storefrontMode}
      previewMode={isPreview}
      {...props}
    />
  );
}
