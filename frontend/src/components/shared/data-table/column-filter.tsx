"use client";

import { useEffect, useRef, useState } from "react";
import type { Column } from "@tanstack/react-table";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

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
        aria-label={`Filter ${colLabel}`}
        className="h-8 pe-7 text-xs"
      />
      {localValue ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label={`Clear ${colLabel} filter`}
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
    <div className="flex min-w-[130px] items-center gap-1">
      <Input
        type={inputType}
        value={minVal}
        onChange={(e) => {
          const val = e.target.value;
          setMinVal(val);
          scheduleUpdate(val, maxVal);
        }}
        placeholder={inputType === "number" ? "Min" : "From"}
        aria-label={`Minimum ${colLabel}`}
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
        placeholder={inputType === "number" ? "Max" : "To"}
        aria-label={`Maximum ${colLabel}`}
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
        aria-label={`Filter ${colLabel}`}
        className="h-8 text-xs"
      >
        <option value="">All</option>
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
        aria-label={`Filter ${colLabel}`}
        className="h-8 text-xs"
      >
        <option value="">All</option>
        <option value="true">Yes</option>
        <option value="false">No</option>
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
      placeholder={meta?.filterPlaceholder ?? `Filter...`}
      debounceMs={debounceMs}
    />
  );
}
