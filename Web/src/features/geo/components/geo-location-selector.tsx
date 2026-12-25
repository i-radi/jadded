"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { useGeoStore, type GeoRadiusKm } from "@/stores/geo-store";
import { useGeoCatalog } from "@/features/geo/hooks/use-geo";
import { ComingSoonWaitlistModal } from "@/features/geo/components/coming-soon-waitlist-modal";
import type { GeoDistrict, GeoGovernorate } from "@/features/geo/types";

const RADIUS_OPTIONS: { value: GeoRadiusKm; labelKey: "geo.radiusSameDistrict" | "geo.radius10km" | "geo.radius25km" | "geo.radiusFullGov" }[] = [
  { value: 0, labelKey: "geo.radiusSameDistrict" },
  { value: 10, labelKey: "geo.radius10km" },
  { value: 25, labelKey: "geo.radius25km" },
  { value: null, labelKey: "geo.radiusFullGov" },
];

interface GeoLocationSelectorProps {
  /** Full-width, in-flow panel (used inside the mobile menu) instead of a popover. */
  inline?: boolean;
}

export function GeoLocationSelector({ inline = false }: GeoLocationSelectorProps) {
  const { lang, t } = useI18n();
  const { data: catalog } = useGeoCatalog();
  const governorateId = useGeoStore((s) => s.governorateId);
  const districtId = useGeoStore((s) => s.districtId);
  const radiusKm = useGeoStore((s) => s.radiusKm);
  const setLocation = useGeoStore((s) => s.setLocation);

  const [open, setOpen] = useState(false);
  const [waitlistTarget, setWaitlistTarget] = useState<{
    governorate: GeoGovernorate;
    district?: GeoDistrict | null;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const sortedGovernorates = useMemo(() => {
    const list = catalog ?? [];
    return [...list].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return a.displayOrder - b.displayOrder;
    });
  }, [catalog]);

  const defaultGovernorate = useMemo(() => {
    if (sortedGovernorates.length === 0) return null;
    return (
      sortedGovernorates.find((g) => g.slug === "alexandria" && g.isActive) ??
      sortedGovernorates.find((g) => g.isActive) ??
      null
    );
  }, [sortedGovernorates]);

  const activeGovernorate = useMemo(() => {
    if (sortedGovernorates.length === 0) return null;
    if (governorateId) {
      const saved = sortedGovernorates.find(
        (g) => g.id === governorateId && g.isActive
      );
      if (saved) return saved;
    }
    return defaultGovernorate;
  }, [defaultGovernorate, governorateId, sortedGovernorates]);

  // Auto-fallback to Alexandria (or first active governorate) if saved area is missing or inactive
  useEffect(() => {
    if (!activeGovernorate) return;
    if (governorateId !== activeGovernorate.id) {
      setLocation({
        governorateId: activeGovernorate.id,
        districtId: null,
        radiusKm: null,
      });
      return;
    }
    if (districtId) {
      const validDistrict = activeGovernorate.districts.find(
        (d) => d.id === districtId && d.isActive
      );
      if (!validDistrict) {
        setLocation({
          governorateId: activeGovernorate.id,
          districtId: null,
        });
      }
    }
  }, [activeGovernorate, districtId, governorateId, setLocation]);

  // Close popover on outside click
  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  const sortedDistricts = useMemo(() => {
    if (!activeGovernorate) return [];
    return [...activeGovernorate.districts].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return a.displayOrder - b.displayOrder;
    });
  }, [activeGovernorate]);

  const activeDistrict = useMemo(() => {
    if (!activeGovernorate || !districtId) return null;
    return (
      activeGovernorate.districts.find(
        (d) => d.id === districtId && d.isActive
      ) ?? null
    );
  }, [activeGovernorate, districtId]);

  const pillLabel = useMemo(() => {
    if (!activeGovernorate) {
      return t("geo.defaultGovernorate");
    }
    const govName =
      lang === "ar" ? activeGovernorate.nameAr : activeGovernorate.nameEn;
    if (activeDistrict) {
      const distName =
        lang === "ar" ? activeDistrict.nameAr : activeDistrict.nameEn;
      return `${govName} • ${distName}`;
    }
    return `${govName} • ${t("geo.fullGovernorate")}`;
  }, [activeDistrict, activeGovernorate, lang, t]);

  const handleSelectGovernorate = (gov: GeoGovernorate) => {
    if (!gov.isActive) {
      setOpen(false);
      setWaitlistTarget({ governorate: gov });
      return;
    }
    setLocation({ governorateId: gov.id, districtId: null });
  };

  const handleSelectDistrict = (dist: GeoDistrict | null) => {
    if (!activeGovernorate) return;
    if (dist && !dist.isActive) {
      setOpen(false);
      setWaitlistTarget({ governorate: activeGovernorate, district: dist });
      return;
    }
    setLocation({
      governorateId: activeGovernorate.id,
      districtId: dist ? dist.id : null,
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={inline ? "w-full justify-between gap-1.5" : "max-w-[220px] gap-1.5 sm:max-w-[280px]"}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t("geo.locationLabel")}
      >
        <MapPin className="size-3.5 shrink-0 text-primary" />
        <span className="truncate text-xs font-medium">{pillLabel}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
      </Button>

      {open ? (
        <div
          className={
            inline
              ? "mt-2 w-full rounded-xl border border-border bg-card p-3"
              : "absolute end-0 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain w-80 rounded-xl border border-border bg-card p-4 shadow-lg sm:w-96"
          }
        >
          <div className="space-y-4 text-start">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                {t("geo.selectGovernorate")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sortedGovernorates.map((gov) => {
                  const isSelected = activeGovernorate?.id === gov.id;
                  return (
                    <button
                      key={gov.id}
                      type="button"
                      onClick={() => handleSelectGovernorate(gov)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 max-md:min-h-11 max-md:min-w-11 max-md:justify-center text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      <span>{lang === "ar" ? gov.nameAr : gov.nameEn}</span>
                      {!gov.isActive ? (
                        <Badge
                          variant="secondary"
                          className="px-1.5 py-0 text-[10px]"
                        >
                          {t("geo.comingSoonBadge")}
                        </Badge>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeGovernorate && sortedDistricts.length > 0 ? (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t("geo.selectDistrict")}
                </p>
                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => handleSelectDistrict(null)}
                    className={`rounded-md border px-2.5 py-1.5 max-md:min-h-11 max-md:min-w-11 max-md:justify-center text-xs font-medium transition-colors ${
                      !activeDistrict
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    {t("geo.allDistricts")}
                  </button>
                  {sortedDistricts.map((dist) => {
                    const isSelected = activeDistrict?.id === dist.id;
                    return (
                      <button
                        key={dist.id}
                        type="button"
                        onClick={() => handleSelectDistrict(dist)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 max-md:min-h-11 max-md:min-w-11 max-md:justify-center text-xs font-medium transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-foreground hover:bg-muted"
                        }`}
                      >
                        <span>
                          {lang === "ar" ? dist.nameAr : dist.nameEn}
                        </span>
                        {!dist.isActive ? (
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {t("geo.comingSoonBadge")}
                          </Badge>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold text-muted-foreground">
                {t("geo.radiusLabel")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {RADIUS_OPTIONS.map((option) => {
                  const isSelected = radiusKm === option.value;
                  return (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() =>
                        setLocation({
                          governorateId: activeGovernorate?.id ?? null,
                          districtId: activeDistrict?.id ?? null,
                          radiusKm: option.value,
                        })
                      }
                      className={`rounded-md border px-2.5 py-1 max-md:min-h-11 max-md:min-w-11 max-md:justify-center text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {t(option.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {waitlistTarget ? (
        <ComingSoonWaitlistModal
          governorate={waitlistTarget.governorate}
          district={waitlistTarget.district}
          onClose={() => setWaitlistTarget(null)}
          onBrowseAlexandria={() => {
            if (defaultGovernorate) {
              setLocation({
                governorateId: defaultGovernorate.id,
                districtId: null,
                radiusKm: null,
              });
            }
            setWaitlistTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
