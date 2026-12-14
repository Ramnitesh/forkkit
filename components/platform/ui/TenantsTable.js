"use client";

import { Eye, MapPin, MessageCircle, Phone } from "lucide-react";

import StatusBadge from "./StatusBadge";
import EmptyState from "./EmptyState";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { getTemplateLabel } from "@/lib/storefront/templates";
import { getBusinessTypeLabel, getIndustryLabel } from "@/lib/business/industry-setup";

/* The business type of a store - the free-text "Other" type, the industry
 * label, or the storefront layout for stores created before the industry
 * column existed. */
function businessTypeLabel(tenant) {
  return getBusinessTypeLabel(
    tenant?.industry,
    tenant?.industrySetup,
    getTemplateLabel(tenant?.template),
  );
}

/*
 * The small line under the type chip. For the free-text "Other" industry it
 * names the industry ("Other") so the custom business type and the industry
 * it belongs to are both visible; otherwise it keeps showing the storefront
 * layout.
 */
function typeSecondaryLabel(tenant) {
  if (!tenant?.industry) return null;

  const industryLabel = getIndustryLabel(tenant.industry, null);

  return industryLabel && industryLabel !== businessTypeLabel(tenant)
    ? industryLabel
    : getTemplateLabel(tenant.template);
}

function createdDateLabel(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function createdRelativeLabel(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const days = Math.floor((Date.now() - date.getTime()) / 86400000);

  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;

  const months = Math.floor(days / 30);

  if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;

  const years = Math.floor(days / 365);

  return `${years} year${years > 1 ? "s" : ""} ago`;
}

function isRecentlyCreated(value) {
  if (!value) return false;

  const time = new Date(value).getTime();

  return Number.isFinite(time) && Date.now() - time <= 7 * 86400000;
}

export default function TenantsTable({ tenants, onView }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4 font-semibold">Store</th>

              <th className="text-left px-5 py-4 font-semibold">Location</th>

              <th className="text-left px-5 py-4 font-semibold">Type</th>

              <th className="text-left px-5 py-4 font-semibold">Created</th>

              <th className="text-left px-5 py-4 font-semibold">Contact</th>

              <th className="text-left px-5 py-4 font-semibold">
                Paid Features
              </th>

              <th className="text-left px-5 py-4 font-semibold">Status</th>

              <th className="text-right px-5 py-4 font-semibold">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {tenants.map((tenant) => (
              <tr key={tenant.id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-900">
                    {tenant.name || "Unnamed Store"}
                  </div>

                  <div className="text-xs text-slate-400 mt-1">
                    <StoreSlugLink slug={tenant.slug} />
                  </div>
                </td>

                <td className="px-5 py-4">
                  {tenant.address ? (
                    <a
                      href={getGoogleMapsUrl(tenant.name, tenant.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={tenant.address}
                      className="flex items-start gap-1.5 text-xs text-slate-600 hover:text-indigo-600"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="line-clamp-2 max-w-[16rem] break-words">
                        {tenant.address}
                      </span>
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">-</span>
                  )}
                </td>

                <td className="px-5 py-4">
                  <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                    {businessTypeLabel(tenant)}
                  </span>

                  {tenant.industry && (
                    <div className="text-xs text-slate-400 mt-1">
                      {typeSecondaryLabel(tenant)}
                    </div>
                  )}
                </td>

                <td className="px-5 py-4">
                  <div>{createdDateLabel(tenant.createdAt)}</div>

                  {createdRelativeLabel(tenant.createdAt) && (
                    <div
                      className={`text-xs mt-1 ${
                        isRecentlyCreated(tenant.createdAt)
                          ? "font-medium text-emerald-600"
                          : "text-slate-400"
                      }`}
                    >
                      {isRecentlyCreated(tenant.createdAt) && "New · "}
                      {createdRelativeLabel(tenant.createdAt)}
                    </div>
                  )}
                </td>

                <td className="px-5 py-4">
                  {/* {tenant.email || "-"} */}

                  {tenant.whatsappNumber && (
                    <div className="text-xs text-green-600 flex items-center gap-1 mt-1">
                      <MessageCircle className="h-3 w-3" />
                      {tenant.whatsappNumber}
                    </div>
                  )}

                  {tenant.phone && (
                    <div className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                      <Phone className="h-3 w-3" />
                      {tenant.phone}
                    </div>
                  )}
                </td>

                <td className="px-5 py-4">
                  <span
                    className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${tenant.activePaidFeatureCount > 0 ? "bg-indigo-50 text-indigo-700" : "bg-primary/5 text-primary"}`}
                  >
                    {tenant.activePaidFeatureCount || 0}
                  </span>
                </td>

                <td className="px-5 py-4">
                  {tenant.status === "suspended" ? (
                    <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700">
                      Suspended
                    </span>
                  ) : (
                    <StatusBadge status={tenant.status || "active"} />
                  )}
                </td>

                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    onClick={() => onView(tenant)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 text-slate-700"
                  >
                    <Eye className="h-4 w-4" />
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!tenants.length && <EmptyState text="No stores found." />}
    </div>
  );
}
