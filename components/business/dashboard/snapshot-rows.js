import { Package, Crown, FolderTree, Armchair } from "lucide-react";

export function getSnapshotRows({
  stats,
  overview,
  labels,
  can,
  canViewMembership,
  canViewResources,
}) {
  return [
    {
      key: "categories",
      show: can("products"),
      icon: FolderTree,
      label: labels.fourthStat,
      value: stats.categories,
      href: "/business/categories",
    },
    {
      key: "products",
      show: can("products"),
      icon: Package,
      label: labels.firstStat,
      value: stats.products,
      href: "/business/products",
    },
    {
      key: "members",
      show: canViewMembership,
      icon: Crown,
      label: "Membership",
      value: overview.activeMembers,
      href: "/business/membership",
    },
    {
      key: "resources",
      show: canViewResources,
      icon: Armchair,
      label: "Resources",
      value: stats.resources,
      href: "/business/resources",
    },
  ].filter((row) => row.show);
}
