"use client";

import { useEffect, useRef, useState } from "react";
import type { Column } from "@tanstack/react-table";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";

interface ColumnFilterProps<TData, TValue> {
  column: Column<TData, TValue>;
  debounceMs?: number;
}

function getStringFilterValue(raw: unknown): string {
  return typeof raw === "string" ? raw : "";
}

function getRangeTuple(raw: unknown): [string, string] {
  if (Array.isArray(raw)) {
    return [
      raw[0] !== undefined && raw[0] !== null ? String(raw[0]) : "",
      raw[1] !== undefined && raw[1] !== null ? String(raw[1]) : "",
    ];
  }
  return ["", ""];
}

function TextColumnFilter<TData, TValue>({
  column,
  placeholder,
  debounceMs = 350,
}: {
  column: Column<TData, TValue>;
  placeholder: string;
  debounceMs?: number;
}) {
  const { t } = useI18n();
  const externalValue = getStringFilterValue(column.getFilterValue());
  const [prevExternal, setPrevExternal] = useState(externalValue);
  const [localValue, setLocalValue] = useState(externalValue);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (externalValue !== prevExternal) {
    setPrevExternal(externalValue);
    setLocalValue(externalValue);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (value: string) => {
    setLocalValue(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      column.setFilterValue(value.trim() ? value : undefined);
    }, debounceMs);
  };

  const handleClear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setLocalValue("");
    column.setFilterValue(undefined);
  };

  const colLabel = column.columnDef.meta?.label ?? column.id;

  return (
    <div className="relative flex items-center">
      <Input
        type="text"
        value={localValue}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        aria-label={t("table.filterColumn").replace("{column}", colLabel)}
        className="h-8 pe-7 text-xs max-md:min-w-20"
      />
      {localValue ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label={t("table.clearFilter").replace("{column}", colLabel)}
          className="absolute end-1.5 inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

function RangeColumnFilter<TData, TValue>({
  column,
  inputType,
  debounceMs = 350,
}: {
  column: Column<TData, TValue>;
  inputType: "number" | "date";
  debounceMs?: number;
}) {
  const { t } = useI18n();
  const [extMin, extMax] = getRangeTuple(column.getFilterValue());
  const externalKey = `${extMin}|${extMax}`;
  const [prevKey, setPrevKey] = useState(externalKey);
  const [minVal, setMinVal] = useState(extMin);
  const [maxVal, setMaxVal] = useState(extMax);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (externalKey !== prevKey) {
    setPrevKey(externalKey);
    setMinVal(extMin);
    setMaxVal(extMax);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const scheduleUpdate = (nextMin: string, nextMax: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!nextMin && !nextMax) {
        column.setFilterValue(undefined);
      } else {
        column.setFilterValue([nextMin, nextMax]);
      }
    }, debounceMs);
  };

  const colLabel = column.columnDef.meta?.label ?? column.id;

  return (
    <div className="flex min-w-[150px] items-center gap-1">
      <Input
        type={inputType}
        value={minVal}
        onChange={(e) => {
          const val = e.target.value;
          setMinVal(val);
          scheduleUpdate(val, maxVal);
        }}
        placeholder={t(inputType === "number" ? "table.min" : "table.from")}
        aria-label={t("table.minimum").replace("{column}", colLabel)}
        className="h-8 px-2 text-xs"
      />
      <Input
        type={inputType}
        value={maxVal}
        onChange={(e) => {
          const val = e.target.value;
          setMaxVal(val);
          scheduleUpdate(minVal, val);
        }}
        placeholder={t(inputType === "number" ? "table.max" : "table.to")}
        aria-label={t("table.maximum").replace("{column}", colLabel)}
        className="h-8 px-2 text-xs"
      />
    </div>
  );
}

/**
 * Renders the per-column filter control inside the table's filter header row
 * based on `column.columnDef.meta.filterVariant`.
 */
export function ColumnFilter<TData, TValue>({
  column,
  debounceMs = 350,
}: ColumnFilterProps<TData, TValue>) {
  const { t } = useI18n();
  const meta = column.columnDef.meta;
  const variant = meta?.filterVariant;

  if (!column.getCanFilter() || !variant) {
    return null;
  }

  const colLabel = meta?.label ?? column.id;

  if (variant === "select") {
    const value = getStringFilterValue(column.getFilterValue());
    const options = meta?.filterOptions ?? [];

    return (
      <Select
        value={value}
        onChange={(e) => {
          const selected = e.target.value;
          column.setFilterValue(selected ? selected : undefined);
        }}
        aria-label={t("table.filterColumn").replace("{column}", colLabel)}
        className="h-8 min-w-24 text-xs"
      >
        <option value="">{t("table.all")}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    );
  }

  if (variant === "boolean") {
    const value = getStringFilterValue(column.getFilterValue());
    return (
      <Select
        value={value}
        onChange={(e) => {
          const selected = e.target.value;
          column.setFilterValue(selected ? selected : undefined);
        }}
        aria-label={t("table.filterColumn").replace("{column}", colLabel)}
        className="h-8 min-w-24 text-xs"
      >
        <option value="">{t("table.all")}</option>
        <option value="true">{t("table.yes")}</option>
        <option value="false">{t("table.no")}</option>
      </Select>
    );
  }

  if (variant === "numberRange" || variant === "dateRange") {
    return (
      <RangeColumnFilter
        column={column}
        inputType={variant === "numberRange" ? "number" : "date"}
        debounceMs={debounceMs}
      />
    );
  }

  return (
    <TextColumnFilter
      column={column}
      placeholder={meta?.filterPlaceholder ?? t("table.filterPlaceholder")}
      debounceMs={debounceMs}
    />
  );
}
