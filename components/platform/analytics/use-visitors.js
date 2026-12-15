"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { platformApi } from "@/components/platform/ui/platformApi";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

export default function useVisitors({ dateFrom, dateTo, setError }) {
  const [visitors, setVisitors] = useState([]);
  const [visitorTotal, setVisitorTotal] = useState(0);
  const [visitorOffset, setVisitorOffset] = useState(0);
  const [visitorQuery, setVisitorQuery] = useState("");
  const [visitorTerm, setVisitorTerm] = useState("");
  const [visitorPageSize, setVisitorPageSize] = useState(10);
  const visitorSize = useRef(10);
  const [visitorLoading, setVisitorLoading] = useState(false);
  const [selectedVisitor, setSelectedVisitor] = useState(null);
  const [visitorViews, setVisitorViews] = useState([]);
  const [visitorViewsTotal, setVisitorViewsTotal] = useState(0);
  const [visitorViewsOffset, setVisitorViewsOffset] = useState(0);
  const [viewsPageSize, setViewsPageSize] = useState(10);
  const viewsSize = useRef(10);
  const [visitorViewsLoading, setVisitorViewsLoading] = useState(false);
  const typed = useDebouncedValue(visitorQuery);
  const latest = useLatestRequest();

  useEffect(() => {
    setVisitorTerm(typed.trim());
  }, [typed]);

  const loadVisitors = useCallback(
    async (term, useOffset, size = visitorSize.current) => {
      const isCurrent = latest();
      setVisitorLoading(true);

      try {
        const result = await platformApi("analytics-visitors", {
          query: {
            from: dateFrom,
            to: dateTo,
            query: term || undefined,
            limit: size,
            offset: useOffset || 0,
          },
        });

        if (!isCurrent()) return;

        setVisitors(result.visitors || []);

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
    async (visitorId, useOffset, size = viewsSize.current) => {
      setVisitorViewsLoading(true);

      try {
        const result = await platformApi("analytics-visitor-views", {
          query: {
            visitorId,
            from: dateFrom,
            to: dateTo,
            limit: size,
            offset: useOffset || 0,
          },
        });

        setVisitorViews(result.entries || []);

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

  const pagingFor = ({ offset, size, total, goTo, setSize }) => ({
    page: Math.floor(offset / size) + 1,
    pageSize: size,
    totalItems: total,
    totalPages: Math.max(1, Math.ceil(total / size)),
    onPageChange: (page) => goTo((Math.max(1, page) - 1) * size),
    onPageSizeChange: setSize,
  });

  const visitorPagination = pagingFor({
    offset: visitorOffset,
    size: visitorPageSize,
    total: visitorTotal,
    goTo: (offset) => loadVisitors(visitorTerm, offset),
    setSize: (size) => {
      visitorSize.current = size;
      setVisitorPageSize(size);
      loadVisitors(visitorTerm, 0, size);
    },
  });

  const viewsPagination = pagingFor({
    offset: visitorViewsOffset,
    size: viewsPageSize,
    total: visitorViewsTotal,
    goTo: (offset) => selectedVisitor && loadVisitorViews(selectedVisitor.visitorId, offset),
    setSize: (size) => {
      viewsSize.current = size;
      setViewsPageSize(size);
      if (selectedVisitor) loadVisitorViews(selectedVisitor.visitorId, 0, size);
    },
  });

  return {
    visitors,
    visitorTotal,
    visitorPagination,
    visitorQuery,
    setVisitorQuery,
    visitorTerm,
    visitorLoading,
    selectedVisitor,
    setSelectedVisitor,
    visitorViews,
    setVisitorViews,
    visitorViewsTotal,
    viewsPagination,
    visitorViewsLoading,
    loadVisitors,
    handleVisitorSearch,
    openVisitor,
    closeVisitor,
  };
}
