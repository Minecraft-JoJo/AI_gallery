"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

export interface SortOption {
  value: string;
  label: string;
}

/** 基于 Radix Select 的自定义下拉（暗色主题下原生 option 会白底白字，这里彻底重做）。 */
export function SortSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: SortOption[];
}) {
  const cur = options.find((o) => o.value === value) || options[0];
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger className="rselect-trigger" aria-label="排序方式" title="排序方式">
        <Select.Value placeholder="排序">{cur?.label}</Select.Value>
        <Select.Icon className="rselect-chevron">
          <ChevronDown size={14} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="rselect-content" position="popper" sideOffset={8} collisionPadding={12}>
          <Select.Viewport className="rselect-viewport">
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="rselect-item">
                <Select.ItemText>{o.label}</Select.ItemText>
                <Select.ItemIndicator className="rselect-indicator">
                  <Check size={13} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
