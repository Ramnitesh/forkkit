"use client";

import { useCallback, useEffect, useState } from "react";
import { platformApi } from "@/components/platform/ui/platformApi";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

export default function useVisitors({ dateFrom, dateTo, setError }) {
  const [visitors, setVisitors] = useState([]);
  const [visitorTotal, setVisitorTotal] = useState(0);
  const [visitorOffset, setVisitorOffset] = useState(0);
  const [visitorQuery, setVisitorQuery] = useState("");
  const [visitorTerm, setVisitorTerm] = useState("");
  const [visitorLoading, setVisitorLoading] = useState(false);
  const [selectedVisitor, setSelectedVisitor] = useState(null);
  const [visitorViews, setVisitorViews] = useState([]);
  const [visitorViewsTotal, setVisitorViewsTotal] = useState(0);
  const [visitorViewsOffset, setVisitorViewsOffset] = useState(0);
  const [visitorViewsLoading, setVisitorViewsLoading] = useState(false);
  const typed = useDebouncedValue(visitorQuery);
  const latest = useLatestRequest();

  useEffect(() => {
    setVisitorTerm(typed.trim());
  }, [typed]);

  const loadVisitors = useCallback(
    async (term, useOffset) => {
      const isCurrent = latest();
      setVisitorLoading(true);

      try {
        const result = await platformApi("analytics-visitors", {
          query: {
            from: dateFrom,
            to: dateTo,
            query: term || undefined,
            limit: 50,
            offset: useOffset || 0,
          },
        });

        if (!isCurrent()) return;

        setVisitors((prev) =>
          useOffset
            ? [...prev, ...(result.visitors || [])]
            : result.visitors || [],
        );

        setVisitorTotal(Number(result.total || 0));

        setVisitorOffset(Number(useOffset || 0));
      } catch (err) {
        console.error("Visitors load error:", err);

        setError(err?.message || "Unable to load visitors.");
      } finally {
        if (isCurrent()) setVisitorLoading(false);
      }
    },
    [dateFrom, dateTo],
  );

  const loadVisitorViews = useCallback(
    async (visitorId, useOffset) => {
      setVisitorViewsLoading(true);

      try {
        const result = await platformApi("analytics-visitor-views", {
          query: {
            visitorId,
            from: dateFrom,
            to: dateTo,
            limit: 50,
            offset: useOffset || 0,
          },
        });

        setVisitorViews((prev) =>
          useOffset
            ? [...prev, ...(result.entries || [])]
            : result.entries || [],
        );

        setVisitorViewsTotal(Number(result.total || 0));

        setVisitorViewsOffset(Number(useOffset || 0));
      } catch (err) {
        console.error("Visitor views load error:", err);
      } finally {
        setVisitorViewsLoading(false);
      }
    },
    [dateFrom, dateTo],
  );

  const handleVisitorSearch = () => {
    setSelectedVisitor(null);

    setVisitorViews([]);

    const term = visitorQuery.trim();

    // A new term is loaded by the page's effect. Searching the same term again
    // changes nothing it watches, so reload here.
    if (term === visitorTerm) loadVisitors(term, 0);
    else setVisitorTerm(term);
  };

  const openVisitor = (visitor) => {
    setSelectedVisitor(visitor);

    setVisitorViews([]);

    setVisitorViewsOffset(0);

    loadVisitorViews(visitor.visitorId, 0);
  };

  const closeVisitor = () => {
    setSelectedVisitor(null);

    setVisitorViews([]);
  };

  const loadMoreVisitors = () => {
    loadVisitors(visitorTerm, visitorOffset + 50);
  };

  const loadMoreVisitorViews = () => {
    if (!selectedVisitor) return;

    loadVisitorViews(selectedVisitor.visitorId, visitorViewsOffset + 50);
  };

  return {
    visitors,
    visitorTotal,
    visitorOffset,
    visitorQuery,
    setVisitorQuery,
    visitorTerm,
    visitorLoading,
    selectedVisitor,
    setSelectedVisitor,
    visitorViews,
    setVisitorViews,
    visitorViewsTotal,
    visitorViewsOffset,
    visitorViewsLoading,
    loadVisitors,
    handleVisitorSearch,
    openVisitor,
    closeVisitor,
    loadMoreVisitors,
    loadMoreVisitorViews,
  };
}
